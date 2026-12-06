import { createAssignment, isValidAssignment, secureRandom, type Assignment, type Rng } from './draw'

/** The preloaded participants. The organiser never has to type these. */
export const PARTICIPANT_NAMES = ['Vinuk', 'Sanuthi', 'Ushara', 'Hashini', 'Saarya'] as const

export interface Participant {
  id: string
  name: string
}

export interface AppState {
  version: 2
  participants: Participant[]
  /** giverId -> receiverId, generated once before the first reveal. */
  assignments: Assignment
  /** Ids of participants who have already unfolded their slip. */
  revealed: string[]
}

/** Stable id derived from the name, e.g. "Sanuthi" -> "sanuthi". */
export const idFor = (name: string) => name.trim().toLocaleLowerCase().replace(/\s+/g, '-')

/** Creates a brand-new draw: the complete, validated assignment is made right here. */
export function createDraw(names: readonly string[] = PARTICIPANT_NAMES, rng: Rng = secureRandom): AppState {
  const participants = names.map((name) => ({ id: idFor(name), name }))
  const assignments = createAssignment(
    participants.map((p) => p.id),
    rng,
  )
  return { version: 2, participants, assignments, revealed: [] }
}

export function participantById(state: AppState, id: string): Participant | undefined {
  return state.participants.find((p) => p.id === id)
}

/** Looks up the pre-computed recipient. Never generates anything new. */
export function recipientFor(state: AppState, giverId: string): Participant | undefined {
  const receiverId = state.assignments[giverId]
  return receiverId ? participantById(state, receiverId) : undefined
}

export function hasRevealed(state: AppState, giverId: string): boolean {
  return state.revealed.includes(giverId)
}

export function markRevealed(state: AppState, giverId: string): AppState {
  if (hasRevealed(state, giverId) || !state.assignments[giverId]) return state
  return { ...state, revealed: [...state.revealed, giverId] }
}

/** Settings → Reset draw: throw the old draw away and make a fresh one with the same people. */
export function resetDraw(state: AppState, rng: Rng = secureRandom): AppState {
  return createDraw(
    state.participants.map((p) => p.name),
    rng,
  )
}

export function waitingParticipants(state: AppState): Participant[] {
  return state.participants.filter((p) => !hasRevealed(state, p.id))
}

/**
 * Runtime check for data loaded from storage. Also rejects a saved draw whose
 * names no longer match the preloaded list, so editing the list starts a new draw.
 */
export function isAppState(value: unknown, expectedNames: readonly string[] = PARTICIPANT_NAMES): value is AppState {
  if (!value || typeof value !== 'object') return false
  const s = value as Partial<AppState>
  if (s.version !== 2 || !Array.isArray(s.participants) || !Array.isArray(s.revealed)) return false
  if (!s.assignments || typeof s.assignments !== 'object') return false
  if (!s.participants.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string')) return false
  const names = s.participants.map((p) => p.name)
  if (names.length !== expectedNames.length || names.some((n, i) => n !== expectedNames[i])) return false
  const ids = s.participants.map((p) => p.id)
  if (!s.revealed.every((id) => typeof id === 'string' && ids.includes(id))) return false
  return isValidAssignment(ids, s.assignments)
}
