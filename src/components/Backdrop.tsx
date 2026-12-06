import { motion } from 'framer-motion'
import { useState, type CSSProperties } from 'react'

function makeFlakes(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const size = 6 + Math.random() * 16
    const duration = 9 + Math.random() * 14
    return {
      id: i,
      char: i % 3 === 0 ? '❄' : '•',
      style: {
        left: `${Math.random() * 100}%`,
        fontSize: `${i % 3 === 0 ? size : size * 0.7}px`,
        opacity: 0.35 + Math.random() * 0.6,
        animationDuration: `${duration}s`,
        animationDelay: `${-Math.random() * duration}s`,
        '--drift': `${(Math.random() - 0.5) * 120}px`,
      } as CSSProperties,
    }
  })
}

/** Gently falling snow, rendered with CSS animations for performance. */
export function Snowfall({ count = 60 }: { count?: number }) {
  const [flakes] = useState(() => makeFlakes(count))
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {flakes.map((f) => (
        <span key={f.id} className="snowflake" style={f.style}>
          {f.char}
        </span>
      ))}
    </div>
  )
}

const BULB_COLORS = ['#ff3b4f', '#f4c542', '#38d26b', '#4fb3ff', '#ff3b4f', '#f4c542', '#38d26b']

/** A string of twinkling fairy lights across the top of the screen. */
export function LightsGarland({ bulbs = 14 }: { bulbs?: number }) {
  const segments = bulbs
  const wire = Array.from({ length: segments }, (_, i) => {
    const x0 = (i / segments) * 1000
    const x1 = ((i + 1) / segments) * 1000
    return `${i === 0 ? `M${x0} 6` : ''} Q${(x0 + x1) / 2} 62 ${x1} 6`
  }).join(' ')

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-0 h-16">
      <svg className="absolute inset-0 h-14 w-full" viewBox="0 0 1000 60" preserveAspectRatio="none">
        <path d={wire} fill="none" stroke="#0d3b22" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: segments }, (_, i) => {
        const color = BULB_COLORS[i % BULB_COLORS.length]
        return (
          <div
            key={i}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${((i + 0.5) / segments) * 100}%`, top: 30 }}
          >
            <div className="h-1.5 w-2 rounded-sm bg-gold-dark" />
            <div
              className="bulb h-4 w-3 rounded-b-full rounded-t-[40%] sm:h-5 sm:w-3.5"
              style={
                {
                  background: color,
                  '--glow': color,
                  animationDelay: `${(i % 3) * 0.5}s`,
                } as CSSProperties
              }
            />
          </div>
        )
      })}
    </div>
  )
}

function Bauble({ color, x, length, delay, size }: { color: string; x: string; length: number; delay: number; size: number }) {
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute top-0 z-0 hidden origin-top flex-col items-center md:flex"
      style={{ left: x }}
      animate={{ rotate: [-5, 5, -5] }}
      transition={{ duration: 4 + delay, repeat: Infinity, ease: 'easeInOut', delay }}
    >
      <div className="w-px bg-gold/70" style={{ height: length }} />
      <div className="h-2 w-3 rounded-sm bg-gold" />
      <div
        className="rounded-full shadow-lg"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 32% 30%, #ffffffcc 0 8%, ${color} 30%, #00000066 100%)`,
          boxShadow: `0 6px 20px ${color}66`,
        }}
      />
    </motion.div>
  )
}

function SnowyGround() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-20 w-full sm:h-28"
      viewBox="0 0 1200 120"
      preserveAspectRatio="none"
    >
      {/* distant pine trees */}
      {[60, 150, 230, 980, 1060, 1140].map((x, i) => (
        <g key={x} transform={`translate(${x} ${48 - (i % 2) * 10})`} fill="#0e3d25">
          <path d="M0 -50 L22 0 L-22 0Z" />
          <path d="M0 -30 L28 24 L-28 24Z" />
          <rect x="-4" y="22" width="8" height="12" fill="#3b2412" />
        </g>
      ))}
      <path
        d="M0 80 C150 50 300 95 450 75 C600 55 750 100 900 72 C1020 52 1110 80 1200 66 L1200 120 L0 120Z"
        fill="#e8f1f5"
      />
      <path
        d="M0 98 C200 78 380 112 600 92 C820 74 1000 110 1200 90 L1200 120 L0 120Z"
        fill="#ffffff"
      />
    </svg>
  )
}

function makeStars() {
  return Array.from({ length: 26 }, (_, i) => ({
    id: i,
    left: `${Math.random() * 100}%`,
    top: `${8 + Math.random() * 55}%`,
    size: 2 + Math.random() * 3,
    delay: `${Math.random() * 3}s`,
  }))
}

function Stars() {
  const [stars] = useState(makeStars)
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
      {stars.map((s) => (
        <span
          key={s.id}
          className="twinkle absolute rounded-full bg-gold-light"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
        />
      ))}
    </div>
  )
}

/** All the static festive scenery behind the app. */
export function Backdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, #1d6b40 0%, #114428 38%, #0b2a1c 75%, #06180f 100%)',
        }}
      />
      <Stars />
      <Snowfall />
      <SnowyGround />
      <LightsGarland />
      <Bauble color="#c8102e" x="4%" length={70} delay={0} size={38} />
      <Bauble color="#f4c542" x="9%" length={120} delay={0.6} size={28} />
      <Bauble color="#f4c542" x="89%" length={95} delay={0.3} size={34} />
      <Bauble color="#c8102e" x="94.5%" length={55} delay={0.9} size={26} />
    </>
  )
}
