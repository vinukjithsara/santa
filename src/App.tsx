import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Settings } from 'lucide-react'
import { useState } from 'react'
import { Backdrop } from './components/Backdrop'
import { Header } from './components/Header'
import { MusicToggle } from './components/MusicToggle'
import { RevealScreen } from './components/RevealScreen'
import { SettingsPanel } from './components/SettingsPanel'
import { WelcomeScreen } from './components/WelcomeScreen'
import { projectRef } from './lib/api'
import { useSettings } from './lib/settingsContext'
import { useDrawStatus } from './lib/useDrawStatus'

/** The current participant's result. Held in memory only, and cleared on "Hide my result". */
interface ActiveReveal {
  giverName: string
  recipient: string
  unfolded: boolean
}

export default function App() {
  const { status, error, live, lastSync, refresh, markCompleted, drawWasReset } = useDrawStatus()
  const [reveal, setReveal] = useState<ActiveReveal | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { animations, sfx } = useSettings()

  return (
    <MotionConfig skipAnimations={!animations} reducedMotion={animations ? 'user' : 'always'}>
      <div className={`relative min-h-dvh overflow-x-hidden text-snow ${animations ? '' : 'motion-off'}`}>
        <Backdrop />

        {/* The welcome screen is hidden from focus and assistive tech while a private reveal is open */}
        <main className="relative z-10" inert={reveal !== null}>
          <Header />
          <WelcomeScreen
            status={status}
            connectionError={error}
            live={live}
            onRetry={() => void refresh()}
            onCompleted={markCompleted}
            onPicked={(giverName, recipient) => setReveal({ giverName, recipient, unfolded: false })}
          />
        </main>

        <AnimatePresence>
          {reveal && (
            <RevealScreen
              key={reveal.giverName}
              giverName={reveal.giverName}
              receiverName={reveal.unfolded ? reveal.recipient : null}
              onUnfold={() => {
                sfx('reveal')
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
          participantCount={status?.participants.length ?? 5}
          drawActive={status?.active ?? false}
          onClose={() => setSettingsOpen(false)}
          onDrawReset={drawWasReset}
        />

        <MusicToggle />

        {/* Small diagnostics: lets you check that every phone uses the same database and is syncing. */}
        {!reveal && (
          <p className="pointer-events-none fixed inset-x-0 bottom-1 z-[55] text-center text-[10px] text-pine-dark/70 sm:text-[11px]">
            {projectRef && <>DB {projectRef} · {live ? 'live' : 'polling'} · </>}
            {lastSync && `synced ${lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · `}
            build {__BUILD_ID__}
          </p>
        )}
      </div>
    </MotionConfig>
  )
}
