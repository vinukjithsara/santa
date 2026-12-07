import type { DrawStatus } from './api'

/**
 * Combines a freshly fetched status with what this phone already shows.
 * Within the same draw round, "completed" can only go from false to true, so a response
 * that was sent a moment before someone's draw can never un-tick them. A new round
 * (after Reset draw) replaces everything.
 */
export function mergeStatus(prev: DrawStatus | null, next: DrawStatus): DrawStatus {
  if (!prev || prev.roundId !== next.roundId || prev.active !== next.active) return next
  const wasCompleted = new Set(prev.participants.filter((p) => p.completed).map((p) => p.id))
  return {
    ...next,
    participants: next.participants.map((p) => (p.completed || !wasCompleted.has(p.id) ? p : { ...p, completed: true })),
  }
}

/**
 * Wraps a fetch so that calls are never dropped: if a refresh is requested while one is
 * already running, exactly one more fetch runs right after it. That later fetch is
 * guaranteed to start after the request, so it sees every change made before it.
 */
export function createCoalescedRefresher(run: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null
  let again = false
  return () => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      try {
        do {
          again = false
          await run()
        } while (again)
      } finally {
        running = null
      }
    })()
    return running
  }
}
