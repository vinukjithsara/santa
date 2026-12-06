/**
 * Festive background music, synthesised with the Web Audio API (no audio files).
 * Plays the chorus of "Jingle Bells" (J. L. Pierpont, 1857, public domain) as a
 * music box with a soft bass line and sleigh bells, looping until stopped.
 */

const BEAT = 0.3 // seconds per quarter note
const VOLUME = 0.16

// [midi note, beats]. Melody one octave up for a music-box sparkle.
const E = 76, F = 77, G = 79, C = 72, D = 74, HI_C = 84
const MELODY: [number, number][] = [
  [E, 1], [E, 1], [E, 2],
  [E, 1], [E, 1], [E, 2],
  [E, 1], [G, 1], [C, 1.5], [D, 0.5],
  [E, 4],
  [F, 1], [F, 1], [F, 1.5], [F, 0.5],
  [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
  [E, 1], [D, 1], [D, 1], [E, 1],
  [D, 2], [G, 2],
  [E, 1], [E, 1], [E, 2],
  [E, 1], [E, 1], [E, 2],
  [E, 1], [G, 1], [C, 1.5], [D, 0.5],
  [E, 4],
  [F, 1], [F, 1], [F, 1.5], [F, 0.5],
  [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
  [G, 1], [G, 1], [F, 1], [D, 1],
  [C, 2], [HI_C, 2],
]
// Root note of the chord for each 4-beat bar (C, F, D, G in octave 3).
const BAR_ROOTS = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48]
const PAUSE_BEATS = 4

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

export class JingleMusic {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private timer: number | null = null
  private nextTime = 0
  private noteIndex = 0
  private beatPos = 0 // beat position of the next melody note within the loop
  private nextBeat = 0 // next whole beat to schedule bass/bells for

  get playing() {
    return this.timer !== null
  }

  async start() {
    if (this.playing) return
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    if (!this.ctx) {
      this.ctx = new Ctor()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0
      this.master.connect(this.ctx.destination)
      this.noise = this.makeNoise(this.ctx)
    }
    await this.ctx.resume()
    const now = this.ctx.currentTime
    this.master!.gain.cancelScheduledValues(now)
    this.master!.gain.setTargetAtTime(VOLUME, now, 0.3)
    this.nextTime = now + 0.15
    this.noteIndex = 0
    this.beatPos = 0
    this.nextBeat = 0
    this.timer = window.setInterval(() => this.schedule(), 60)
    this.schedule()
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(now)
      this.master.gain.setTargetAtTime(0, now, 0.15)
    }
  }

  private schedule() {
    const ctx = this.ctx
    if (!ctx) return
    while (this.nextTime < ctx.currentTime + 0.4) {
      const loopStart = this.nextTime - this.beatPos * BEAT
      if (this.noteIndex < MELODY.length) {
        const [note, beats] = MELODY[this.noteIndex]
        this.musicBox(note, this.nextTime, beats * BEAT)
        // bass + bells on every whole beat covered by this note
        while (this.nextBeat < this.beatPos + beats) {
          const t = loopStart + this.nextBeat * BEAT
          const bar = Math.floor(this.nextBeat / 4)
          const inBar = this.nextBeat % 4
          if (inBar === 0) this.bass(BAR_ROOTS[bar], t)
          if (inBar === 2) this.bass(BAR_ROOTS[bar] + 7, t)
          if (inBar === 1 || inBar === 3) this.bells(t)
          this.nextBeat++
        }
        this.beatPos += beats
        this.nextTime += beats * BEAT
        this.noteIndex++
      } else {
        // short breather, then loop
        this.nextTime += PAUSE_BEATS * BEAT
        this.noteIndex = 0
        this.beatPos = 0
        this.nextBeat = 0
      }
    }
  }

  private musicBox(midi: number, t: number, dur: number) {
    const ctx = this.ctx!
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.5, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.6, dur * 1.6))
    gain.connect(this.master!)
    for (const [mult, level, type] of [
      [1, 1, 'sine'],
      [2, 0.25, 'triangle'],
      [3.01, 0.08, 'sine'],
    ] as const) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = type
      osc.frequency.value = freq(midi) * mult
      g.gain.value = level
      osc.connect(g).connect(gain)
      osc.start(t)
      osc.stop(t + Math.max(0.7, dur * 1.7))
    }
  }

  private bass(midi: number, t: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = freq(midi)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.32, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, t + BEAT * 1.8)
    osc.connect(gain).connect(this.master!)
    osc.start(t)
    osc.stop(t + BEAT * 2)
  }

  private bells(t: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 7000
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.12, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    src.connect(filter).connect(gain).connect(this.master!)
    src.start(t)
    src.stop(t + 0.15)
  }

  private makeNoise(ctx: AudioContext) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }
}
