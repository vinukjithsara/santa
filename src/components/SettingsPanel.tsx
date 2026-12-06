import { Lock, LogOut, RotateCcw, Settings, Sparkles, Unlock, Users, Volume2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSettings } from '../lib/settingsContext'
import { PasswordForm } from './PasswordForm'
import { FestiveButton, Modal } from './ui'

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
      <span className={`absolute left-1 top-1/2 -translate-y-1/2 text-[10px] font-bold text-white transition-opacity ${checked ? 'opacity-100' : 'opacity-0'}`}>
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

type Stage = 'login' | 'settings' | 'reset'

/**
 * Password-protected settings. Opening it always starts at the password prompt,
 * and closing it logs out again. It deliberately has no way to view, list or export
 * any assignment: the app never shows who picked whom.
 */
export function SettingsPanel({ open, participantCount, onClose, onResetDraw }: SettingsPanelProps) {
  const { sound, animations, setSound, setAnimations } = useSettings()
  const [stage, setStage] = useState<Stage>('login')

  /** Close and log out: the next visit asks for the password again. */
  const logout = () => {
    setStage('login')
    onClose()
  }

  return (
    <>
      {/* 1. password prompt */}
      <Modal open={open && stage === 'login'} onClose={logout} title="Organiser Login" icon={<Lock className="size-7" />}>
        <p className="mb-4 text-pine-dark/75">Enter the organiser password to open Settings.</p>
        <PasswordForm
          submitLabel={
            <>
              <Unlock className="size-5" /> Unlock
            </>
          }
          onSuccess={() => setStage('settings')}
          onCancel={logout}
        />
      </Modal>

      {/* 2. the settings themselves */}
      <Modal open={open && stage === 'settings'} onClose={logout} title="Settings" icon={<Settings className="size-7" />}>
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

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <FestiveButton variant="red" className="flex-1" onClick={() => setStage('reset')}>
            <RotateCcw className="size-5" /> Reset draw
          </FestiveButton>
          <FestiveButton variant="outline" className="flex-1" onClick={logout}>
            <LogOut className="size-5" /> Log out
          </FestiveButton>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-pine-dark/60">
          The app never shows who picked whom. Results and this password check live only in this browser, so a technically
          skilled person could still get around them. This is not secure in a security sense.
        </p>
      </Modal>

      {/* 3. reset needs the password again */}
      <Modal open={open && stage === 'reset'} onClose={logout} title="Reset the draw?" icon={<RotateCcw className="size-7" />}>
        <p className="mb-4 text-pine-dark/80">
          The current draw will be deleted and a completely new random one made. Everyone will need to pick again.{' '}
          <b>This cannot be undone.</b> Enter the password again to confirm.
        </p>
        <PasswordForm
          submitVariant="red"
          submitLabel={
            <>
              <RotateCcw className="size-5" /> Reset draw
            </>
          }
          onSuccess={() => {
            onResetDraw()
            logout()
          }}
          onCancel={() => setStage('settings')}
        />
      </Modal>
    </>
  )
}
