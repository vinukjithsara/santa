import { AnimatePresence, motion } from 'framer-motion'
import { EyeOff, Gift, Hand, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSettings } from '../lib/settingsContext'
import { Snowfall } from './Backdrop'
import { FestiveButton } from './ui'

const CONFETTI_COLORS = ['#c8102e', '#f4c542', '#1f8a4c', '#ffffff', '#fde68a', '#e23a4e']

function makeConfetti(pieces: number) {
  return Array.from({ length: pieces }, (_, i) => {
    const angle = Math.random() * Math.PI * 2
    const power = 160 + Math.random() * 320
    return {
      id: i,
      x: Math.cos(angle) * power,
      y: Math.sin(angle) * power * 0.7 - 120,
      fall: 260 + Math.random() * 320,
      rotate: (Math.random() - 0.5) * 900,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      w: 6 + Math.random() * 8,
      h: 8 + Math.random() * 12,
      round: i % 4 === 0,
      delay: Math.random() * 0.15,
      duration: 2.2 + Math.random() * 1.4,
    }
  })
}

function Confetti({ pieces = 90 }: { pieces?: number }) {
  const [bits] = useState(() => makeConfetti(pieces))
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-30">
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className="absolute block"
          style={{
            width: b.w,
            height: b.round ? b.w : b.h,
            background: b.color,
            borderRadius: b.round ? '50%' : 2,
          }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
          animate={{ x: [0, b.x, b.x * 1.15], y: [0, b.y, b.y + b.fall], opacity: [1, 1, 0], rotate: b.rotate, scale: 1 }}
          transition={{ duration: b.duration, delay: b.delay, ease: 'easeOut', times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  )
}

interface RevealScreenProps {
  giverName: string
  /** Only provided after the slip is unfolded, so the name is not in the page before that. */
  receiverName: string | null
  onUnfold: () => void
  onHide: () => void
}

/**
 * Full-screen private reveal. The bowl screen is completely covered, the slip is
 * folded until the participant confirms nobody else is looking, and the result
 * disappears as soon as they press Hide my result.
 */
export function RevealScreen({ giverName, receiverName, onUnfold, onHide }: RevealScreenProps) {
  const open = receiverName !== null
  const { animations } = useSettings()
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => setSettled(true), animations ? 1100 : 0)
    return () => window.clearTimeout(t)
  }, [open, animations])

  return (
    <motion.div
      className="fixed inset-0 z-50 overflow-y-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      role="dialog"
      aria-modal="true"
      aria-label="Your private Secret Santa reveal"
    >
      <div
        className="fixed inset-0"
        style={{ background: 'radial-gradient(ellipse at 50% 40%, #8b0a1f 0%, #5a0614 45%, #2a020a 100%)' }}
      />
      <Snowfall count={35} />

      <div className="relative z-10 flex min-h-full flex-col items-center justify-center px-4 py-10">
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="mb-6 flex items-center gap-2 rounded-full border border-gold/50 bg-black/30 px-4 py-1.5 text-sm font-semibold uppercase tracking-widest text-gold-light"
        >
          <EyeOff className="size-4" /> Private reveal for {giverName}
        </motion.div>

        <AnimatePresence mode="wait">
          {!open ? (
            <motion.p
              key="gate-text"
              exit={{ opacity: 0, y: -10 }}
              className="mb-8 max-w-md text-center text-lg text-snow/90 sm:text-xl"
            >
              <span className="font-display text-4xl font-bold text-gold sm:text-5xl">Psst, {giverName}!</span>
              <br />
              Make sure nobody else can see the screen, then unfold your slip.
            </motion.p>
          ) : (
            <motion.p
              key="open-text"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 text-center font-display text-3xl font-bold text-gold sm:text-4xl"
            >
              Ho ho ho!
            </motion.p>
          )}
        </AnimatePresence>

        {/* the paper slip */}
        <motion.div
          className="relative w-[min(90vw,460px)]"
          style={{ perspective: 1400 }}
          initial={{ scale: 0.3, y: -200, rotate: -20, opacity: 0 }}
          animate={{ scale: 1, y: 0, rotate: open ? 0 : -2, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 90, damping: 13 }}
        >
          {open && animations && <Confetti />}
          <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
            {/* top half: space where the flap lands once unfolded (collapsed while folded) */}
            <div className={`${animations ? 'transition-[height] duration-[1100ms] ease-out' : ''} ${open ? 'h-36 sm:h-40' : 'h-0'}`} />

            <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
              {/* top flap: starts folded down over the bottom half */}
              <motion.div
                className="absolute inset-x-0 bottom-full z-10 h-36 origin-bottom sm:h-40"
                style={{ transformStyle: 'preserve-3d' }}
                initial={{ rotateX: -180, z: 2 }}
                animate={{ rotateX: open ? 0 : -180, z: 2 }}
                transition={{ duration: 1.1, ease: [0.3, 0.9, 0.3, 1] }}
              >
                {/* inside of the flap */}
                <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-t-2xl border-2 border-b-0 border-[#d9c49a] bg-[#fffaf0] px-6 text-center shadow-xl">
                  <Gift className="size-8 text-santa" />
                  <p className="mt-2 font-hand text-2xl text-pine-dark sm:text-3xl">{giverName}, you are the</p>
                  <p className="font-hand text-2xl text-pine-dark sm:text-3xl">Secret Santa for…</p>
                </div>
                {/* outside of the flap (visible while folded) */}
                <div
                  className="backface-hidden absolute inset-0 flex items-center justify-center rounded-b-2xl border-2 border-[#d9c49a] bg-gradient-to-b from-[#f6e8c8] to-[#efdcb0] shadow-2xl"
                  style={{ transform: 'rotateX(180deg)' }}
                >
                  <div className="absolute inset-x-6 top-1/2 h-px bg-[#d9c49a]" />
                  <motion.div
                    className="relative grid size-20 place-items-center rounded-full border-4 border-[#9b0d1f] bg-gradient-to-br from-santa-light to-santa-dark text-gold shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
                    animate={open ? {} : { rotate: [0, -6, 6, 0] }}
                    transition={{ duration: 2.4, repeat: Infinity }}
                  >
                    <Sparkles className="size-9" />
                  </motion.div>
                </div>
              </motion.div>

              {/* bottom half: the name */}
              <div className="relative flex h-36 flex-col items-center justify-center rounded-b-2xl border-2 border-t border-[#d9c49a] border-t-[#c9b48a] bg-[#fdf3dc] px-4 text-center shadow-2xl sm:h-40">
                {open && (
                  <motion.p
                    className="font-hand text-5xl leading-tight text-santa [overflow-wrap:anywhere] sm:text-6xl"
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: [0.4, 1.2, 1], opacity: 1 }}
                    transition={{ delay: 0.7, duration: 0.7 }}
                  >
                    {receiverName}
                  </motion.p>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* actions */}
        <div className="mt-10 flex min-h-40 flex-col items-center">
          {!open ? (
            <FestiveButton variant="gold" size="xl" onClick={onUnfold}>
              <Hand className="size-7" /> Unfold my slip
            </FestiveButton>
          ) : (
            <AnimatePresence>
              {settled && (
                <motion.div
                  className="flex flex-col items-center"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <motion.p
                    className="text-glow-gold text-center font-display text-4xl font-bold text-gold sm:text-6xl"
                    animate={{ rotate: [-2, 2, -2], scale: [1, 1.05, 1] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                  >
                    SHHH! 🤫 KEEP IT A SECRET!
                  </motion.p>
                  <p className="mt-2 text-center text-snow/80">Remember the name, then hide it before the next person's turn.</p>
                  <FestiveButton variant="green" size="xl" className="mt-6" onClick={onHide}>
                    <EyeOff className="size-7" /> Hide my result
                  </FestiveButton>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
    </motion.div>
  )
}
