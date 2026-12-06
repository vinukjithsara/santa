/**
 * Secret Santa assignment algorithm.
 *
 * Rules every assignment must satisfy:
 *   1. Every participant gives to exactly one person.
 *   2. Every participant receives from exactly one person.
 *   3. Nobody gets themselves.
 *   4. No mutual pairs: if A gives to B, then B must not give to A.
 *
 * In permutation terms, rules 3 and 4 mean the permutation has no cycles of length 1
 * or 2. The whole draw is generated ONCE, before the first reveal. Turns only *look
 * up* the stored result, so the last participant always has a valid name.
 *
 * Approach (rejection sampling): draw a uniformly random permutation with
 * Fisher–Yates, validate it against all rules, and if it fails, draw again. Every
 * valid assignment is therefore equally likely. For 5 people, 24 of the 120
 * permutations are valid (one 5-person loop), so it takes about 5 tries on
 * average. If the attempt budget is ever exhausted (practically impossible), we
 * fall back to Sattolo's algorithm, which always produces one single loop through
 * everyone and so satisfies every rule. The result is validated before it is returned.
 */

/** Smallest group for which a valid draw exists (2 people could only swap). */
export const MIN_PARTICIPANTS_FOR_DRAW = 3

/** Returns a float in [0, 1). */
export type Rng = () => number

/** giverId -> receiverId */
export type Assignment = Record<string, string>

/** Cryptographically strong RNG (works on plain http too, unlike randomUUID). */
export const secureRandom: Rng = () => {
  const c = globalThis.crypto
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(1)
    c.getRandomValues(buf)
    return buf[0] / 4294967296
  }
  return Math.random()
}

/** Random integer in [0, maxExclusive), clamped so a misbehaving rng returning 1 is safe. */
function randomIndex(rng: Rng, maxExclusive: number): number {
  const i = Math.floor(rng() * maxExclusive)
  return Math.min(Math.max(i, 0), maxExclusive - 1)
}

/** Unbiased Fisher–Yates shuffle. Does not mutate the input. */
export function shuffle<T>(items: readonly T[], rng: Rng = secureRandom): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(rng, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Sattolo's algorithm: a random permutation consisting of one single cycle.
 * out[i] !== items[i] for every i (when length >= 2).
 */
export function sattoloCycle<T>(items: readonly T[], rng: Rng = secureRandom): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(rng, i) // strictly less than i
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Lists everything wrong with an assignment. An empty list means it is valid. */
export function findAssignmentProblems(ids: readonly string[], assignment: Assignment): string[] {
  const problems: string[] = []
  const idSet = new Set(ids)
  if (idSet.size !== ids.length) problems.push('Participant ids are not unique')

  const givers = Object.keys(assignment)
  if (givers.length !== ids.length) {
    problems.push(`Expected ${ids.length} givers, found ${givers.length}`)
  }

  const seenReceivers = new Set<string>()
  for (const giver of ids) {
    const receiver = assignment[giver]
    if (receiver === undefined) {
      problems.push(`${giver} has no recipient`)
      continue
    }
    if (!idSet.has(receiver)) problems.push(`${giver} was assigned unknown recipient ${receiver}`)
    if (receiver === giver) problems.push(`${giver} was assigned themselves`)
    else if (assignment[receiver] === giver && giver < receiver) {
      problems.push(`${giver} and ${receiver} were assigned to each other`)
    }
    if (seenReceivers.has(receiver)) problems.push(`${receiver} was assigned more than once`)
    seenReceivers.add(receiver)
  }
  for (const giver of givers) {
    if (!idSet.has(giver)) problems.push(`Unknown giver ${giver}`)
  }
  return problems
}

export function isValidAssignment(ids: readonly string[], assignment: Assignment): boolean {
  return findAssignmentProblems(ids, assignment).length === 0
}

function zip(givers: readonly string[], receivers: readonly string[]): Assignment {
  const out: Assignment = {}
  givers.forEach((g, i) => {
    out[g] = receivers[i]
  })
  return out
}

/**
 * Creates a complete, valid Secret Santa assignment for the given participant ids:
 * nobody gets themselves and no two people get each other.
 * Throws if fewer than 3 participants or duplicate ids are supplied.
 */
export function createAssignment(
  ids: readonly string[],
  rng: Rng = secureRandom,
  maxAttempts = 1000,
): Assignment {
  if (ids.length < MIN_PARTICIPANTS_FOR_DRAW) {
    throw new Error(`A draw without mutual pairs needs at least ${MIN_PARTICIPANTS_FOR_DRAW} participants`)
  }
  if (new Set(ids).size !== ids.length) throw new Error('Participant ids must be unique')

  let assignment: Assignment | null = null
  for (let attempt = 0; attempt < maxAttempts && !assignment; attempt++) {
    const candidate = zip(ids, shuffle(ids, rng))
    if (isValidAssignment(ids, candidate)) assignment = candidate
  }
  // Practically unreachable with a real RNG, but guarantees termination: one big
  // loop through everyone has no self-picks and no mutual pairs when n >= 3.
  assignment ??= zip(ids, sattoloCycle(ids, rng))

  const problems = findAssignmentProblems(ids, assignment)
  if (problems.length) throw new Error(`Generated an invalid assignment: ${problems.join('; ')}`)
  return assignment
}
