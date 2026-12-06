import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Gift, KeyRound, Loader2, PartyPopper, RefreshCw, UserRound, WifiOff } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { drawSecretSanta, errorMessage, type DrawStatus } from '../lib/api'
import { useSettings } from '../lib/settingsContext'
import { Bowl } from './Bowl'
import { GiftBox } from './GiftBox'
import { FestiveButton } from './ui'

interface WelcomeScreenProps {
  status: DrawStatus | null
  /** Connection problem, if any (status may still hold the last known data). */
  connectionError: 'network' | 'server' | 'not_configured' | null
  live: boolean
  onRetry: () => void
  /** The server confirmed this participant's draw; the slip has come out of the bowl. */
  onPicked: (giverName: string, recipient: string) => void
  /** Mark a participant as completed locally (before the live update arrives). */
  onCompleted: (id: string) => void
}

type Phase = 'idle' | 'checking' | 'emerging'

function BowlWithGifts({ slips, shaking, children }: { slips: number; shaking?: boolean; children?: ReactNode }) {
  return (
    <div className="relative mt-2 w-[min(480px,82vw,max(260px,calc((100dvh-560px)*1.21)))] lg:w-[min(520px,100%,max(320px,calc((100dvh-260px)*1.21)))]">
      <Bowl slips={slips} shaking={shaking} className="w-full" />
      {/* presents arranged around the bowl */}
      <GiftBox tall box="#c8102e" boxDark="#a10d25" ribbon="#f4c542" className="absolute -left-[9%] bottom-[2%] z-10 w-[21%]" delay={0.2} />
      <GiftBox box="#146b3a" boxDark="#0f5530" ribbon="#fffaf0" className="absolute left-[8%] bottom-[-3%] z-10 w-[16%]" delay={0.4} />
      <GiftBox box="#f4c542" boxDark="#d9a82a" ribbon="#c8102e" className="absolute -right-[8%] bottom-[1%] z-10 w-[19%]" delay={0.3} />
      {children}
    </div>
  )
}

function InfoCard({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="candy-border mt-6 w-full max-w-xl rounded-3xl px-6 py-6 text-center text-pine-dark shadow-2xl"
    >
      <div className="mx-auto w-fit text-santa">{icon}</div>
      <h2 className="mt-2 font-display text-3xl font-bold text-santa sm:text-4xl">{title}</h2>
      {children && <div className="mt-2 text-lg">{children}</div>}
    </motion.div>
  )
}

