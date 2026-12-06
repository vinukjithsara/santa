import { motion } from 'framer-motion'

interface GiftBoxProps {
  box: string
  boxDark: string
  ribbon: string
  className?: string
  delay?: number
  /** width / height ratio of the box body */
  tall?: boolean
}

/** An illustrated wrapped present with a ribbon and bow, gently bobbing. */
export function GiftBox({ box, boxDark, ribbon, className = '', delay = 0, tall }: GiftBoxProps) {
  const h = tall ? 92 : 70
  const top = 110 - h
  return (
    <motion.div
      aria-hidden
      className={`pointer-events-none ${className}`}
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: [0, -5, 0], opacity: 1 }}
      transition={{
        y: { duration: 3, repeat: Infinity, ease: 'easeInOut', delay: delay + 0.6 },
        opacity: { duration: 0.5, delay },
      }}
    >
      <svg viewBox="0 0 100 120" className="h-auto w-full overflow-visible drop-shadow-[0_8px_10px_rgba(0,0,0,0.35)]">
        {/* body */}
        <rect x="10" y={top + 10} width="80" height={h} rx="4" fill={box} />
        <rect x="10" y={top + 10} width="80" height={h} rx="4" fill="url(#gift-shade)" />
        {/* lid */}
        <rect x="4" y={top} width="92" height="20" rx="4" fill={boxDark} />
        <rect x="4" y={top} width="92" height="6" rx="3" fill="#fff" opacity="0.18" />
        {/* ribbons */}
        <rect x="43" y={top} width="14" height={h + 10} fill={ribbon} />
        <rect x="43" y={top} width="4" height={h + 10} fill="#fff" opacity="0.35" />
        <rect x="10" y={top + 20 + (h - 10) / 2 - 7} width="80" height="12" fill={ribbon} opacity="0.95" />
        {/* bow */}
        <path d={`M50 ${top} C34 ${top - 26} 16 ${top - 10} 30 ${top - 1} C38 ${top + 3} 46 ${top + 1} 50 ${top}Z`} fill={ribbon} />
        <path d={`M50 ${top} C66 ${top - 26} 84 ${top - 10} 70 ${top - 1} C62 ${top + 3} 54 ${top + 1} 50 ${top}Z`} fill={ribbon} />
        <path d={`M50 ${top} L40 ${top + 18} M50 ${top} L60 ${top + 18}`} stroke={ribbon} strokeWidth="6" strokeLinecap="round" />
        <circle cx="50" cy={top} r="6" fill={ribbon} />
        <circle cx="48" cy={top - 2} r="2" fill="#fff" opacity="0.5" />
        <defs>
          <linearGradient id="gift-shade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity="0.15" />
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.12" />
            <stop offset="1" stopColor="#000" stopOpacity="0.28" />
          </linearGradient>
        </defs>
      </svg>
    </motion.div>
  )
}
