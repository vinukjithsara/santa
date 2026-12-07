/**
 * Runs the real Supabase migration in PGlite (PostgreSQL compiled to WebAssembly) and
 * tests the draw exactly as the website uses it: as the public `anon` role, through the
 * API functions. This checks the assignment rules, the draw flow and the security
 * (Row Level Security / privileges) together.
 */
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

const MIGRATIONS = ['20261206000000_secret_santa.sql', '20261207000000_remove_participant_pins.sql'].map((f) =>
  readFileSync(join(__dirname, '../migrations', f), 'utf8'),
)
const PASSWORD = 'test-password' // test-only; the real password is never stored in the repo
const NAMES = ['Vinuk', 'Sanuthi', 'Ushara', 'Hashini', 'Saarya']
const IDS = NAMES.map((n) => n.toLowerCase())

type Json = Record<string, unknown>
let template: PGlite
let db: PGlite

beforeAll(async () => {
  template = new PGlite({ extensions: { pgcrypto } })
  await template.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
  `)
  for (const sql of MIGRATIONS) await template.exec(sql)
  await template.exec(MIGRATIONS[1]) // the upgrade must be safe to run twice
  await template.query(`select santa_private.set_settings_password($1)`, [PASSWORD])
}, 60_000)

beforeEach(async () => {
  db = await template.clone()
})

/** Runs SQL as the public API role, like the website does. */
async function asAnon<T = Json>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec('set role anon')
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

async function rpc(fn: string, args: unknown[] = []): Promise<Json> {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ')
  const [row] = await asAnon<{ r: Json }>(`select public.${fn}(${placeholders}) as r`, args)
  return row.r
}

const resetDraw = (password = PASSWORD) => rpc('reset_draw', [password])
const draw = (id: string, requestId: string = randomUUID()) => rpc('draw_secret_santa', [id, requestId])

/** The stored assignment (superuser only: the API cannot read it). */
async function storedAssignment(): Promise<Record<string, string>> {
  const rows = (await db.query<{ giver_id: string; receiver_id: string }>('select giver_id, receiver_id from public.assignments')).rows
  return Object.fromEntries(rows.map((r) => [r.giver_id, r.receiver_id]))
}

/** The required pre-draw checks, written independently of the SQL validator. */
function expectValidFivePersonDraw(a: Record<string, string>) {
  const givers = Object.keys(a)
  const receivers = Object.values(a)
  expect(givers).toHaveLength(5) // exactly five assignments
  expect(new Set(receivers).size).toBe(5) // exactly five unique recipients
  expect([...givers].sort()).toEqual([...IDS].sort()) // everyone gives exactly once
  expect([...receivers].sort()).toEqual([...IDS].sort()) // everyone receives exactly once
  for (const g of givers) {
    expect(a[g]).not.toBe(g) // no self-assignment
    expect(a[a[g]]).not.toBe(g) // no reciprocal pair
  }
}

async function startDraw(): Promise<void> {
  expect(await resetDraw()).toEqual({ ok: true })
}

describe('generating the assignment', () => {
  it('every new draw: 5 assignments, 5 unique recipients, no self, no reciprocal pairs', async () => {
    for (let i = 0; i < 300; i++) {
      await db.query('select santa_private.generate_assignment()')
      expectValidFivePersonDraw(await storedAssignment())
      const [{ p }] = (await db.query<{ p: string[] }>('select santa_private.find_assignment_problems() as p')).rows
      expect(p).toEqual([])
    }
  })

  it('every five-person draw is one loop through everyone', async () => {
    for (let i = 0; i < 200; i++) {
      await db.query('select santa_private.generate_assignment()')
      const a = await storedAssignment()
      const seen = new Set<string>()
      for (let id = 'vinuk'; !seen.has(id); id = a[id]) seen.add(id)
      expect(seen.size).toBe(5)
    }
  })

  it('is random: all 24 valid draws appear, about equally often', async () => {
    const counts = new Map<string, number>()
    const runs = 4800
    for (let i = 0; i < runs; i++) {
      await db.query('select santa_private.generate_assignment()')
      const a = await storedAssignment()
      const key = IDS.map((g) => a[g]).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(24)
    for (const c of counts.values()) expect(Math.abs(c - runs / 24) / (runs / 24)).toBeLessThan(0.3)
  }, 180_000)

  it('the database itself rejects duplicate recipients and self-assignments', async () => {
    await expect(db.query(`insert into public.assignments values ('vinuk','vinuk')`)).rejects.toThrow()
    await db.query(`insert into public.assignments values ('vinuk','hashini')`)
    await expect(db.query(`insert into public.assignments values ('sanuthi','hashini')`)).rejects.toThrow()
  })

  it('the validator catches every kind of invalid draw', async () => {
    const problems = async () => (await db.query<{ p: string[] }>('select santa_private.find_assignment_problems() as p')).rows[0].p
    await db.query(
      `insert into public.assignments values ('vinuk','hashini'),('hashini','vinuk'),('sanuthi','ushara'),('ushara','saarya'),('saarya','sanuthi')`,
    )
    expect(await problems()).toEqual(['reciprocal pair: hashini <-> vinuk'])
    await db.query(`delete from public.assignments where giver_id = 'saarya'`)
    expect((await problems()).join('|')).toMatch(/expected 5 assignments, found 4.*no recipient for: saarya/)
  })
})

describe('starting / resetting the draw (settings password)', () => {
  it('needs the password and never returns the assignment', async () => {
    expect(await resetDraw('wrong')).toEqual({ ok: false, error: 'wrong_password' })
    expect((await db.query('select * from public.assignments')).rows).toHaveLength(0)
    expect(await resetDraw()).toEqual({ ok: true }) // nothing else: no assignments, no PINs
    expectValidFivePersonDraw(await storedAssignment())
  })

  it('a reset makes a fresh draw and clears who has picked', async () => {
    await startDraw()
    expect((await draw('vinuk')).ok).toBe(true)
    await startDraw()
    const status = await rpc('get_draw_status')
    expect((status.participants as { completed: boolean }[]).every((p) => !p.completed)).toBe(true)
    expect((await draw('vinuk')).ok).toBe(true) // can pick again in the new round
  })

  it('locks the password for 5 minutes after 5 wrong tries', async () => {
    for (let i = 0; i < 5; i++) expect((await rpc('verify_settings_password', ['nope'])).error).toBe('wrong_password')
    const locked = await rpc('verify_settings_password', [PASSWORD])
    expect(locked.error).toBe('locked')
    expect(locked.retry_after_seconds).toBeGreaterThan(0)
  })

  it('accepts the right password', async () => {
    expect(await rpc('verify_settings_password', [PASSWORD])).toEqual({ ok: true })
  })
})

describe('drawing (no PINs)', () => {
  it('refuses to draw before the organiser starts the draw', async () => {
    expect(await draw('vinuk')).toEqual({ ok: false, error: 'not_started' })
  })

  it('all five draw in a random order: unique recipients, no self, no reciprocal pairs', async () => {
    for (let round = 0; round < 15; round++) {
      await startDraw() // fresh draw each round
      const got: Record<string, string> = {}
      for (const id of [...IDS].sort(() => Math.random() - 0.5)) {
        const res = await draw(id)
        expect(res.ok).toBe(true)
        expect(Object.keys(res).sort()).toEqual(['ok', 'recipient']) // only their own recipient
        got[id] = (res.recipient as string).toLowerCase()
      }
      expectValidFivePersonDraw(got)
      expect(got).toEqual(await storedAssignment())
    }
  }, 60_000)

  it('marks the participant completed immediately (visible to everyone) and blocks a second draw', async () => {
    await startDraw()
    expect((await draw('hashini')).ok).toBe(true)
    const status = await rpc('get_draw_status')
    const parts = status.participants as { id: string; completed: boolean }[]
    expect(parts.find((p) => p.id === 'hashini')!.completed).toBe(true)
    expect(parts.filter((p) => p.completed)).toHaveLength(1)
    expect(await draw('hashini')).toEqual({ ok: false, error: 'already_picked' })
  })

  it('a dropped connection can be retried by the same phone only', async () => {
    await startDraw()
    const requestId = randomUUID()
    const first = await draw('ushara', requestId)
    expect(first.ok).toBe(true)
    expect(await draw('ushara', requestId)).toEqual(first) // same phone, same attempt
    expect(await draw('ushara', randomUUID())).toEqual({ ok: false, error: 'already_picked' }) // anyone else
    expect(await draw('ushara', null as unknown as string)).toEqual({ ok: false, error: 'already_picked' })
  })

  it('unknown names are refused', async () => {
    await startDraw()
    expect(await draw('santa')).toEqual({ ok: false, error: 'unknown_participant' })
  })

  it('never reveals anything if the stored draw has become invalid', async () => {
    await startDraw()
    await db.query(`delete from public.assignments where true`)
    await db.query(
      `insert into public.assignments values ('vinuk','hashini'),('hashini','vinuk'),('sanuthi','ushara'),('ushara','saarya'),('saarya','sanuthi')`,
    )
    expect(await draw('vinuk')).toEqual({ ok: false, error: 'invalid_draw' })
  })

  it('the PIN system is completely gone', async () => {
    const fns = (await db.query<{ sig: string }>(
      `select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public','santa_private') and p.proname in ('draw_secret_santa','reset_draw','random_pin')`,
    )).rows.map((r) => r.sig).sort()
    expect(fns).toEqual(['draw_secret_santa(text,uuid)', 'reset_draw(text)'])
    const cols = (await db.query<{ c: string }>(
      `select column_name c from information_schema.columns where table_name = 'participant_secrets' order by 1`,
    )).rows.map((r) => r.c)
    expect(cols).toEqual(['draw_request_id', 'participant_id'])
  })
})

