// All times are relative seconds. A demonstration is a path, not a gesture class.
export type Point = { x: number; y: number; t: number }
export type Motion = { kind: 'draw'; points: Point[]; duration: number } | { kind: 'open' | 'fold' | 'turn' }
export type Cue = {
  kind: 'tap' | 'sound'
  beats: number[]
  frames: number[][]
  duration: number
  strength: number
}
export type Word = { id: number; samples: Cue[]; action: Motion; hits: number }
export type Pair = { a: number; b: number; action?: Motion }
export type Relation = { trust: number; familiarity: number; contacts: number; skill: number }
export type Archive = { version: 1; words: Word[]; pairs: Pair[]; relation: Relation }
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
export const label = (id: number) => String(id).padStart(2, '0')
export const titles = { draw: '轨迹', open: '展开', fold: '收拢', turn: '翻转' }
export function taps(times: number[]): Cue {
  const beats = times.map((t) => t - times[0])
  return { kind: 'tap', beats, frames: [], duration: beats.at(-1) || 0, strength: 0.65 }
}

// Preserve pauses, corners and relative speed. Spatial and temporal distance both
// contribute to the sampling grid so a short, fast turn cannot disappear.
export function resample(raw: Point[]): Motion | null {
  const p = raw.filter((v) => Number.isFinite(v.x + v.y + v.t))
  if (p.length < 3) return null
  const origin = p[0].t,
    duration = p.at(-1)!.t - origin
  let xmin = Infinity,
    xmax = -Infinity,
    ymin = Infinity,
    ymax = -Infinity,
    distance = 0
  const arc = [0]
  for (let i = 0; i < p.length; i++) {
    const { x, y, t } = p[i]
    xmin = Math.min(xmin, x)
    xmax = Math.max(xmax, x)
    ymin = Math.min(ymin, y)
    ymax = Math.max(ymax, y)
    if (i > 0) {
      const prev = p[i - 1]
      if (t < prev.t) return null
      distance += Math.hypot(x - prev.x, y - prev.y)
      arc.push(distance)
    }
  }
  const span = Math.max(xmax - xmin, ymax - ymin)
  if (span < 16 || distance < 22 || duration < 0.045) return null
  const weights = arc.map((v, i) => (0.64 * v) / distance + (0.36 * (p[i].t - origin)) / duration)
  const points: Point[] = []
  let j = 1
  for (let i = 0; i < 64; i++) {
    const u = i / 63
    while (j < p.length - 1 && weights[j] < u) j++
    const a = p[j - 1],
      b = p[j],
      k = clamp01((u - weights[j - 1]) / Math.max(1e-9, weights[j] - weights[j - 1]))
    const x = (2 * (a.x + k * (b.x - a.x)) - xmin - xmax) / span
    const y = (2 * (a.y + k * (b.y - a.y)) - ymin - ymax) / span
    const t = ((a.t - origin + k * (b.t - a.t)) / duration) * 0.88 + 0.12 * u
    points.push({ x, y, t: i === 63 ? 1 : t })
  }
  return { kind: 'draw', points, duration: Math.min(12, duration) }
}
export function pathAt(points: Point[], u: number) {
  const t = clamp01(u)
  let i = 1
  while (i < points.length - 1 && points[i].t < t) i++
  const a = points[Math.max(i - 2, 0)],
    b = points[i - 1],
    c = points[i],
    d = points[Math.min(i + 1, points.length - 1)]
  const f = clamp01((t - b.t) / Math.max(c.t - b.t, 0.00001))
  const spline = (w: number, x: number, y: number, z: number) =>
    x + 0.5 * f * (y - w + f * (2 * w - 5 * x + 4 * y - z + f * (3 * (x - y) + z - w)))
  return { x: spline(a.x, b.x, c.x, d.x), y: spline(a.y, b.y, c.y, d.y) }
}

