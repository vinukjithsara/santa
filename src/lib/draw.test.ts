import { describe, expect, it } from 'vitest'
import {
  createAssignment,
  findAssignmentProblems,
  isValidAssignment,
  sattoloCycle,
  shuffle,
  type Rng,
} from './draw'

/** Small deterministic PRNG so failures are reproducible. */
function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

/** Asserts every rule directly, independently of findAssignmentProblems. */
function expectAllRules(people: readonly string[], a: Record<string, string>) {
  expect(Object.keys(a).sort()).toEqual([...people].sort()) // everyone gives once
  expect(new Set(Object.values(a)).size).toBe(people.length) // everyone receives once
  for (const giver of people) {
    const receiver = a[giver]
    expect(people).toContain(receiver)
    expect(receiver).not.toBe(giver) // nobody gets themselves
    expect(a[receiver]).not.toBe(giver) // no mutual pair
  }
}

describe('createAssignment', () => {
  const counts = [3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 50, 75, 100]

  it.each(counts)('always produces a valid assignment for %i participants', (n) => {
    const people = ids(n)
    const runs = n <= 10 ? 2000 : 300
    for (let run = 0; run < runs; run++) {
      const a = createAssignment(people)
      expect(findAssignmentProblems(people, a)).toEqual([])
      expectAllRules(people, a)
    }
  })

  it.each(counts)('never allows self-picks or mutual pairs (%i participants, seeded)', (n) => {
    const people = ids(n)
    const rng = mulberry32(n * 7919)
    for (let run = 0; run < 500; run++) expectAllRules(people, createAssignment(people, rng))
  })

  it('the last participant to pick never gets themselves, whatever the picking order', () => {
    const rng = mulberry32(42)
    for (let n = 3; n <= 30; n++) {
      const people = ids(n)
      for (let run = 0; run < 200; run++) {
        const a = createAssignment(people, rng)
        const order = shuffle(people, rng) // random order people walk up to the computer
        const bowl = new Set(people)
        for (const giver of order) {
          const picked = a[giver]
          expect(picked).not.toBe(giver)
          expect(bowl.has(picked)).toBe(true) // slip was still in the bowl
          bowl.delete(picked)
        }
        expect(bowl.size).toBe(0)
      }
    }
  })

  it('refuses 2 people, because they could only swap (a mutual pair)', () => {
    expect(() => createAssignment(['a', 'b'])).toThrow()
  })

  it('3 people always form a loop of three', () => {
    const loops = [
      { a: 'b', b: 'c', c: 'a' },
      { a: 'c', b: 'a', c: 'b' },
    ]
    for (let run = 0; run < 500; run++) expect(loops).toContainEqual(createAssignment(['a', 'b', 'c']))
  })

  it('is uniform over the 6 valid draws of 4 people (no two-pair swaps)', () => {
    const people = ids(4)
    const rng = mulberry32(2024)
    const counts = new Map<string, number>()
    const runs = 30000
    for (let i = 0; i < runs; i++) {
      const a = createAssignment(people, rng)
      const key = people.map((p) => a[p]).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(6) // only the 4-person loops; a→b,b→a,c→d,d→c is excluded
    const expected = runs / 6
    for (const c of counts.values()) {
      expect(Math.abs(c - expected) / expected).toBeLessThan(0.06)
    }
  })

  it('falls back to a guaranteed derangement when the retry budget is exhausted', () => {
    // rng ≈ 1 makes Fisher–Yates return the identity (never a derangement)
    const stuck: Rng = () => 0.999999
    for (let n = 3; n <= 20; n++) {
      const people = ids(n)
      const a = createAssignment(people, stuck, 5)
      expect(isValidAssignment(people, a)).toBe(true)
    }
  })

  it('survives a broken rng that returns exactly 1 or 0', () => {
    for (const value of [0, 1]) {
      const a = createAssignment(ids(9), () => value)
      expect(isValidAssignment(ids(9), a)).toBe(true)
    }
  })

  it('does not mutate its input', () => {
    const people = ids(6)
    const copy = [...people]
    createAssignment(people)
    expect(people).toEqual(copy)
  })

  it('rejects fewer than 3 participants', () => {
    expect(() => createAssignment([])).toThrow()
    expect(() => createAssignment(['solo'])).toThrow()
  })

  it('rejects duplicate participants', () => {
    expect(() => createAssignment(['a', 'b', 'a'])).toThrow()
  })
})

describe('sattoloCycle', () => {
  it('never leaves an element in place', () => {
    const rng = mulberry32(7)
    for (let n = 2; n <= 40; n++) {
      const people = ids(n)
      for (let run = 0; run < 100; run++) {
        const out = sattoloCycle(people, rng)
        out.forEach((v, i) => expect(v).not.toBe(people[i]))
      }
    }
  })
})

describe('findAssignmentProblems', () => {
  it('detects mutual pairs', () => {
    const people = ['a', 'b', 'c', 'd']
    expect(findAssignmentProblems(people, { a: 'b', b: 'a', c: 'd', d: 'c' })).toEqual([
      'a and b were assigned to each other',
      'c and d were assigned to each other',
    ])
    expect(findAssignmentProblems(people, { a: 'b', b: 'c', c: 'd', d: 'a' })).toEqual([])
  })

  it('detects self-assignment, duplicates, missing and unknown entries', () => {
    const people = ['a', 'b', 'c']
    expect(findAssignmentProblems(people, { a: 'a', b: 'c', c: 'b' })).toContain('a was assigned themselves')
    expect(findAssignmentProblems(people, { a: 'b', b: 'a', c: 'a' })).toContain('a was assigned more than once')
    expect(findAssignmentProblems(people, { a: 'b', b: 'c' })).toContain('c has no recipient')
    expect(findAssignmentProblems(people, { a: 'b', b: 'c', c: 'z' })).toContain('c was assigned unknown recipient z')
    expect(findAssignmentProblems(people, { a: 'b', b: 'c', c: 'a' })).toEqual([])
  })
})
