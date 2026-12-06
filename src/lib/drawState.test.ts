import { describe, expect, it } from 'vitest'
import { isValidAssignment, shuffle, type Rng } from './draw'
import {
  createDraw,
  isAppState,
  markRevealed,
  PARTICIPANT_NAMES,
  recipientFor,
  resetDraw,
  waitingParticipants,
} from './drawState'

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

describe('the five preloaded participants', () => {
  it('are Vinuk, Sanuthi, Ushara, Hashini and Saarya', () => {
    expect(createDraw().participants.map((p) => p.name)).toEqual(['Vinuk', 'Sanuthi', 'Ushara', 'Hashini', 'Saarya'])
  })

  it('every draw: unique recipients, nobody gets themselves, no two people get each other', () => {
    for (let run = 0; run < 10000; run++) {
      const s = createDraw()
      const ids = s.participants.map((p) => p.id)
      expect(isValidAssignment(ids, s.assignments)).toBe(true)
      const recipients = s.participants.map((p) => recipientFor(s, p.id)!.name)
      expect(new Set(recipients).size).toBe(5) // everyone receives exactly one gift
      for (const p of s.participants) {
        const r = recipientFor(s, p.id)!
        expect(r.name).not.toBe(p.name) // nobody picks themselves
        expect(recipientFor(s, r.id)!.name).not.toBe(p.name) // e.g. never Vinuk → Hashini and Hashini → Vinuk
      }
    }
  })

  it('every five-person draw is one single loop through everyone', () => {
    // With 5 people, "no self-picks and no mutual pairs" leaves only a 5-person loop.
    for (let run = 0; run < 2000; run++) {
      const s = createDraw()
      const seen = new Set<string>()
      let id = s.participants[0].id
      while (!seen.has(id)) {
        seen.add(id)
        id = s.assignments[id]
      }
      expect(seen.size).toBe(5)
      expect(id).toBe(s.participants[0].id)
    }
  })

  it('rejects the example Vinuk → Hashini, Hashini → Vinuk', () => {
    const ids = PARTICIPANT_NAMES.map((n) => n.toLowerCase())
    const withMutualPair = { vinuk: 'hashini', hashini: 'vinuk', sanuthi: 'ushara', ushara: 'saarya', saarya: 'sanuthi' }
    expect(isValidAssignment(ids, withMutualPair)).toBe(false)
  })

  it('the final participant always gets a valid recipient, whatever order people pick in', () => {
    const rng = mulberry32(25)
    for (let run = 0; run < 5000; run++) {
      let s = createDraw(PARTICIPANT_NAMES, rng)
      const order = shuffle(s.participants, rng)
      const bowl = new Set(s.participants.map((p) => p.id))
      for (const p of order) {
        const r = recipientFor(s, p.id)!
        expect(r.id).not.toBe(p.id)
        expect(s.assignments[r.id]).not.toBe(p.id)
        expect(bowl.has(r.id)).toBe(true)
        bowl.delete(r.id)
        s = markRevealed(s, p.id)
      }
      expect(bowl.size).toBe(0)
      expect(waitingParticipants(s)).toHaveLength(0)
    }
  })

  it('all 24 possible valid draws for five people come up about equally often', () => {
    const rng = mulberry32(2026)
    const counts = new Map<string, number>()
    const runs = 48000
    for (let i = 0; i < runs; i++) {
      const s = createDraw(PARTICIPANT_NAMES, rng)
      const key = s.participants.map((p) => s.assignments[p.id]).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(24)
    const expected = runs / 24
    for (const c of counts.values()) expect(Math.abs(c - expected) / expected).toBeLessThan(0.08)
  })
})

describe('revealing', () => {
  it('never changes the assignment between turns', () => {
    let s = createDraw()
    const frozen = { ...s.assignments }
    for (const p of s.participants) {
      const first = recipientFor(s, p.id)
      for (let i = 0; i < 20; i++) expect(recipientFor(s, p.id)).toEqual(first)
      s = markRevealed(s, p.id)
      expect(s.assignments).toEqual(frozen)
    }
  })

  it('marks a participant as having picked exactly once', () => {
    let s = createDraw()
    const id = s.participants[0].id
    s = markRevealed(s, id)
    expect(markRevealed(s, id)).toBe(s)
    expect(waitingParticipants(s)).toHaveLength(4)
  })

  it('reset makes a fresh valid draw for the same five people', () => {
    let s = createDraw()
    s = markRevealed(s, s.participants[0].id)
    const r = resetDraw(s)
    expect(r.revealed).toEqual([])
    expect(r.participants).toEqual(s.participants)
    expect(isValidAssignment(r.participants.map((p) => p.id), r.assignments)).toBe(true)
    // repeated resets keep producing valid draws, and not always the same one
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const next = resetDraw(r)
      expect(isValidAssignment(next.participants.map((p) => p.id), next.assignments)).toBe(true)
      seen.add(JSON.stringify(next.assignments))
    }
    expect(seen.size).toBeGreaterThan(10)
  })
})

describe('isAppState (loading a saved draw)', () => {
  it('accepts a saved draw and rejects tampered or outdated ones', () => {
    const s = markRevealed(createDraw(), 'vinuk')
    expect(isAppState(JSON.parse(JSON.stringify(s)))).toBe(true)
    expect(isAppState({ ...s, assignments: { ...s.assignments, vinuk: 'vinuk' } })).toBe(false)
    expect(
      isAppState({
        ...s,
        assignments: { vinuk: 'hashini', hashini: 'vinuk', sanuthi: 'ushara', ushara: 'saarya', saarya: 'sanuthi' },
      }),
    ).toBe(false) // a saved draw with a mutual pair is rejected
    expect(isAppState({ ...s, revealed: ['nobody'] })).toBe(false)
    expect(isAppState({ ...s, version: 1 })).toBe(false)
    expect(isAppState(s, ['Vinuk', 'Sanuthi', 'Ushara', 'Hashini'])).toBe(false) // name list changed
    expect(isAppState(null)).toBe(false)
  })
})
