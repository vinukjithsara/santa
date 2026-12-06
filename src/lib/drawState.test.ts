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

  it('every draw gives all five people a unique recipient and nobody gets themselves', () => {
    for (let run = 0; run < 10000; run++) {
      const s = createDraw()
      const ids = s.participants.map((p) => p.id)
      expect(isValidAssignment(ids, s.assignments)).toBe(true)
      const recipients = s.participants.map((p) => recipientFor(s, p.id)!.name)
      expect(new Set(recipients).size).toBe(5) // everyone receives exactly one gift
      s.participants.forEach((p, i) => expect(recipients[i]).not.toBe(p.name))
    }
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
        expect(bowl.has(r.id)).toBe(true)
        bowl.delete(r.id)
        s = markRevealed(s, p.id)
      }
      expect(bowl.size).toBe(0)
      expect(waitingParticipants(s)).toHaveLength(0)
    }
  })

  it('all 44 possible valid draws for five people come up about equally often', () => {
    const rng = mulberry32(2026)
    const counts = new Map<string, number>()
    const runs = 88000
    for (let i = 0; i < runs; i++) {
      const s = createDraw(PARTICIPANT_NAMES, rng)
      const key = s.participants.map((p) => s.assignments[p.id]).join(',')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(44)
    const expected = runs / 44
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
  })
})

describe('isAppState (loading a saved draw)', () => {
  it('accepts a saved draw and rejects tampered or outdated ones', () => {
    const s = markRevealed(createDraw(), 'vinuk')
    expect(isAppState(JSON.parse(JSON.stringify(s)))).toBe(true)
    expect(isAppState({ ...s, assignments: { ...s.assignments, vinuk: 'vinuk' } })).toBe(false)
    expect(isAppState({ ...s, revealed: ['nobody'] })).toBe(false)
    expect(isAppState({ ...s, version: 1 })).toBe(false)
    expect(isAppState(s, ['Vinuk', 'Sanuthi', 'Ushara', 'Hashini'])).toBe(false) // name list changed
    expect(isAppState(null)).toBe(false)
  })
})
