import { AnimatePresence, motion } from 'framer-motion'
import { Music, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { JingleMusic } from '../lib/music'

/** Round button that starts/stops the festive background music. Off by default. */
export function MusicToggle() {
  const music = useRef<JingleMusic | null>(null)
  const [on, setOn] = useState(false)

  useEffect(() => () => music.current?.stop(), [])

  const toggle = async () => {
    music.current ??= new JingleMusic()
    if (on) {
      music.current.stop()
      setOn(false)
    } else {
      setOn(true)
      await music.current.start()
    }
  }

  return (
    <motion.button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Mute music' : 'Play Christmas music'}
      title={on ? 'Mute music' : 'Play Christmas music'}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      className="fixed bottom-3 right-3 z-[80] grid size-12 sm:size-14 cursor-pointer place-items-center rounded-full border-[3px] border-gold bg-gradient-to-b from-santa-light to-santa text-white shadow-[0_4px_0_#5c0614,0_10px_24px_rgba(0,0,0,0.4)] sm:bottom-6 sm:right-6"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={on ? 'on' : 'off'}
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          exit={{ scale: 0, rotate: 90 }}
          transition={{ duration: 0.18 }}
        >
          {on ? <Music className="size-6" /> : <VolumeX className="size-6" />}
        </motion.span>
      </AnimatePresence>
      {on && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-gold"
          animate={{ scale: [1, 1.5], opacity: [0.8, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      )}
    </motion.button>
  )
}
