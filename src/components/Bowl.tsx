import { AnimatePresence, motion } from 'framer-motion'

/**
 * Hand-placed folded slips, one per participant still to pick.
 * The first entries are the ones that stay in the bowl longest.
 */
const SLIP_LAYOUT = [
  { id: 0, x: 205, y: 98, rot: 8, scale: 1.9, color: '#ffe4e6' },
  { id: 1, x: 128, y: 112, rot: -18, scale: 1.8, color: '#fffaf0' },
  { id: 2, x: 276, y: 113, rot: 22, scale: 1.8, color: '#e6f5ea' },
  { id: 3, x: 166, y: 133, rot: -6, scale: 1.9, color: '#fff4c2' },
  { id: 4, x: 244, y: 135, rot: 14, scale: 1.85, color: '#fdf0d5' },
]
export const MAX_VISIBLE_SLIPS = SLIP_LAYOUT.length

function PaperSlip({ color }: { color: string }) {
  return (
    <>
      <path d="M-17 0 L-15 -10 L16 -9.5 L17 0Z" fill={color} stroke="#c9b48a" strokeWidth="0.8" />
      <path d="M-17 0 L17 0 L16 9.5 L-16 9Z" fill={color} stroke="#c9b48a" strokeWidth="0.8" />
      <path d="M-17 0 L17 0 L16 9.5 L-16 9Z" fill="#6b4a1a" opacity="0.1" />
      <path d="M-10 -5 L7 -5.3" stroke="#c8102e" strokeOpacity="0.28" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-17 0 L17 0" stroke="#b89f70" strokeWidth="0.9" />
    </>
  )
}

function Snowflake({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#fff" strokeWidth={r / 5} strokeLinecap="round" opacity="0.9">
      {[0, 60, 120].map((a) => (
        <line key={a} x1={-r} y1={0} x2={r} y2={0} transform={`rotate(${a})`} />
      ))}
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path
          key={a}
          d={`M${r * 0.55} 0 l${r * 0.3} ${-r * 0.25} M${r * 0.55} 0 l${r * 0.3} ${r * 0.25}`}
          transform={`rotate(${a})`}
          fill="none"
        />
      ))}
    </g>
  )
}

function Holly({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const leaf =
    'M0 0 C6 -6 10 -4 14 -10 C15 -5 20 -4 24 -6 C22 -1 25 3 30 4 C24 7 22 10 22 14 C17 10 12 12 8 12 C9 8 5 4 0 0Z'
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d={leaf} fill="#1f8a4c" stroke="#0d4d29" strokeWidth="1" transform="rotate(-35) translate(2 -2)" />
      <path d={leaf} fill="#17733f" stroke="#0d4d29" strokeWidth="1" transform="scale(-1 1) rotate(-30) translate(2 -2)" />
      <path d="M0 0 L22 -14" stroke="#0d4d29" strokeWidth="0.8" transform="rotate(-8)" opacity="0.5" />
      <circle cx="-3" cy="2" r="5" fill="#d91e36" stroke="#7f0a1c" strokeWidth="0.8" />
      <circle cx="5" cy="4" r="5" fill="#e0263f" stroke="#7f0a1c" strokeWidth="0.8" />
      <circle cx="1" cy="-4" r="5" fill="#c8102e" stroke="#7f0a1c" strokeWidth="0.8" />
      <circle cx="-4.5" cy="0.5" r="1.4" fill="#fff" opacity="0.7" />
      <circle cx="3.5" cy="2.5" r="1.4" fill="#fff" opacity="0.7" />
      <circle cx="-0.5" cy="-5.5" r="1.4" fill="#fff" opacity="0.7" />
    </g>
  )
}

interface BowlProps {
  /** How many slips are left in the bowl. */
  slips: number
  /** Shake the bowl (while a slip is being drawn). */
  shaking?: boolean
  className?: string
}

/**
 * An illustrated ceramic Christmas bowl full of folded paper slips.
 * Layering: shadow → foot → inner back wall → slips → front body → front rim.
 */
