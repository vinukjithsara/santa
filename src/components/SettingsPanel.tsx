import { Lock, LogOut, Play, RotateCcw, Settings, Sparkles, Unlock, Users, Volume2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { errorMessage, resetDraw, verifySettingsPassword } from '../lib/api'
import { useSettings } from '../lib/settingsContext'
import { PasswordForm } from './PasswordForm'
import { FestiveButton, Modal } from './ui'

interface SettingsPanelProps {
  open: boolean
  participantCount: number
  /** Whether a draw is currently running (false before the very first start). */
  drawActive: boolean
  onClose: () => void
  /** Called after the server has made a fresh draw. */
  onDrawReset: () => void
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
 * Password-protected settings. The password is checked by the server (Supabase), and
 * Reset Draw checks it again on the server. Opening always starts at the password prompt,
 * and closing logs out. There is deliberately no way to view any assignment.
 */
export function SettingsPanel({ open, participantCount, drawActive, onClose, onDrawReset }: SettingsPanelProps) {
  const { sound, animations, setSound, setAnimations } = useSettings()
  const [stage, setStage] = useState<Stage>('login')
  /** Close and log out: the next visit asks for the password again. */
  const logout = () => {
    setStage('login')
    onClose()
  }

  const startLabel = drawActive ? 'Reset draw' : 'Start draw'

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
          onSubmit={async (password) => {
            const res = await verifySettingsPassword(password)
            if (res.ok) {
              setStage('settings')
              return null
            }
            return errorMessage(res.error, res.retryAfterSeconds)
          }}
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
          <FestiveButton variant={drawActive ? 'red' : 'green'} className="flex-1" onClick={() => setStage('reset')}>
            {drawActive ? <RotateCcw className="size-5" /> : <Play className="size-5" />} {startLabel}
          </FestiveButton>
          <FestiveButton variant="outline" className="flex-1" onClick={logout}>
            <LogOut className="size-5" /> Log out
          </FestiveButton>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-pine-dark/60">
          The app never shows who picked whom: the assignments stay locked inside the database, and each person only sees
          their own result when they pick.
        </p>
      </Modal>

      {/* 3. confirm start / reset: needs the password again, checked by the server */}
      <Modal open={open && stage === 'reset'} onClose={logout} title={drawActive ? 'Reset the draw?' : 'Start the draw?'} icon={<RotateCcw className="size-7" />}>
        <p className="mb-4 text-pine-dark/80">
          {drawActive ? (
            <>
              The current draw will be deleted and a completely new random one made. Everyone will need to pick again.{' '}
              <b>This cannot be undone.</b>
            </>
          ) : (
            <>A random draw for all {participantCount} people will be made. After that, everyone can pick.</>
          )}{' '}
          Enter the password to confirm.
        </p>
        <PasswordForm
          submitVariant={drawActive ? 'red' : 'green'}
          submitLabel={
            <>
              <RotateCcw className="size-5" /> {startLabel}
            </>
          }
          onSubmit={async (password) => {
            const res = await resetDraw(password)
            if (!res.ok) return errorMessage(res.error, res.retryAfterSeconds)
            onDrawReset()
            logout()
            return null
          }}
          onCancel={() => setStage('settings')}
        >
        </PasswordForm>
      </Modal>

    </>
  )
}
