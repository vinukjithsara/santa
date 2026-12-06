-- ============================================================================
-- Secret Santa – shared draw across phones (Supabase / PostgreSQL)
--
-- Paste this whole file into the Supabase SQL Editor and press Run.
-- It is safe to run again: everything is created idempotently.
--
-- Security model
--   * public.participants / public.draw_state: everyone can READ names, whether the
--     draw has started and who has already picked. Nobody can write them via the API.
--   * public.assignments, public.participant_secrets, public.admin_config:
--     RLS enabled, no policies, no grants → unreadable and unwritable via the API.
--   * Every draw / reset runs inside a SECURITY DEFINER function that takes one global
--     transaction lock, so draws and resets happen strictly one at a time (atomic).
--   * Internal helpers live in schema santa_private, which the API cannot reach.
--
-- The settings password is NOT in this file. After running it, set it with:
--   select santa_private.set_settings_password('your-password');
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists santa_private;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.participants (
  id           text primary key,
  name         text not null unique,
  sort_order   int  not null unique,
  completed_at timestamptz             -- set the moment this person completes their draw
);

create table if not exists public.draw_state (
  id         int primary key default 1 check (id = 1),
  active     boolean not null default false,   -- true once a validated draw is published
  round_id   uuid,
  started_at timestamptz,
  updated_at timestamptz not null default now()
);

-- PRIVATE: personal PINs (bcrypt hashes) and brute-force protection.
create table if not exists public.participant_secrets (
  participant_id   text primary key references public.participants (id) on delete cascade,
  pin_hash         text,
  failed_attempts  int not null default 0,
  locked_until     timestamptz,
  draw_request_id  uuid                  -- lets the same phone safely retry after a dropped connection
);

-- PRIVATE: who gives to whom. These constraints make duplicate recipients and
-- self-assignments impossible at the database level.
create table if not exists public.assignments (
  giver_id    text primary key references public.participants (id) on delete cascade,
  receiver_id text not null unique references public.participants (id) on delete cascade,
  constraint no_self_assignment check (giver_id <> receiver_id)
);

-- PRIVATE: the settings password (bcrypt hash) and brute-force protection.
create table if not exists public.admin_config (
  id              int primary key default 1 check (id = 1),
  password_hash   text,
  failed_attempts int not null default 0,
  locked_until    timestamptz
);

-- ---------------------------------------------------------------------------
-- Seed: the five participants
-- ---------------------------------------------------------------------------

insert into public.participants (id, name, sort_order) values
  ('vinuk',   'Vinuk',   1),
  ('sanuthi', 'Sanuthi', 2),
  ('ushara',  'Ushara',  3),
  ('hashini', 'Hashini', 4),
  ('saarya',  'Saarya',  5)
on conflict (id) do update set name = excluded.name, sort_order = excluded.sort_order;

insert into public.participant_secrets (participant_id)
select id from public.participants
on conflict (participant_id) do nothing;

insert into public.draw_state (id) values (1) on conflict (id) do nothing;
insert into public.admin_config (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security and table privileges
-- ---------------------------------------------------------------------------

alter table public.participants        enable row level security;
alter table public.draw_state          enable row level security;
alter table public.participant_secrets enable row level security;
alter table public.assignments         enable row level security;
alter table public.admin_config        enable row level security;

revoke all on public.participants, public.draw_state, public.participant_secrets,
              public.assignments, public.admin_config from public;
revoke all on schema santa_private from public;

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.participants, public.draw_state, public.participant_secrets,
                      public.assignments, public.admin_config from %I', r);
      execute format('grant select on public.participants, public.draw_state to %I', r);
      execute format('revoke all on schema santa_private from %I', r);
    end if;
  end loop;
end $$;

drop policy if exists "Everyone can see who has picked" on public.participants;
create policy "Everyone can see who has picked" on public.participants
  for select to public using (true);

drop policy if exists "Everyone can see whether the draw has started" on public.draw_state;
create policy "Everyone can see whether the draw has started" on public.draw_state
  for select to public using (true);
-- Deliberately NO policies on participant_secrets, assignments or admin_config.

-- Realtime: broadcast changes of the two public tables to every connected phone.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.participants;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.draw_state;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Private helpers (not reachable through the API)
-- ---------------------------------------------------------------------------

-- Everything wrong with the stored assignment. Empty array = valid.
create or replace function santa_private.find_assignment_problems()
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(problem order by problem), '{}'::text[]) from (
    select format('expected %s assignments, found %s',
                  (select count(*) from public.participants), count(*)) as problem
      from public.assignments
      having count(*) <> (select count(*) from public.participants)
    union all
    select 'duplicate recipients'
      from public.assignments
      having count(distinct receiver_id) <> count(*)
    union all
    select 'self-assignment: ' || giver_id
      from public.assignments where giver_id = receiver_id
    union all
    select format('reciprocal pair: %s <-> %s', a.giver_id, a.receiver_id)
      from public.assignments a
      join public.assignments b on b.giver_id = a.receiver_id and b.receiver_id = a.giver_id
      where a.giver_id < a.receiver_id
    union all
    select 'no recipient for: ' || p.id
      from public.participants p
      where not exists (select 1 from public.assignments a where a.giver_id = p.id)
    union all
    select 'never receives: ' || p.id
      from public.participants p
      where not exists (select 1 from public.assignments a where a.receiver_id = p.id)
  ) problems