export function Bowl({ slips, shaking = false, className = '' }: BowlProps) {
  const placed = SLIP_LAYOUT.slice(0, Math.max(0, Math.min(slips, MAX_VISIBLE_SLIPS))).sort((p, q) => p.y - q.y)

  return (
    <motion.div
      className={`relative select-none ${className}`}
      animate={shaking ? { rotate: [0, -5, 5, -4, 4, -2, 2, 0], y: [0, -6, 0, -4, 0] } : { rotate: 0, y: 0 }}
      transition={{ duration: shaking ? 1.1 : 0.4, ease: 'easeInOut' }}
    >
      <svg viewBox="0 0 400 330" className="h-auto w-full overflow-visible" role="img" aria-label={`A Christmas bowl with ${slips} folded paper slips`}>
        <defs>
          <linearGradient id="bowl-body" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#6e0716" />
            <stop offset="0.28" stopColor="#d4142f" />
            <stop offset="0.5" stopColor="#e5283f" />
            <stop offset="0.78" stopColor="#a80d24" />
            <stop offset="1" stopColor="#5a0512" />
          </linearGradient>
          <linearGradient id="bowl-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.35" />
          </linearGradient>
          <radialGradient id="bowl-inner" cx="0.5" cy="0.2" r="0.9">
            <stop offset="0" stopColor="#5a0612" />
            <stop offset="1" stopColor="#2a0207" />
          </radialGradient>
          <linearGradient id="bowl-gold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9c6f08" />
            <stop offset="0.25" stopColor="#fde68a" />
            <stop offset="0.5" stopColor="#e9b730" />
            <stop offset="0.75" stopColor="#fff2b3" />
            <stop offset="1" stopColor="#9c6f08" />
          </linearGradient>
          <filter id="bowl-blur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <clipPath id="bowl-body-clip">
            <path d="M30 128 C30 236 108 296 200 296 C292 296 370 236 370 128 A170 38 0 0 1 30 128Z" />
          </clipPath>
        </defs>

        {/* warm glow + floor shadow */}
        <ellipse cx="200" cy="150" rx="200" ry="150" fill="#f4c542" opacity="0.08" filter="url(#bowl-blur)" />
        <ellipse cx="200" cy="314" rx="150" ry="13" fill="#000" opacity="0.45" filter="url(#bowl-blur)" />

        {/* foot */}
        <path d="M128 288 L272 288 L262 306 C230 314 170 314 138 306Z" fill="url(#bowl-gold)" />
        <ellipse cx="200" cy="306" rx="62" ry="7" fill="#9c6f08" />

        {/* inner back wall and back rim */}
        <ellipse cx="200" cy="128" rx="170" ry="38" fill="url(#bowl-inner)" />
        <ellipse cx="200" cy="128" rx="170" ry="38" fill="none" stroke="url(#bowl-gold)" strokeWidth="9" />

        {/* folded paper slips */}
        <AnimatePresence>
          {placed.map((s, i) => (
            <motion.g
              key={s.id}
              initial={{ y: -260, opacity: 0 }}
              animate={
                shaking
                  ? { y: [0, -14 - (s.id % 5) * 3, 3, -8, 0], opacity: 1 }
                  : { y: 0, opacity: 1 }
              }
              exit={{ y: -60, opacity: 0, transition: { duration: 0.4 } }}
              transition={
                shaking
                  ? { duration: 1.0, delay: (s.id % 7) * 0.02 }
                  : { type: 'spring', stiffness: 120, damping: 14, delay: Math.min(i * 0.025, 0.8) }
              }
            >
              <g transform={`translate(${s.x} ${s.y}) rotate(${s.rot}) scale(${s.scale})`}>
                <PaperSlip color={s.color} />
              </g>
            </motion.g>
          ))}
        </AnimatePresence>

        {/* front body */}
        <path
          d="M30 128 C30 236 108 296 200 296 C292 296 370 236 370 128 A170 38 0 0 1 30 128Z"
          fill="url(#bowl-body)"
        />
        <g clipPath="url(#bowl-body-clip)">
          <path d="M0 200 L400 200 L400 330 L0 330Z" fill="url(#bowl-shade)" />
          {/* gold bands */}
          <path d="M34 168 Q200 236 366 168" fill="none" stroke="url(#bowl-gold)" strokeWidth="7" />
          <path d="M44 186 Q200 252 356 186" fill="none" stroke="url(#bowl-gold)" strokeWidth="2.5" />
          {/* snowflake pattern */}
          <Snowflake x={118} y={226} r={11} />
          <Snowflake x={200} y={246} r={14} />
          <Snowflake x={282} y={226} r={11} />
          <Snowflake x={70} y={196} r={6} />
          <Snowflake x={330} y={196} r={6} />
          {[150, 250, 96, 304, 172, 228].map((x, i) => (
            <circle key={x} cx={x} cy={i < 2 ? 262 : i < 4 ? 250 : 220} r="2.4" fill="#fff" opacity="0.85" />
          ))}
          {/* glossy highlights */}
          <path d="M62 160 C66 210 92 252 136 276" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="11" strokeLinecap="round" />
          <path d="M84 168 C88 196 98 216 112 232" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
        </g>

        {/* front rim */}
        <path d="M30 128 A170 38 0 0 0 370 128" fill="none" stroke="url(#bowl-gold)" strokeWidth="10" strokeLinecap="round" />
        <path d="M44 138 A158 32 0 0 0 356 138" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" />

        <Holly x={86} y={158} scale={1.2} />
        <Holly x={318} y={160} scale={0.9} />
      </svg>
    </motion.div>
  )
}
