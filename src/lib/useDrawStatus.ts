import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchDrawStatus, isConfigured, subscribeToDraw, type DrawStatus } from './api'

const FALLBACK_POLL_MS = 5000

/**
 * The shared draw status (who has picked), kept up to date on every phone:
 *  - one request on load,
 *  - Supabase Realtime pushes changes instantly,
 *  - if Realtime is down, it falls back to polling every 5 s,
 *  - it refreshes when the phone comes back online or the tab becomes visible.
 */
export function useDrawStatus() {
  const [status, setStatus] = useState<DrawStatus | null>(null)
  const [error, setError] = useState<'network' | 'server' | 'not_configured' | null>(isConfigured ? null : 'not_configured')
  const [live, setLive] = useState(false)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (!isConfigured || inFlight.current) return
    inFlight.current = true
    try {
      const res = await fetchDrawStatus()
      if (res.ok) {
        setStatus(res.status)
        setError(null)
      } else {
        setError(res.error)
      }
    } finally {
      inFlight.current = false
    }
  }, [])

  /** Update one participant locally (e.g. right after this phone's own draw). */
  const markCompleted = useCallback((id: string) => {
    setStatus((s) => s && { ...s, participants: s.participants.map((p) => (p.id === id ? { ...p, completed: true } : p)) })
  }, [])

  useEffect(() => {
    // Initial load from the server (an external system), so updating state here is intended.
    // oxlint-disable-next-line react/set-state-in-effect
    void refresh()
    const unsubscribe = subscribeToDraw({
      onParticipant: (id, completed) =>
        setStatus((s) => s && { ...s, participants: s.participants.map((p) => (p.id === id ? { ...p, completed } : p)) }),
      onDrawChanged: () => void refresh(),
      onLive: (isLive) => {
        setLive(isLive)
        if (isLive) void refresh() // catch anything that changed while connecting
      },
    })
    const onWake = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('online', onWake)
    document.addEventListener('visibilitychange', onWake)
    return () => {
      unsubscribe()
      window.removeEventListener('online', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [refresh])

  // Fallback polling only while Realtime is not connected.
  useEffect(() => {
    if (live || !isConfigured) return
    const t = window.setInterval(() => void refresh(), FALLBACK_POLL_MS)
    return () => window.clearInterval(t)
  }, [live, refresh])

  return { status, error, live, refresh, markCompleted }
}
