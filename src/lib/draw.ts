/**
 * Secret Santa assignment algorithm.
 *
 * The whole draw is generated ONCE, up front, when the organiser presses
 * "Start draw". Pressing the pick button afterwards only *reveals* the
 * pre-computed result, so the last participant can never be left with only
 * their own name in the bowl.
 *
 * Approach: draw a uniformly random permutation (Fisher–Yates) and keep it only
 * if it is a derangement (nobody maps to themselves). Roughly 1 in e (~37%) of
 * permutations are derangements, so this needs ~2.7 tries on average and gives
 * every valid assignment the same probability. As a hard guarantee, if the
 * attempt budget is ever exhausted we fall back to Sattolo's algorithm, which
 * always produces a single cycle (and therefore never a fixed point).
 * The result is validated before it is returned.
 */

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
 * Creates a complete, valid Secret Santa assignment for the given participant ids.
 * Throws if fewer than 2 participants or duplicate ids are supplied.
 */
export function createAssignment(
  ids: readonly string[],
  rng: Rng = secureRandom,
  maxAttempts = 1000,
): Assignment {
  if (ids.length < 2) throw new Error('A Secret Santa draw needs at least 2 participants')
  if (new Set(ids).size !== ids.length) throw new Error('Participant ids must be unique')

  let assignment: Assignment | null = null
  for (let attempt = 0; attempt < maxAttempts && !assignment; attempt++) {
    const receivers = shuffle(ids, rng)
    if (receivers.every((r, i) => r !== ids[i])) assignment = zip(ids, receivers)
  }
  // Practically unreachable with a real RNG ((1 - 1/e)^1000 ≈ 1e-199), but guarantees termination.
  assignment ??= zip(ids, sattoloCycle(ids, rng))

  const problems = findAssignmentProblems(ids, assignment)
  if (problems.length) throw new Error(`Generated an invalid assignment: ${problems.join('; ')}`)
  return assignment
}
