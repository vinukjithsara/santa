import { RotateCcw, Settings, Sparkles, Users, Volume2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSettings } from '../lib/settingsContext'
import { ConfirmDialog, FestiveButton, Modal } from './ui'

interface SettingsPanelProps {
  open: boolean
  participantCount: number
  onClose: () => void
  onResetDraw: () => void
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 transition-colors ${
        checked ? 'border-pine bg-pine' : 'border-pine-dark/25 bg-pine-dark/15'
      }`}
    >
      <span className={`absolute left-1 top-1/2 text-[10px] font-bold text-white transition-opacity ${checked ? 'opacity-100' : 'opacity-0'} -translate-y-1/2`}>
        ON
      </span>
      <span
        className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-pine-dark/50 transition-opacity ${checked ? 'opacity-0' : 'opacity-100'}`}
      >
        OFF
      </span>
      <span
        className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[calc(100%-1.65rem)]' : 'left-0.5'}`}
      />
    </button>
  )
}

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <span className="text-santa">{icon}</span>
      <span className="flex-1 text-lg font-semibold">{title}</span>
      {children}
    </li>
  )
}

/**
 * The only organiser controls. Deliberately has no way to view, list or export
 * any assignment: the app never shows who picked whom.
 */
export function SettingsPanel({ open, participantCount, onClose, onResetDraw }: SettingsPanelProps) {
  const { sound, animations, setSound, setAnimations } = useSettings()
  const [confirmReset, setConfirmReset] = useState(false)

  return (
    <>
      <Modal open={open && !confirmReset} onClose={onClose} title="Settings" icon={<Settings className="size-7" />}>
        <ul className="divide-y divide-pine/10 overflow-hidden rounded-2xl border border-pine/15 bg-white/70">
          <Row icon={<Users className="size-5" />} title="Participants">
            <span className="rounded-full bg-gold/30 px-3 py-0.5 text-lg font-bold text-santa-dark">{participantCount}</span>
          </Row>
          <Row icon={<Volume2 className="size-5" />} title="Sound">
            <Switch checked={sound} onChange={setSound} label="Sound effects" />
          </Row>
          <Row icon={<Sparkles className="size-5" />} title="Animation">
            <Switch checked={animations} onChange={setAnimations} label="Animations" />
          </Row>
        </ul>

        <FestiveButton variant="red" className="mt-5 w-full" onClick={() => setConfirmReset(true)}>
          <RotateCcw className="size-5" /> Reset draw
        </FestiveButton>

        <p className="mt-4 text-xs leading-relaxed text-pine-dark/60">
          The app never shows who picked whom. Results are saved only on this device. A technically skilled person could still read
          them from the browser's storage, so this is not secret from the device owner in a security sense.
        </p>
      </Modal>

      <ConfirmDialog
        open={open && confirmReset}
        danger
        icon={<RotateCcw className="size-7" />}
        title="Reset the draw?"
        message={
          <>
            The current draw will be deleted and a completely new random one made. Everyone will need to pick again.{' '}
            <b>This cannot be undone.</b>
          </>
        }
        confirmLabel="Yes, reset draw"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false)
          onClose()
          onResetDraw()
        }}
      />
    </>
  )
}