describe('privacy and security (as the public website role)', () => {
  it('the public status has names and picked flags only', async () => {
    await startDraw()
    const status = await rpc('get_draw_status')
    expect(Object.keys(status).sort()).toEqual(['active', 'participants', 'round_id'])
    expect((status.participants as Json[]).map((p) => Object.keys(p).sort())).toEqual(
      Array(5).fill(['completed', 'id', 'name']),
    )
    expect((status.participants as { name: string }[]).map((p) => p.name)).toEqual(NAMES)
  })

  it('cannot read assignments or the password hash', async () => {
    await startDraw()
    for (const table of ['assignments', 'participant_secrets', 'admin_config']) {
      await expect(asAnon(`select * from public.${table}`)).rejects.toThrow(/permission denied/)
    }
  })

  it('cannot change anything directly', async () => {
    await startDraw()
    await expect(asAnon(`update public.participants set completed_at = now()`)).rejects.toThrow(/permission denied/)
    await expect(asAnon(`update public.draw_state set active = false`)).rejects.toThrow(/permission denied/)
    await expect(asAnon(`insert into public.assignments values ('vinuk','ushara')`)).rejects.toThrow(/permission denied/)
    await expect(asAnon(`delete from public.participants`)).rejects.toThrow(/permission denied/)
  })

  it('cannot call the private helpers', async () => {
    for (const fn of ['generate_assignment()', 'find_assignment_problems()', "set_settings_password('hacked123')"]) {
      await expect(asAnon(`select santa_private.${fn}`)).rejects.toThrow(/permission denied/)
    }
  })
})


