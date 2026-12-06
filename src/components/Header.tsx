import { motion } from 'framer-motion'
import { Star } from 'lucide-react'

export function Header() {
  return (
    <header className="relative z-10 flex flex-col items-center px-4 pt-12 text-center sm:pt-14">
      <motion.div
        aria-hidden
        className="p-1"
        animate={{ rotate: [0, 8, -8, 0], scale: [1, 1.08, 1] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Star className="size-8 fill-gold text-gold-light drop-shadow-[0_0_12px_rgba(244,197,66,0.9)] sm:size-9" />
      </motion.div>
      <motion.h1
        className="text-glow-gold font-display text-4xl font-bold leading-none text-gold sm:text-6xl"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 120, damping: 14 }}
      >
        Welcome to Secret Santa!
      </motion.h1>
      <motion.p
        className="mt-1.5 max-w-xl text-base font-medium text-snow/85"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { delay: 0.2 } }}
      >
        Tap your own name, then pick a slip from the bowl.
      </motion.p>
    </header>
  )
}
