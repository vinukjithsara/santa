import { describe, expect, it } from 'vitest'
import type { DrawStatus } from './api'
import { createCoalescedRefresher, mergeStatus } from './statusSync'

const status = (roundId: string | null, completed: string[], active = true): DrawStatus => ({
  active,
  roundId,
  participants: ['vinuk', 'sanuthi', 'ushara'].map((id) => ({ id, name: id, completed: completed.includes(id) })),
})

describe('mergeStatus', () => {
  it('takes the server status on first load', () => {
    expect(mergeStatus(null, status('r1', ['vinuk']))).toEqual(status('r1', ['vinuk']))
  })

  it('adds newly completed people from the server', () => {
    expect(mergeStatus(status('r1', ['vinuk']), status('r1', ['vinuk', 'ushara']))).toEqual(status('r1', ['vinuk', 'ushara']))
  })

  it('never un-ticks someone because of an older response in the same round', () => {
    expect(mergeStatus(status('r1', ['vinuk', 'ushara']), status('r1', ['vinuk']))).toEqual(status('r1', ['vinuk', 'ushara']))
  })

  it('a reset (new round) replaces everything', () => {
    expect(mergeStatus(status('r1', ['vinuk', 'ushara']), status('r2', []))).toEqual(status('r2', []))
  })
})

describe('createCoalescedRefresher', () => {
  it('never drops a refresh requested while one is running', async () => {
    let serverValue = 0
    const seen: number[] = []
    let release!: () => void
    let calls = 0
    const refresh = createCoalescedRefresher(async () => {
      calls++
      const valueAtSend = serverValue // the request "leaves" with the server state at this moment
      if (calls === 1) await new Promise<void>((r) => (release = r))
      seen.push(valueAtSend)
    })

    const first = refresh() // request 1 starts (sees the old value)
    serverValue = 1 // someone draws on another phone
    const second = refresh() // live event arrives while request 1 is still in flight
    release()
    await Promise.all([first, second])

    expect(calls).toBe(2) // the second refresh was not dropped
    expect(seen.at(-1)).toBe(1) // the final applied state includes the draw
  })

  it('several requests during one fetch cause just one extra fetch', async () => {
    let calls = 0
    let release!: () => void
    const refresh = createCoalescedRefresher(async () => {
      calls++
      if (calls === 1) await new Promise<void>((r) => (release = r))
    })
    const p = refresh()
    void refresh()
    void refresh()
    void refresh()
    release()
    await p
    expect(calls).toBe(2)
  })
})