/** Every broken rule in one complete draw (independent of the SQL validator). Empty = valid. */
function ruleViolations(a: Record<string, string>): string[] {
  const v: string[] = []
  const givers = Object.keys(a)
  const receivers = Object.values(a)
  if (givers.length !== 5) v.push(`expected 5 assignments, got ${givers.length}`)
  if (new Set(receivers).size !== receivers.length) v.push('duplicate recipient')
  if ([...givers].sort().join() !== [...IDS].sort().join()) v.push('not everyone gives exactly once')
  if ([...receivers].sort().join() !== [...IDS].sort().join()) v.push('not everyone receives exactly once')
  for (const g of givers) {
    if (a[g] === g) v.push(`${g} got themselves`)
    if (a[a[g]] === g && g < a[g]) v.push(`reciprocal pair ${g} <-> ${a[g]}`)
  }
  return v
}

describe('10,000 separate complete draws', () => {
  it('every one of 10,000 freshly generated draws satisfies every rule, and they are random', async () => {
    const RUNS = 10_000
    // Generate each complete draw with the real function, each in its own transaction
    // (like real resets), and keep a copy of each one.
    await db.exec('create temp table draws (n int primary key, a jsonb not null)')
    for (let i = 1; i <= RUNS; i++) {
      await db.exec(`
        select santa_private.generate_assignment();
        insert into draws select ${i}, jsonb_object_agg(giver_id, receiver_id) from public.assignments;
      `)
      if (i % 1000 === 0) await db.exec('vacuum public.assignments')
    }
    const draws = (await db.query<{ a: Record<string, string> }>('select a from draws order by n')).rows.map((r) => r.a)
    expect(draws).toHaveLength(RUNS)

    // 1. Every single draw obeys every rule.
    const bad = draws.map((a, i) => ({ i, v: ruleViolations(a) })).filter((x) => x.v.length > 0)
    expect(bad).toEqual([])

    // 2. They are random: all 24 possible valid draws occur, each roughly equally often.
    const counts = new Map<string, number>()
    for (const a of draws) {
      const key = IDS.map((g) => a[g]).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(24)
    for (const c of counts.values()) expect(Math.abs(c - RUNS / 24) / (RUNS / 24)).toBeLessThan(0.2)

    // 3. Each person gets each of the 4 other people about 25% of the time. So the same
    //    recipient turning up again in a later, separate draw is normal (about 1 in 4).
    for (const g of IDS) {
      const perRecipient = new Map<string, number>()
      for (const a of draws) perRecipient.set(a[g], (perRecipient.get(a[g]) ?? 0) + 1)
      expect([...perRecipient.keys()].sort()).toEqual(IDS.filter((x) => x !== g).sort())
      for (const c of perRecipient.values()) {
        expect(c / RUNS).toBeGreaterThan(0.22)
        expect(c / RUNS).toBeLessThan(0.28)
      }
    }
    const vinukSameAsLast = draws.slice(1).filter((a, i) => a.vinuk === draws[i].vinuk).length / (RUNS - 1)
    expect(vinukSameAsLast).toBeGreaterThan(0.2)
    expect(vinukSameAsLast).toBeLessThan(0.3)
  }, 300_000)

  it('the draw button only returns the already-generated assignment and never changes it', async () => {
    // Cheaper password hash for speed in this test only (the real database uses cost 10).
    await db.query("update public.admin_config set password_hash = extensions.crypt($1, extensions.gen_salt('bf', 4)) where id = 1", [PASSWORD])
    for (let round = 0; round < 200; round++) {
      await startDraw()
      const before = await storedAssignment()
      expect(ruleViolations(before)).toEqual([]) // validated before anyone draws
      const got: Record<string, string> = {}
      for (const id of [...IDS].sort(() => Math.random() - 0.5)) {
        const res = await draw(id)
        expect(res.ok).toBe(true)
        got[id] = (res.recipient as string).toLowerCase()
        expect(got[id]).toBe(before[id]) // exactly the pre-generated recipient
      }
      expect(await storedAssignment()).toEqual(before) // nothing was re-drawn
      expect(ruleViolations(got)).toEqual([])
    }
  }, 300_000)
})
