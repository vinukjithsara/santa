-- ============================================================================
-- Secret Santa – remove participant PINs
--
-- Run this ONCE in the Supabase SQL Editor, after 20261206000000_secret_santa.sql.
-- It is safe to run again.
--
-- After this, participants just tap their name and pick. There is no PIN check, so
-- the server cannot verify WHO is tapping a name (see README → "Honest limits").
-- Everything else is unchanged: assignments stay private in the database, every
-- draw is validated, each person can draw once, draws are atomic, and Reset Draw
-- still needs the settings password.
-- ============================================================================

-- Old PIN-based functions (dropped so the API has exactly one version of each).
drop function if exists public.draw_secret_santa(text, text, uuid);
drop function if exists public.reset_draw(text, boolean);
drop function if exists santa_private.random_pin(int);

-- PIN data is no longer needed. draw_request_id stays: it lets the same phone
-- safely retry after a dropped connection.
alter table public.participant_secrets
  drop column if exists pin_hash,
  drop column if exists failed_attempts,
  drop column if exists locked_until;

-- Starts a brand-new draw: a new validated assignment, everyone back to "not picked".
-- The assignment itself is never returned.
create or replace function public.reset_draw(p_password text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  auth jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('secret-santa-draw'));

  auth := santa_private.check_settings_password(p_password);
  if not (auth ->> 'ok')::boolean then
    return auth;
  end if;

  perform santa_private.generate_assignment();
  if cardinality(santa_private.find_assignment_problems()) > 0 then
    raise exception 'Refusing to publish an invalid draw';
  end if;

  update public.participants set completed_at = null where true;
  update public.participant_secrets set draw_request_id = null where true;
  update public.draw_state
     set active = true, round_id = gen_random_uuid(), started_at = now(), updated_at = now()
   where id = 1;

  return jsonb_build_object('ok', true);
end;
$$;

-- One participant completes their draw, atomically (one global lock):
--   refuse a second draw → re-validate the whole assignment → mark completed →
--   return ONLY this participant's recipient.
-- p_request_id: a random id the phone creates per attempt. If the answer was lost
-- (dropped connection), the SAME phone can retry with the same id and gets the same
-- answer; everyone else gets "already_picked".
create or replace function public.draw_secret_santa(p_participant_id text, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  st        public.draw_state;
  part      public.participants;
  sec       public.participant_secrets;
  recipient text;
begin
  perform pg_advisory_xact_lock(hashtext('secret-santa-draw'));

  select * into st from public.draw_state where id = 1;
  if not coalesce(st.active, false) then
    return jsonb_build_object('ok', false, 'error', 'not_started');
  end if;

  select * into part from public.participants where id = p_participant_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown_participant');
  end if;
  select * into sec from public.participant_secrets where participant_id = part.id for update;

  if part.completed_at is not null then
    -- Safe retry of the very same request from the same phone.
    if p_request_id is not null and p_request_id = sec.draw_request_id then
      select r.name into recipient
        from public.assignments a join public.participants r on r.id = a.receiver_id
       where a.giver_id = part.id;
      return jsonb_build_object('ok', true, 'recipient', recipient);
    end if;
    return jsonb_build_object('ok', false, 'error', 'already_picked');
  end if;

  -- Never reveal anything from a draw that is not completely valid.
  if cardinality(santa_private.find_assignment_problems()) > 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_draw');
  end if;

  select r.name into recipient
    from public.assignments a join public.participants r on r.id = a.receiver_id
   where a.giver_id = part.id;

  update public.participant_secrets set draw_request_id = p_request_id where participant_id = part.id;
  update public.participants set completed_at = now() where id = part.id;

  return jsonb_build_object('ok', true, 'recipient', recipient);
end;
$$;

-- Privileges: only the public API functions are callable by the website.
revoke all on function public.reset_draw(text) from public;
revoke all on function public.draw_secret_santa(text, uuid) from public;

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('grant execute on function public.reset_draw(text) to %I', r);
      execute format('grant execute on function public.draw_secret_santa(text, uuid) to %I', r);
    end if;
  end loop;
end $$;
