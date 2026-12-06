import { createContext, useContext } from 'react'
import type { SfxName } from './sfx'

export interface Settings {
  sound: boolean
  animations: boolean
}

export interface SettingsContextValue extends Settings {
  setSound: (on: boolean) => void
  setAnimations: (on: boolean) => void
  /** Plays a sound effect if sound is switched on. */
  sfx: (name: SfxName) => void
}

export const SettingsContext = createContext<SettingsContextValue | null>(null)

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>')
  return ctx
}