$$;

-- Replaces the stored assignment with a new random one that satisfies EVERY rule:
--   * every participant gives to exactly one person
--   * every participant receives from exactly one person (no duplicate recipients)
--   * nobody gets themselves
--   * no reciprocal pairs (A→B together with B→A)
-- Method: a uniformly random shuffle (ordered by cryptographically random UUIDs) is
-- checked against the rules; an invalid one is thrown away and a new one drawn.
-- What was actually stored is then validated again. It raises (rolling everything
-- back) rather than ever keeping an invalid assignment.
create or replace function santa_private.generate_assignment()
returns void
language plpgsql
set search_path = ''
as $$
declare
  givers    text[];
  receivers text[];
  ring      text[];
  n         int;
  attempt   int := 0;
  valid     boolean;
  j         int;
begin
  select array_agg(id order by sort_order) into givers from public.participants;
  n := coalesce(array_length(givers, 1), 0);
  if n < 3 then
    raise exception 'A draw without reciprocal pairs needs at least 3 participants';
  end if;

  loop
    attempt := attempt + 1;
    if attempt > 2000 then
      raise exception 'Could not generate a valid assignment';
    end if;

    if attempt <= 1000 then
      select array_agg(id order by gen_random_uuid()) into receivers from public.participants;
    else
      -- Fallback (practically unreachable): one random loop through everyone,
      -- which never has a self-assignment or reciprocal pair when n >= 3.
      select array_agg(id order by gen_random_uuid()) into ring from public.participants;
      receivers := givers;
      for i in 1..n loop
        receivers[array_position(givers, ring[i])] := ring[(i % n) + 1];
      end loop;
    end if;

    valid := true;
    for i in 1..n loop
      if receivers[i] = givers[i] then valid := false; exit; end if;
      j := array_position(givers, receivers[i]);
      if receivers[j] = givers[i] then valid := false; exit; end if;
    end loop;
    continue when not valid;

    delete from public.assignments where true;
    insert into public.assignments (giver_id, receiver_id)
      select givers[k], receivers[k] from generate_subscripts(givers, 1) as k;

    -- Independent final check against what is actually stored.
    if cardinality(santa_private.find_assignment_problems()) = 0 then
      return;
    end if;
  end loop;
end;
$$;

-- Random numeric PIN, e.g. "482915" (unbiased digits).
create or replace function santa_private.random_pin(len int default 6)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  pin text := '';
  b   int;
begin
  while length(pin) < len loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 250 then
      pin := pin || (b % 10)::text;
    end if;
  end loop;
  return pin;
end;
$$;

-- Checks the settings password; 5 wrong tries lock it for 5 minutes.
create or replace function santa_private.check_settings_password(p_password text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  cfg public.admin_config;
begin
  select * into cfg from public.admin_config where id = 1 for update;
  if cfg.password_hash is null then
    return jsonb_build_object('ok', false, 'error', 'not_configured');
  end if;
  if cfg.locked_until is not null and cfg.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'retry_after_seconds', ceil(extract(epoch from cfg.locked_until - now())));
  end if;
  if extensions.crypt(coalesce(p_password, ''), cfg.password_hash) = cfg.password_hash then
    update public.admin_config set failed_attempts = 0, locked_until = null where id = 1;
    return jsonb_build_object('ok', true);
  end if;
  update public.admin_config
     set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
         locked_until    = case when failed_attempts + 1 >= 5 then now() + interval '5 minutes' else null end
   where id = 1;
  return jsonb_build_object('ok', false, 'error', 'wrong_password');
end;
$$;

-- Run from the SQL Editor only. Not callable through the API.
create or replace function santa_private.set_settings_password(p_password text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(length(p_password), 0) < 6 then
    raise exception 'Use a password of at least 6 characters';
  end if;
  update public.admin_config
     set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
         failed_attempts = 0, locked_until = null
   where id = 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public API (called by the website with the anon / publishable key)
-- ---------------------------------------------------------------------------

-- One request returns everything the welcome screen needs. No secrets in it.
create or replace function public.get_draw_status()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'active', coalesce((select active from public.draw_state where id = 1), false),
    'round_id', (select round_id from public.draw_state where id = 1),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'completed', completed_at is not null)
                       order by sort_order)
        from public.participants), '[]'::jsonb)
  )