export function WelcomeScreen({ status, connectionError, live, onRetry, onPicked, onCompleted }: WelcomeScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const busy = useRef(false) // blocks double taps / duplicate submissions
  const result = useRef<{ giverName: string; recipient: string } | null>(null)
  const { animations, sfx } = useSettings()

  // ---- no data yet: setup problem, offline, or loading ----
  if (!status) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pb-32 pt-2">
        <BowlWithGifts slips={5} />
        {connectionError === 'not_configured' ? (
          <InfoCard icon={<KeyRound className="size-12" />} title="Almost ready!">
            The organiser still needs to connect Supabase (see the README: <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code>).
          </InfoCard>
        ) : connectionError ? (
          <InfoCard icon={<WifiOff className="size-12" />} title="Can't reach the North Pole">
            <p>{errorMessage(connectionError)}</p>
            <FestiveButton variant="green" className="mt-4" onClick={onRetry}>
              <RefreshCw className="size-5" /> Try again
            </FestiveButton>
          </InfoCard>
        ) : (
          <div className="mt-6 flex items-center gap-2 text-lg text-snow/80">
            <Loader2 className="size-5 animate-spin" /> Loading the draw…
          </div>
        )}
      </div>
    )
  }

  const total = status.participants.length
  const waiting = status.participants.filter((p) => !p.completed)
  const selected = waiting.find((p) => p.id === selectedId) ?? null
  const picking = phase !== 'idle'

  if (status.active && waiting.length === 0 && !picking) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pb-32 pt-2">
        <BowlWithGifts slips={0} />
        <InfoCard icon={<PartyPopper className="size-12" />} title="The bowl is empty!">
          Everyone has their Secret Santa. Merry Christmas and happy gift hunting! 🎁
        </InfoCard>
      </div>
    )
  }

  const finish = () => {
    const r = result.current
    result.current = null
    busy.current = false
    setPhase('idle')
    if (r) onPicked(r.giverName, r.recipient)
  }

  const pick = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!selected || busy.current) return
    if (!/^\d{6}$/.test(pin.trim())) {
      setMessage('Enter your 6-digit PIN.')
      return
    }
    busy.current = true
    setMessage(null)
    setPhase('checking')
    sfx('shake')
    const giver = selected
    const [res] = await Promise.all([drawSecretSanta(giver.id, pin), new Promise((r) => setTimeout(r, animations ? 1000 : 0))])

    if (!res.ok) {
      busy.current = false
      setPhase('idle')
      setMessage(errorMessage(res.error, res.retryAfterSeconds))
      if (res.error === 'already_picked') {
        onCompleted(giver.id)
        setSelectedId(null)
        setPin('')
      }
      return
    }

    // Success: the server has already marked this participant as completed.
    onCompleted(giver.id)
    setSelectedId(null)
    setPin('')
    result.current = { giverName: giver.name, recipient: res.recipient }
    sfx('whoosh')
    if (animations) setPhase('emerging')
    else finish()
  }

  const chooseName = (id: string, completed: boolean) => {
    if (picking) return
    if (completed) {
      setSelectedId(null)
      setMessage('This participant has already picked!')
      return
    }
    setMessage(null)
    setPin('')
    if (id !== selectedId) sfx('select')
    setSelectedId(id === selectedId ? null : id)
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl items-center gap-x-12 px-4 pb-32 lg:max-w-6xl lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col items-center">
        {/* progress + live status */}
        <div className="mt-3 flex items-center gap-3 rounded-full border border-gold/40 bg-pine-dark/60 px-4 py-1.5 text-sm font-semibold text-gold-light shadow-lg sm:text-base">
          <Gift className="size-4" />
          {status.active ? `${waiting.length} ${waiting.length === 1 ? 'slip' : 'slips'} left in the bowl` : 'Waiting to start'}
          <span
            className={`flex items-center gap-1.5 border-l border-gold/30 pl-3 text-xs font-medium ${connectionError ? 'text-santa-light' : 'text-snow/70'}`}
            title={live ? 'Live updates are on' : 'Checking for updates every few seconds'}
          >
            <span className={`size-2 rounded-full ${connectionError ? 'bg-santa-light' : live ? 'bg-[#38d26b]' : 'bg-gold'}`} />
            {connectionError ? 'Offline' : live ? 'Live' : 'Syncing'}
          </span>
        </div>

        {/* the bowl + the slip that comes out of it */}
        <BowlWithGifts slips={status.active ? waiting.length + (phase === 'emerging' ? 1 : 0) : total} shaking={phase === 'checking'}>
          <AnimatePresence>
            {phase === 'emerging' && (
              <motion.div
                className="pointer-events-none absolute left-1/2 top-[28%] z-20"
                initial={{ x: '-50%', y: 20, scale: 0.5, opacity: 0, rotate: 0 }}
                animate={{ y: [20, -30, -170], scale: [0.5, 1, 1.8], opacity: [0, 1, 1], rotate: [0, -12, 6, 0] }}
                transition={{ duration: 1.4, ease: 'easeOut' }}
                onAnimationComplete={finish}
              >
                <div className="relative h-16 w-28 drop-shadow-[0_0_25px_rgba(253,230,138,0.9)]">
                  <div className="absolute inset-x-0 top-0 h-1/2 rounded-t-md border border-[#c9b48a] bg-[#fffaf0]" />
                  <div className="absolute inset-x-0 bottom-0 h-1/2 rounded-b-md border border-[#c9b48a] bg-[#f3e6c6]" />
                  <div className="absolute left-1/2 top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-santa text-xs text-gold shadow">
                    ★
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </BowlWithGifts>
      </div>

      <div className="mt-4 flex w-full flex-col items-center lg:mt-0">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full rounded-3xl border-2 border-gold/40 bg-[#0b2a1c]/95 p-4 shadow-2xl sm:p-5"
        >
          {!status.active ? (
            <div className="py-4 text-center">
              <p className="font-display text-3xl font-bold text-gold">The draw starts soon 🎄</p>
              <p className="mt-2 text-snow/75">The organiser will start it and give everyone their private PIN.</p>
            </div>
          ) : (
            <>
              <h2 className="flex items-center justify-center gap-2 text-lg font-semibold text-snow sm:text-xl">
                <span className="grid size-7 place-items-center rounded-full bg-gold text-sm font-bold text-santa-dark">1</span>
                Who are you?
              </h2>

              <ul className="mt-4 flex flex-wrap justify-center gap-2.5 sm:gap-3">
                {status.participants.map((p, i) => {
                  const isSelected = p.id === selectedId
                  return (
                    <motion.li key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }}>
                      <motion.button
                        type="button"
                        aria-disabled={p.completed || picking}
                        onClick={() => chooseName(p.id, p.completed)}
                        whileHover={p.completed || picking ? undefined : { y: -3 }}
                        whileTap={p.completed || picking ? undefined : { scale: 0.95 }}
                        aria-pressed={isSelected}
                        title={p.completed ? 'Already picked' : undefined}
                        className={`flex min-w-32 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-lg font-semibold transition-colors ${
                          isSelected
                            ? 'border-white bg-gradient-to-b from-gold-light to-gold text-santa-dark shadow-[0_0_22px_rgba(244,197,66,0.75)]'
                            : p.completed
                              ? 'cursor-not-allowed border-[#38d26b]/30 bg-white/5 text-snow/40'
                              : 'border-white/25 bg-white/10 text-snow hover:border-gold/70 hover:bg-white/15'
                        }`}
                      >
                        {p.completed ? (
                          <CircleCheck className="size-5 text-[#38d26b]" aria-label="Already picked" />
                        ) : (
                          <UserRound className="size-5 opacity-70" />
                        )}
                        {p.name}
                      </motion.button>
                    </motion.li>
                  )
                })}
              </ul>

              {/* step 2: private PIN */}
              <AnimatePresence initial={false}>
                {selected && (
                  <motion.form
                    key="pin"
                    onSubmit={pick}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                    autoComplete="off"
                    onAnimationComplete={(def) => {
                      // On phones the PIN box opens below the fold: bring it (and any message) into view.
                      if (typeof def === 'object' && def && 'opacity' in def && def.opacity === 1) {
                        document.getElementById('pin')?.scrollIntoView({ block: 'center', behavior: animations ? 'smooth' : 'auto' })
                      }
                    }}
                  >
                    <label htmlFor="pin" className="mt-4 flex items-center justify-center gap-2 text-base text-gold-light sm:text-lg">
                      <span className="grid size-7 place-items-center rounded-full bg-gold text-sm font-bold text-santa-dark">2</span>
                      Hi <b>{selected.name}</b>! Enter your private PIN
                    </label>
                    <input
                      id="pin"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoFocus
                      autoComplete="off"
                      disabled={picking}
                      value={pin}
                      onChange={(e) => {
                        setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                        setMessage(null)
                      }}
                      placeholder="••••••"
                      aria-label={`PIN for ${selected.name}`}
                      className="mx-auto mt-3 block w-52 rounded-2xl border-2 border-gold/50 bg-white/95 px-4 py-3 text-center text-2xl tracking-[0.5em] text-pine-dark outline-none focus:border-gold focus:ring-4 focus:ring-gold/30"
                    />
                  </motion.form>
                )}
              </AnimatePresence>

              <p role="status" aria-live="polite" className={`mt-4 min-h-7 text-center text-base sm:text-lg ${message ? 'font-semibold text-[#ffb4bd]' : 'text-snow/60'}`}>
                {message ?? (selected ? 'Nobody else is looking? Then press the big red button.' : 'Tap your own name. Names with a ✓ have already picked.')}
              </p>
            </>
          )}
        </motion.section>

        {status.active && (
          <motion.div
            animate={selected && !picking && pin.length === 6 ? { scale: [1, 1.04, 1] } : { scale: 1 }}
            transition={{ duration: 1.4, repeat: selected && !picking && pin.length === 6 ? Infinity : 0 }}
            className="mt-5 w-full sm:w-auto lg:w-full"
          >
            <FestiveButton
              size="xl"
              className="w-full sm:min-w-[440px] lg:min-w-0"
              disabled={(!selected || pin.length !== 6) && !picking}
              aria-busy={picking}
              onClick={() => void pick()}
            >
              {picking ? <Loader2 className="size-7 animate-spin sm:size-9" /> : <Gift className="size-7 sm:size-9" />}
              {picking ? 'Drawing a slip…' : 'Pick my Secret Santa'}
            </FestiveButton>
          </motion.div>
        )}
      </div>
    </div>
  )
}
