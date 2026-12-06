import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SettingsContext, type Settings, type SettingsContextValue } from './settingsContext'
import { playSfx, type SfxName } from './sfx'

const KEY = 'secret-santa-bowl:settings'

function loadSettings(): Settings {
  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const defaults: Settings = { sound: true, animations: !prefersReduced }
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>
      return {
        sound: typeof s.sound === 'boolean' ? s.sound : defaults.sound,
        animations: typeof s.animations === 'boolean' ? s.animations : defaults.animations,
      }
    }
  } catch {
    // ignore unreadable settings
  }
  return defaults
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      // storage unavailable: settings last for this session only
    }
  }, [settings])

  const sfx = useCallback((name: SfxName) => {
    if (settings.sound) playSfx(name)
  }, [settings.sound])

  const value = useMemo<SettingsContextValue>(
    () => ({
      ...settings,
      setSound: (sound) => setSettings((s) => ({ ...s, sound })),
      setAnimations: (animations) => setSettings((s) => ({ ...s, animations })),
      sfx,
    }),
    [settings, sfx],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}
