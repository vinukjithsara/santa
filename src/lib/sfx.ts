/**
 * Small synthesised sound effects (Web Audio API, no audio files).
 * Every sound is triggered by a tap, so browsers allow the audio to start.
 */

export type SfxName = 'select' | 'shake' | 'whoosh' | 'reveal' | 'hide'

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

function tone(c: AudioContext, midi: number, t: number, length: number, level: number, type: OscillatorType = 'sine') {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(level, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + length)
  gain.connect(c.destination)
  for (const [mult, lvl] of [
    [1, 1],
    [2, 0.22],
  ]) {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = type
    osc.frequency.value = freq(midi) * mult
    g.gain.value = lvl
    osc.connect(g).connect(gain)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }
}

function noiseBurst(c: AudioContext, t: number, length: number, level: number, filter: BiquadFilterType, from: number, to = from) {
  const src = c.createBufferSource()
  src.buffer = noise
  const f = c.createBiquadFilter()
  f.type = filter
  f.Q.value = 0.8
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + length)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(level, t + length * 0.25)
  g.gain.exponentialRampToValueAtTime(0.0008, t + length)
  src.connect(f).connect(g).connect(c.destination)
  src.start(t)
  src.stop(t + length + 0.05)
}

export function playSfx(name: SfxName) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.02
  switch (name) {
    case 'select':
      tone(c, 84, t, 0.25, 0.18)
      break
    case 'shake':
      // paper slips rustling in the bowl
      for (let i = 0; i < 7; i++) noiseBurst(c, t + i * 0.13, 0.12, 0.22, 'bandpass', 2500 + (i % 3) * 900)
      break
    case 'whoosh':
      noiseBurst(c, t, 0.7, 0.3, 'bandpass', 500, 4000)
      tone(c, 91, t + 0.55, 0.5, 0.1)
      break
    case 'reveal':
      // bright music-box arpeggio and a shake of sleigh bells
      ;[72, 76, 79, 84, 88].forEach((m, i) => tone(c, m, t + i * 0.09, 0.9, 0.2))
      for (let i = 0; i < 6; i++) noiseBurst(c, t + 0.45 + i * 0.07, 0.08, 0.12, 'highpass', 7000)
      break
    case 'hide':
      tone(c, 79, t, 0.35, 0.16)
      tone(c, 72, t + 0.12, 0.5, 0.16)
      break
  }
}
