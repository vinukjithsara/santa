import { AnimatePresence, motion } from 'framer-motion'
import { Check, Gift, PartyPopper, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { hasRevealed, waitingParticipants, type AppState } from '../lib/drawState'
import { useSettings } from '../lib/settingsContext'
import { Bowl } from './Bowl'
import { GiftBox } from './GiftBox'
import { FestiveButton } from './ui'

interface WelcomeScreenProps {
  state: AppState
  /** Called once the slip has come out of the bowl. */
  onPicked: (giverId: string) => void
}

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

export function WelcomeScreen({ state, onPicked }: WelcomeScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const { animations, sfx } = useSettings()

  const waiting = waitingParticipants(state)
  const total = state.participants.length
  const done = total - waiting.length
  const selected = waiting.find((p) => p.id === selectedId) ?? null

  const finishPick = (id = selected?.id) => {
    if (!id) return
    setPicking(false)
    setSelectedId(null)
    onPicked(id)
  }

  const pick = () => {
    if (!selected || picking) return
    if (!animations) {
      // Animation OFF: go straight to the private reveal.
      sfx('whoosh')
      finishPick(selected.id)
      return
    }
    sfx('shake')
    window.setTimeout(() => sfx('whoosh'), 900)
    setPicking(true)
  }

  if (waiting.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pb-32 pt-2 text-center">
        <BowlWithGifts slips={0} />
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="candy-border mt-6 rounded-3xl px-6 py-6 text-pine-dark shadow-2xl"
        >
          <PartyPopper className="mx-auto size-12 text-santa" />
          <h2 className="mt-2 font-display text-4xl font-bold text-santa">The bowl is empty!</h2>
          <p className="mt-2 text-lg">Everyone has their Secret Santa. Merry Christmas and happy gift hunting! 🎁</p>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl items-center gap-x-12 px-4 pb-32 lg:max-w-6xl lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col items-center">
        {/* progress */}
        <div className="mt-3 flex items-center gap-3 rounded-full border border-gold/40 bg-pine-dark/60 px-4 py-1.5 text-sm font-semibold text-gold-light shadow-lg sm:text-base">
          <Gift className="size-4" />
          {waiting.length} {waiting.length === 1 ? 'slip' : 'slips'} left in the bowl
          <div className="h-2 w-20 overflow-hidden rounded-full bg-white/15 sm:w-28">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-gold to-gold-light"
              animate={{ width: `${(done / total) * 100}%` }}
            />
          </div>
        </div>

        {/* the bowl + the slip that comes out of it */}
        <BowlWithGifts slips={waiting.length} shaking={picking}>
          <AnimatePresence>
            {picking && (
              <motion.div
                className="pointer-events-none absolute left-1/2 top-[28%] z-20"
                initial={{ x: '-50%', y: 20, scale: 0.5, opacity: 0, rotate: 0 }}
                animate={{ y: [20, -30, -170], scale: [0.5, 1, 1.8], opacity: [0, 1, 1], rotate: [0, -12, 6, 0] }}
                transition={{ delay: 0.9, duration: 1.4, ease: 'easeOut' }}
                onAnimationComplete={() => finishPick()}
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
        {/* step 1: who are you? */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full rounded-3xl border-2 border-gold/40 bg-[#0b2a1c]/95 p-4 shadow-2xl sm:p-5"
        >
          <h2 className="flex items-center justify-center gap-2 text-lg font-semibold text-snow sm:text-xl">
            <span className="grid size-7 place-items-center rounded-full bg-gold text-sm font-bold text-santa-dark">1</span>
            Who are you?
          </h2>

          <ul className="mt-4 flex flex-wrap justify-center gap-2.5 sm:gap-3">
            {state.participants.map((p, i) => {
              const isDone = hasRevealed(state, p.id)
              const isSelected = p.id === selectedId
              return (
                <motion.li key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }}>
                  <motion.button
                    type="button"
                    disabled={isDone || picking}
                    onClick={() => {
                      if (!isSelected) sfx('select')
                      setSelectedId(isSelected ? null : p.id)
                    }}
                    whileHover={isDone || picking ? undefined : { y: -3 }}
                    whileTap={isDone || picking ? undefined : { scale: 0.95 }}
                    aria-pressed={isSelected}
                    title={isDone ? 'Already picked' : undefined}
                    className={`flex min-w-32 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-lg font-semibold transition-colors ${
                      isSelected
                        ? 'border-white bg-gradient-to-b from-gold-light to-gold text-santa-dark shadow-[0_0_22px_rgba(244,197,66,0.75)]'
                        : isDone
                          ? 'cursor-not-allowed border-white/10 bg-white/5 text-snow/35'
                          : 'border-white/25 bg-white/10 text-snow hover:border-gold/70 hover:bg-white/15'
                    }`}
                  >
                    {isDone ? <Check className="size-5" /> : <UserRound className="size-5 opacity-70" />}
                    {p.name}
                  </motion.button>
                </motion.li>
              )
            })}
          </ul>

          <AnimatePresence mode="wait">
            {selected ? (
              <motion.p
                key={selected.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 text-center text-base text-gold-light sm:text-lg"
              >
                Hi <b>{selected.name}</b>! 🎄 Ready? Press the big red button.
              </motion.p>
            ) : (
              <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 text-center text-snow/60">
                Tap your own name. Names with a ✓ have already picked.
              </motion.p>
            )}
          </AnimatePresence>
        </motion.section>

        {/* step 2: pick */}
        <motion.div
          animate={selected && !picking ? { scale: [1, 1.04, 1] } : { scale: 1 }}
          transition={{ duration: 1.4, repeat: selected && !picking ? Infinity : 0 }}
          className="mt-5 w-full sm:w-auto lg:w-full"
        >
          <FestiveButton size="xl" className="w-full sm:min-w-[440px] lg:min-w-0" disabled={!selected} aria-busy={picking} onClick={pick}>
            <Gift className="size-7 sm:size-9" />
            {picking ? 'Drawing a slip…' : 'Pick my Secret Santa'}
          </FestiveButton>
        </motion.div>
      </div>
    </div>
  )
}