export function rhythmDistance(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return 1
  if (a.length === 1) return 0
  let distance = 0,
    worst = 0
  for (let i = 1; i < a.length; i++) {
    const x = a[i] - a[i - 1],
      y = b[i] - b[i - 1]
    const delta = Math.abs(x - y) / Math.max(0.19, x, y)
    distance += delta
    worst = Math.max(worst, delta)
  }
  return (0.62 * distance) / (a.length - 1) + 0.38 * worst
}
// Banded dynamic time warping over normalized amplitude, pitch and spectral shape.
// Two rows only: at most 96 frames and 6 confirmed exemplars per word.
export function soundDistance(a: number[][], b: number[][]) {
  const n = a.length,
    m = b.length
  if (!n || !m) return 1
  const band = Math.max(4, Math.abs(n - m) + Math.round(0.16 * Math.max(n, m)))
  let prev = new Float64Array(m + 1).fill(Infinity),
    next = prev.slice()
  prev[0] = 0
  for (let i = 1; i <= n; i++) {
    next.fill(Infinity)
    for (let j = Math.max(1, i - band); j <= Math.min(m, i + band); j++) {
      const x = a[i - 1],
        y = b[j - 1]
      let spectrum = 0
      for (let k = 2; k < x.length; k++) spectrum += Math.abs(x[k] - y[k])
      const pitch = x[1] && y[1] ? Math.min(1, Math.abs(x[1] - y[1]) * 3.4) : x[1] === y[1] ? 0 : 0.55
      const cost = 0.22 * Math.abs(x[0] - y[0]) + 0.36 * pitch + 0.42 * Math.min(1, spectrum * 0.78)
      next[j] = cost + Math.min(prev[j - 1], prev[j] + 0.028, next[j - 1] + 0.028)
    }
    ;[prev, next] = [next, prev]
  }
  return prev[m] / Math.max(n, m)
}
export function distance(a: Cue, b: Cue) {
  if (a.kind !== b.kind) return 1
  const rhythm = rhythmDistance(a.beats, b.beats)
  if (a.kind === 'tap') return rhythm
  const timing = Math.abs(a.duration - b.duration) / Math.max(0.18, a.duration, b.duration)
  const pulses = a.beats.length > 1 || b.beats.length > 1
  const sound = soundDistance(a.frames, b.frames)
  return pulses ? 0.54 * sound + 0.33 * rhythm + 0.13 * timing : 0.76 * sound + 0.24 * timing
}
export function recognize(cue: Cue, words: Word[]) {
  const scores = words
    .map((word) => {
      const candidates = word.samples.map((s) => distance(cue, s)).sort((a, b) => a - b)
      const score = 0.8 * candidates[0] + 0.2 * (candidates[1] ?? candidates[0])
      return { word, score }
    })
    .sort((a, b) => a.score - b.score)
  const best = scores[0],
    limit = cue.kind === 'tap' ? 0.285 : 0.215
  const ambiguous = !!best && best.score <= limit && !!scores[1] && scores[1].score - best.score < 0.066
  const word = best && best.score <= limit && !ambiguous ? best.word : null
  return { word, ambiguous, confidence: word ? clamp01(1 - best.score) : 0 }
}
export function teach(archive: Archive, cue: Cue, action: Motion, correct?: number) {
  const existing = archive.words.find((w) => w.id === correct)
  if (existing) {
    existing.action = action
    existing.samples = [...existing.samples.slice(-5), cue]
    existing.hits = Math.min(1e7, existing.hits + 1)
    return existing
  }
  if (archive.words.length >= 32 || recognize(cue, archive.words).ambiguous) return null
  let id = 1
  while (archive.words.some((w) => w.id === id)) id++
  const word = { id, samples: [cue], action, hits: 1 }
  archive.words.push(word)
  return word
}
export function sequence(archive: Archive, a: number, b: number): Motion[] {
  const pair = archive.pairs.find((p) => p.a === a && p.b === b)
  if (!pair) return []
  if (pair.action) return [pair.action]
  return [a, b].map((id) => archive.words.find((w) => w.id === id)!.action)
}
