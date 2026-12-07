import { useCallback, useEffect, useMemo, useState } from 'react'
import { announceChange, fetchDrawStatus, isConfigured, subscribeToDraw, type DrawStatus } from './api'
import { createCoalescedRefresher, mergeStatus } from './statusSync'

/** Safety-net re-check while Realtime says it is connected (in case events silently stop). */
const LIVE_POLL_MS = 10_000
/** Re-check interval while Realtime is not connected. */
const FALLBACK_POLL_MS = 4_000

/**
 * The shared draw status (who has picked), always read from the database:
 *  - on load, and whenever the phone/tab becomes active again (also after "back"),
 *  - whenever Realtime signals a change (database change OR another phone's broadcast),
 *  - every 10 s as a safety net even while Live, every 4 s while not Live.
 * Requests are never dropped: a refresh asked for during another one runs right after it.
 */
export function useDrawStatus() {
  const [status, setStatus] = useState<DrawStatus | null>(null)
  const [error, setError] = useState<'network' | 'server' | 'not_configured' | 'needs_migration' | null>(isConfigured ? null : 'not_configured')
  const [live, setLive] = useState(false)
  const [lastSync, setLastSync] = useState<Date | null>(null)

  const refresh = useMemo(
    () =>
      createCoalescedRefresher(async () => {
        if (!isConfigured) return
        const res = await fetchDrawStatus()
        if (res.ok) {
          setStatus((prev) => mergeStatus(prev, res.status))
          setError(null)
          setLastSync(new Date())
        } else {
          setError(res.error)
        }
      }),
    [],
  )

  /** Right after this phone's own draw: tick locally and tell the other phones. */
  const markCompleted = useCallback((id: string) => {
    setStatus((s) => s && { ...s, participants: s.participants.map((p) => (p.id === id ? { ...p, completed: true } : p)) })
    announceChange()
  }, [])

  /** After Reset draw: re-read and tell the other phones. */
  const drawWasReset = useCallback(() => {
    void refresh()
    announceChange()
  }, [refresh])

  useEffect(() => {
    // Initial load from the server (an external system), so updating state here is intended.
    // oxlint-disable-next-line react/set-state-in-effect
    void refresh()
    const unsubscribe = subscribeToDraw({
      onChange: () => void refresh(),
      onLive: (isLive) => {
        setLive(isLive)
        if (isLive) void refresh() // catch anything that changed while (re)connecting
      },
    })
    const onWake = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('online', onWake)
    window.addEventListener('focus', onWake)
    window.addEventListener('pageshow', onWake) // page restored from the back/forward cache
    document.addEventListener('visibilitychange', onWake)
    return () => {
      unsubscribe()
      window.removeEventListener('online', onWake)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('pageshow', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [refresh])

  // Always keep a slow safety-net poll; faster while Realtime is not connected.
  useEffect(() => {
    if (!isConfigured) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, live ? LIVE_POLL_MS : FALLBACK_POLL_MS)
    return () => window.clearInterval(t)
  }, [live, refresh])

  return { status, error, live, lastSync, refresh, markCompleted, drawWasReset }
}
