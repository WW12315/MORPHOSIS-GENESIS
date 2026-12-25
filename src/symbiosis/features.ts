import type { Cue } from './learning'
export type Acoustic = { level: number; pitch: number; bands: number[]; time: number }
// YIN difference with cumulative mean normalization, evaluated on 12 kHz audio.
export function fundamental(signal: Float32Array, rate: number) {
  const dec = Math.max(1, Math.floor(rate / 12000)),
    hz = rate / dec
  const last = Math.min(Math.floor(hz / 70), Math.floor(signal.length / dec / 2))
  const first = Math.ceil(hz / 1050),
    cmnd = new Float32Array(last + 1)
  let sum = 0
  for (let lag = 1; lag <= last; lag++) {
    let diff = 0
    for (let i = 0; i < last; i++) {
      const d = signal[i * dec] - signal[(i + lag) * dec]
      diff += d * d
    }
    sum += diff
    cmnd[lag] = sum === 0 ? 1 : (diff * lag) / sum
    if (lag > first && cmnd[lag - 1] < 0.17 && cmnd[lag - 1] <= cmnd[lag]) {
      const a = cmnd[lag - 2],
        b = cmnd[lag - 1],
        c = cmnd[lag]
      const delta = (a - c) / (2 * (a - 2 * b + c) || 1)
      return hz / (lag - 1 + delta)
    }
  }
  return 0
}
// Match the original AnalyserNode window, scaling and smoothing so that old
// teaching samples and the live, off-main-thread signal use the same features.
export class Spectrum {
  private real = new Float64Array(2048)
  private imag = new Float64Array(2048)
  private window = new Float64Array(2048)
  private reversed = new Uint16Array(2048)
  private cos = new Float64Array(1024)
  private sin = new Float64Array(1024)
  private smoothed = new Float64Array(1024)
  private db = new Float32Array(1024)
  constructor() {
    for (let i = 0; i < 2048; i++) {
      const angle = (2 * Math.PI * i) / 2048
      this.window[i] = 0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(angle * 2)
      this.reversed[i] = (this.reversed[i >> 1] >> 1) | ((i & 1) << 10)
      if (i < 1024) {
        this.cos[i] = Math.cos(angle)
        this.sin[i] = -Math.sin(angle)
      }
    }
  }
  read(samples: Float32Array) {
    const { real, imag, cos, sin } = this
    imag.fill(0)
    for (let i = 0; i < 2048; i++) real[this.reversed[i]] = this.window[i] * samples[i]
    for (let half = 1; half < 2048; half *= 2) {
      const step = 1024 / half
      for (let base = 0; base < 2048; base += 2 * half) {
        for (let j = 0; j < half; j++) {
          const a = base + j,
            b = a + half,
            k = j * step
          const u = real[b] * cos[k] - imag[b] * sin[k]
          const v = real[b] * sin[k] + imag[b] * cos[k]
          real[b] = real[a] - u
          imag[b] = imag[a] - v
          real[a] += u
          imag[a] += v
        }
      }
    }
    for (let i = 0; i < this.db.length; i++) {
      const magnitude = Math.sqrt(real[i] ** 2 + imag[i] ** 2) / 2048
      this.smoothed[i] = this.smoothed[i] * 0.26 + magnitude * 0.74
      this.db[i] = 20 * Math.log10(this.smoothed[i])
    }
    return this.db
  }
}
const edges = [55, 125, 220, 350, 560, 920, 1700, 3500, 8500]
export function analyze(
  samples: Float32Array,
  spectrum: Float32Array,
  rate: number,
  time: number,
): Acoustic {
  let power = 0
  for (const s of samples) power += s * s
  const level = Math.sqrt(power / samples.length)
  const pitch = level > 0.004 ? fundamental(samples, rate) : 0
  const bands = edges.slice(0, -1).map((edge, i) => {
    const start = Math.round((edge * samples.length) / rate),
      end = Math.min(spectrum.length, Math.round((edges[i + 1] * samples.length) / rate))
    let peak = -110
    for (let j = start; j < end; j++) peak = Math.max(peak, spectrum[j])
    return Math.min(1, Math.max(0, (peak + 73) / 59))
  })
  return { level, pitch, bands, time }
}
const trim = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000
export class Phrase {
  private floor = 0.003
  private start = 0
  private last = 0
  private peak = 0
  private beatPeak = 0
  private previous = 0
  private frames: number[][] = []
  private beats: number[] = []
  private active = 0
  sample(f: Acoustic): Cue | undefined {
    const { level, pitch, bands, time } = f
    const gate = Math.max(0.008, this.floor * 2.65)
    const loud = level > gate
    if (!loud && !this.frames.length) this.floor += 0.04 * (level - this.floor)
    // An analyser callback can be late during the first render. A gap in sampling
    // is not a rest: only count a new attack after a measured dip or silence.
    const released = this.previous <= gate || this.previous < this.beatPeak * 0.65
    const onset = released && level > Math.max(0.018, this.previous * 2.08)
    this.previous = level
    if (!loud && !this.frames.length) return
    if (!this.frames.length) {
      this.start = time
      this.beats.push(0)
    }
    if (loud) {
      if (onset && time - this.start - this.beats.at(-1)! > 0.135 && this.beats.length < 12) {
        this.beats.push(time - this.start)
        this.beatPeak = 0
      }
      this.beatPeak = Math.max(this.beatPeak, level)
      this.peak = Math.max(this.peak, level)
      this.last = time
    }
    const mass = bands.reduce((sum, x) => sum + x * x, 0) || 1
    this.frames.push([
      level,
      pitch ? trim(Math.log2(pitch / 60) / 4.3) : 0,
      ...bands.map((x) => trim((x * x) / mass)),
    ])
    if (loud) this.active = this.frames.length
    if (time - this.last < 0.67 && time - this.start < 3.25 && this.frames.length < 96) return
    const frames = this.frames.slice(0, this.active),
      beats = this.beats,
      duration = this.last - this.start,
      peak = this.peak
    this.frames = []
    this.beats = []
    this.peak = this.beatPeak = this.active = 0
    if (!frames.length || peak < 0.013) return
    if (frames.length === 1) frames.push([...frames[0]])
    for (const frame of frames) frame[0] = trim(frame[0] / peak)
    return { kind: 'sound', beats, frames, duration, strength: trim(Math.sqrt(peak * 4.5)) }
  }
}
