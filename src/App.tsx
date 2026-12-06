import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Backdrop } from './components/Backdrop'
import { Header } from './components/Header'
import { MusicToggle } from './components/MusicToggle'
import { RevealScreen } from './components/RevealScreen'
import { SettingsPanel } from './components/SettingsPanel'
import { WelcomeScreen } from './components/WelcomeScreen'
import { markRevealed, participantById, recipientFor, resetDraw, type AppState } from './lib/drawState'
import { useSettings } from './lib/settingsContext'
import { loadState, saveState } from './lib/storage'

interface ActiveReveal {
  giverId: string
  unfolded: boolean
}

export default function App() {
  // The complete draw is created (or restored) here, before anyone can reveal anything.
  const [state, setState] = useState<AppState>(loadState)
  const [reveal, setReveal] = useState<ActiveReveal | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { animations, sfx } = useSettings()

  useEffect(() => saveState(state), [state])

  const giver = reveal ? participantById(state, reveal.giverId) : undefined
  // Only the person whose turn it is, and only after unfolding, gets a recipient name.
  const receiver = reveal?.unfolded ? recipientFor(state, reveal.giverId) : undefined

  return (
    <MotionConfig skipAnimations={!animations} reducedMotion={animations ? 'user' : 'always'}>
      <div className={`relative min-h-dvh overflow-x-hidden text-snow ${animations ? '' : 'motion-off'}`}>
        <Backdrop />

        {/* The welcome screen is hidden from focus and assistive tech while a private reveal is open */}
        <main className="relative z-10" inert={reveal !== null}>
          <Header />
          <WelcomeScreen state={state} onPicked={(giverId) => setReveal({ giverId, unfolded: false })} />
        </main>

        <AnimatePresence>
          {reveal && giver && (
            <RevealScreen
              key={reveal.giverId}
              giverName={giver.name}
              receiverName={receiver?.name ?? null}
              onUnfold={() => {
                sfx('reveal')
                setState((s) => markRevealed(s, reveal.giverId))
                setReveal({ ...reveal, unfolded: true })
              }}
              onHide={() => {
                sfx('hide')
                setReveal(null)
              }}
            />
          )}
        </AnimatePresence>

        {!reveal && (
          <motion.button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            title="Settings"
            whileHover={{ rotate: 45 }}
            whileTap={{ scale: 0.92 }}
            className="fixed bottom-3 left-3 z-[60] grid size-12 cursor-pointer place-items-center rounded-full border-2 border-gold/60 bg-pine-dark/90 text-gold-light shadow-[0_8px_20px_rgba(0,0,0,0.4)] sm:bottom-6 sm:left-6 sm:size-14"
          >
            <Settings className="size-6" />
          </motion.button>
        )}

        <SettingsPanel
          open={settingsOpen}
          participantCount={state.participants.length}
          onClose={() => setSettingsOpen(false)}
          onResetDraw={() => setState((s) => resetDraw(s))}
        />

        <MusicToggle />
      </div>
    </MotionConfig>
  )
}
