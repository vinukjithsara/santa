import { createDraw, isAppState, type AppState } from './drawState'

// v3: draws made with the no-mutual-pairs rule. Older saved draws are discarded.
const KEY = 'secret-santa-bowl:v3'
const OLD_KEYS = ['secret-santa-bowl:v1', 'secret-santa-bowl:v2']

/** Returns the saved draw, or creates (and saves) a fresh one before anyone reveals anything. */
export function loadState(): AppState {
  try {
    OLD_KEYS.forEach((k) => localStorage.removeItem(k))
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isAppState(parsed)) return parsed
    }
  } catch {
    // corrupted or unavailable storage: start fresh
  }
  const fresh = createDraw()
  saveState(fresh)
  return fresh
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // storage full / private mode: the app still works for this session
  }
}