$$;

-- Opening the settings panel.
create or replace function public.verify_settings_password(p_password text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return santa_private.check_settings_password(p_password);
end;
$$;

-- Starts a brand-new draw: a new validated assignment, everyone back to "not picked".
-- PINs are created for anyone who has none, or for everyone when p_new_pins is true;
-- new PINs are returned ONCE so the organiser can hand them out (only bcrypt hashes
-- are stored). The assignment itself is never returned.
create or replace function public.reset_draw(p_password text, p_new_pins boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  auth jsonb;
  p    record;
  pin  text;
  pins jsonb := '[]'::jsonb;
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

  for p in
    select pa.id, pa.name, s.pin_hash
      from public.participants pa
      join public.participant_secrets s on s.participant_id = pa.id
     order by pa.sort_order
  loop
    if p_new_pins or p.pin_hash is null then
      pin := santa_private.random_pin(6);
      update public.participant_secrets
         set pin_hash = extensions.crypt(pin, extensions.gen_salt('bf', 8)),
             failed_attempts = 0, locked_until = null, draw_request_id = null
       where participant_id = p.id;
      pins := pins || jsonb_build_object('name', p.name, 'pin', pin);
    else
      update public.participant_secrets
         set failed_attempts = 0, locked_until = null, draw_request_id = null
       where participant_id = p.id;
    end if;
  end loop;

  update public.draw_state
     set active = true, round_id = gen_random_uuid(), started_at = now(), updated_at = now()
   where id = 1;

  return jsonb_build_object('ok', true, 'pins', pins);
end;
$$;

-- One participant completes their draw, atomically:
--   verify PIN → refuse a second draw → re-validate the whole assignment →
--   mark completed → return ONLY this participant's recipient.
-- p_request_id: a random id the phone creates per attempt. If the answer was lost
-- (dropped connection), the SAME phone can retry with the same id and PIN and gets
-- the same answer; anyone else gets "already_picked".
create or replace function public.draw_secret_santa(p_participant_id text, p_pin text, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  st        public.draw_state;
  part      public.participants;
  sec       public.participant_secrets;
  pin_ok    boolean;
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
  if sec.locked_until is not null and sec.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'retry_after_seconds', ceil(extract(epoch from sec.locked_until - now())));
  end if;

  pin_ok := sec.pin_hash is not null
            and extensions.crypt(btrim(coalesce(p_pin, '')), sec.pin_hash) = sec.pin_hash;

  if part.completed_at is not null then
    -- Safe retry of the very same request (same phone, same attempt, right PIN).
    if pin_ok and p_request_id is not null and p_request_id = sec.draw_request_id then
      select r.name into recipient
        from public.assignments a join public.participants r on r.id = a.receiver_id
       where a.giver_id = part.id;
      return jsonb_build_object('ok', true, 'recipient', recipient);
    end if;
    return jsonb_build_object('ok', false, 'error', 'already_picked');
  end if;

  if not pin_ok then
    update public.participant_secrets
       set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
           locked_until    = case when failed_attempts + 1 >= 5 then now() + interval '5 minutes' else null end
     where participant_id = part.id;
    return jsonb_build_object('ok', false, 'error', 'wrong_pin');
  end if;

  -- Never reveal anything from a draw that is not completely valid.
  if cardinality(santa_private.find_assignment_problems()) > 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_draw');
  end if;

  select r.name into recipient
    from public.assignments a join public.participants r on r.id = a.receiver_id
   where a.giver_id = part.id;

  update public.participant_secrets
     set failed_attempts = 0, locked_until = null, draw_request_id = p_request_id
   where participant_id = part.id;
  update public.participants set completed_at = now() where id = part.id;

  return jsonb_build_object('ok', true, 'recipient', recipient);
end;
$$;

-- Function privileges: only the four public API functions are callable by the website.
revoke all on all functions in schema santa_private from public;
revoke all on function public.get_draw_status() from public;
revoke all on function public.verify_settings_password(text) from public;
revoke all on function public.reset_draw(text, boolean) from public;
revoke all on function public.draw_secret_santa(text, text, uuid) from public;

do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all functions in schema santa_private from %I', r);
      execute format('grant execute on function public.get_draw_status() to %I', r);
      execute format('grant execute on function public.verify_settings_password(text) to %I', r);
      execute format('grant execute on function public.reset_draw(text, boolean) to %I', r);
      execute format('grant execute on function public.draw_secret_santa(text, text, uuid) to %I', r);
    end if;
  end loop;
end $$;
