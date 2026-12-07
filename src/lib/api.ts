import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

export interface ParticipantStatus {
  id: string
  name: string
  completed: boolean
}

export interface DrawStatus {
  active: boolean
  roundId: string | null
  participants: ParticipantStatus[]
}

/** network: could not reach Supabase. server: Supabase answered with an error (e.g. SQL not installed). */
type CommonError = 'network' | 'server' | 'not_configured' | 'needs_migration'
export type DrawError = CommonError | 'not_started' | 'unknown_participant' | 'already_picked' | 'invalid_draw'
export type AdminError = CommonError | 'wrong_password' | 'locked'

type Failure<E> = { ok: false; error: E; retryAfterSeconds?: number }
export type StatusResult = { ok: true; status: DrawStatus } | Failure<CommonError>
export type DrawResult = { ok: true; recipient: string } | Failure<DrawError>
export type AdminResult = { ok: true } | Failure<AdminError>
export type ResetResult = { ok: true } | Failure<AdminError>

export const isConfigured = supabase !== null

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Calls a database function and normalises failures. */
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T | Failure<CommonError>> {
  if (!supabase) return { ok: false, error: 'not_configured' }
  try {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) {
      // PostgREST / Postgres errors carry a code; a failed fetch does not.
      console.warn(`[secret-santa] ${fn} failed`, error)
      // PGRST202 = the database has no function with these parameters, i.e. the
      // PIN-removal migration (20261207000000_remove_participant_pins.sql) hasn't been run.
      if (error.code === 'PGRST202') return { ok: false, error: 'needs_migration' }
      return { ok: false, error: error.code ? 'server' : 'network' }
    }
    return data as T
  } catch (err) {
    console.warn(`[secret-santa] ${fn} failed`, err)
    return { ok: false, error: 'network' }
  }
}

interface RawStatus {
  active: boolean
  round_id: string | null
  participants: ParticipantStatus[]
}

/** Everything the welcome screen needs, in one request. Contains no secrets. */
export async function fetchDrawStatus(): Promise<StatusResult> {
  const res = await rpc<RawStatus>('get_draw_status')
  if ('ok' in res && res.ok === false) return res
  const raw = res as RawStatus
  return { ok: true, status: { active: raw.active, roundId: raw.round_id, participants: raw.participants } }
}

function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * Completes this participant's draw on the server. If the connection drops, it retries
 * with the SAME request id, so the server can safely hand this phone the same answer
 * instead of "already picked".
 */
export async function drawSecretSanta(participantId: string): Promise<DrawResult> {
  const args = { p_participant_id: participantId, p_request_id: newRequestId() }
  let res: DrawResult | Failure<CommonError> = { ok: false, error: 'network' }
  for (const wait of [0, 700, 1800]) {
    if (wait) await sleep(wait)
    res = await rpc<DrawResult>('draw_secret_santa', args)
    if (!(res.ok === false && res.error === 'network')) break
  }
  return res as DrawResult
}

export async function verifySettingsPassword(password: string): Promise<AdminResult> {
  return (await rpc<AdminResult>('verify_settings_password', { p_password: password })) as AdminResult
}

export async function resetDraw(password: string): Promise<ResetResult> {
  return (await rpc<ResetResult>('reset_draw', { p_password: password })) as ResetResult
}

const minutes = (s?: number) => Math.max(1, Math.ceil((s ?? 60) / 60))

/** Friendly text for any error. */
export function errorMessage(error: DrawError | AdminError, retryAfterSeconds?: number): string {
  switch (error) {
    case 'already_picked':
      return 'This participant has already picked!'
    case 'wrong_password':
      return 'Incorrect password!'
    case 'locked':
      return `Too many wrong tries. Please wait about ${minutes(retryAfterSeconds)} minute${minutes(retryAfterSeconds) === 1 ? '' : 's'}.`
    case 'not_started':
      return "The draw hasn't started yet. Ask the organiser to start it."
    case 'network':
      return "Couldn't reach the server. Check your internet connection and try again."
    case 'not_configured':
      return 'The app is not connected to Supabase yet.'
    case 'needs_migration':
      return 'The database needs updating: the organiser must run 20261207000000_remove_participant_pins.sql in Supabase.'
    case 'invalid_draw':
      return 'The draw needs to be reset by the organiser.'
    default:
      return 'Something went wrong on the server. Please try again.'
  }
}

type Unsubscribe = () => void

/** The Supabase project this build talks to (e.g. "abcd1234"), shown so phones can be compared. */
export const projectRef: string | null = (() => {
  try {
    const url = import.meta.env.VITE_SUPABASE_URL
    return url ? new URL(url).hostname.split('.')[0] : null
  } catch {
    return null
  }
})()

let liveChannel: RealtimeChannel | null = null

/**
 * Live updates. Two independent signals, and either one makes every phone re-read the
 * status from the database (the database is always the source of truth):
 *   1. Postgres changes on participants / draw_state (needs the tables in the
 *      supabase_realtime publication),
 *   2. a "changed" broadcast that a phone sends right after a successful draw or reset
 *      (works even if database change events are not being delivered).
 * `onLive(true)` once connected, `onLive(false)` if the connection is lost.
 */
export function subscribeToDraw(handlers: { onChange: () => void; onLive: (live: boolean) => void }): Unsubscribe {
  if (!supabase) return () => {}
  const client = supabase
  const channel = client
    .channel('secret-santa-draw', { config: { broadcast: { self: false } } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'participants' }, () => handlers.onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'draw_state' }, () => handlers.onChange())
    .on('broadcast', { event: 'changed' }, () => handlers.onChange())
    .subscribe((state, err) => {
      if (err) console.warn('[secret-santa] realtime:', state, err)
      handlers.onLive(state === 'SUBSCRIBED')
    })
  liveChannel = channel
  return () => {
    if (liveChannel === channel) liveChannel = null
    void client.removeChannel(channel)
  }
}

/** Tells every other open phone to re-read the status now (after a draw or reset). */
export function announceChange(): void {
  void liveChannel?.send({ type: 'broadcast', event: 'changed', payload: { at: Date.now() } }).catch(() => {})
}
