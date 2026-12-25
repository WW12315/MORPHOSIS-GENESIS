import { dist, limit, type XY } from '../runtime/types'

export type Trace = { id: number; path: XY[]; confidence: number; hits: number; last: number }
export type Ripple = XY & { age: number; force: number; source: 'touch' | 'motion' | 'response' | 'memory' }
export type FieldFrame = {
  ripples: Ripple[]
  prediction: XY[]
  confidence: number
  attention?: XY
  hand?: XY
  deposit: number
  trial: number
}
const span = (p: XY[]) => p.slice(1).reduce((n, b, i) => n + dist(b, p[i]), 0)
// Equidistant samples preserve corners and direction regardless of input rate.
export function samplePath(p: XY[], n = 32, source: 'pointer' | 'demonstration' = 'pointer') {
  const len = span(p),
    a: XY[] = []
  // Explicit strokes have already passed the pixel, distance and time gates.
  if (!Number.isFinite(len) || len < (source === 'demonstration' ? 1e-6 : 0.28)) return a
  let i = 1,
    walked = 0
  for (let k = 0; k < n; k++) {
    const s = (len * k) / (n - 1)
    while (i < p.length - 1 && walked + dist(p[i - 1], p[i]) < s) {
      walked += dist(p[i - 1], p[i])
      i++
    }
    const u = limit((s - walked) / Math.max(0.00001, dist(p[i - 1], p[i])))
    a.push({ x: p[i - 1].x + (p[i].x - p[i - 1].x) * u, y: p[i - 1].y + (p[i].y - p[i - 1].y) * u })
  }
  return a
}
function error(a: XY[], b: XY[], n: number) {
  let sum = 0
  for (let i = 1; i < n; i++)
    sum += dist({ x: a[i].x - a[0].x, y: a[i].y - a[0].y }, { x: b[i].x - b[0].x, y: b[i].y - b[0].y })
  return sum / (n - 1)
}
export class Imprint {
  readonly frame: FieldFrame = { ripples: [], prediction: [], confidence: 0, deposit: 0, trial: 0 }
  private last?: Trace
  private ttl = 0
  private next = 0
  pulse(p: XY, force: number, source: Ripple['source'] = 'touch') {
    if (!Number.isFinite(p.x + p.y + force)) return
    const a = this.frame.ripples
    a.push({ x: p.x, y: p.y, age: 0, force: limit(force), source })
    if (a.length > 24) a.shift()
  }
  tick(dt: number) {
    const f = this.frame
    for (const r of f.ripples) r.age += dt
    while (f.ripples[0]?.age > 2.1) f.ripples.shift()
    this.next -= dt
    if ((this.ttl -= dt) <= 0 && this.last) this.clear()
  }
  clear() {
    this.last = undefined
    this.frame.prediction = []
    this.frame.confidence = 0
    this.frame.attention = undefined
  }
  predict(raw: XY[], traces: Trace[], now: number, force = false) {
    if (!force && this.next > 0) return
    this.next = 0.06
    const p = samplePath(raw, 16),
      length = span(p)
    if (length < 0.32) return
    let candidate: Trace | undefined,
      at = 0,
      best = 0.13
    for (const t of traces) {
      if (t.hits < 2 || t.confidence < 0.57 || !this.reliable(t, now)) continue
      const ratio = length / span(t.path)
      if (ratio < 0.31 || ratio > 1.1) continue
      const end = Math.min(32, Math.round(31 * ratio) + 1)
      const prefix = samplePath(t.path.slice(0, end), 16)
      if (prefix.length !== 16) continue
      const e = error(prefix, p, 16) / Math.max(0.7, length) + 0.018 * dist(t.path[0], p[0])
      if (e < best) {
        candidate = t
        best = e
        at = end - 1
      }
    }
    if (candidate) {
      this.last = candidate
      this.ttl = 1.35
      const a = candidate.path[0]
      this.frame.prediction = candidate.path
        .slice(at)
        .map((q) => ({ x: q.x + p[0].x - a.x, y: q.y + p[0].y - a.y }))
      this.frame.confidence = candidate.confidence * (1 - best * 3)
      this.frame.attention = this.frame.prediction.at(-1)
    } else if (this.last) {
      this.frame.prediction = []
      this.frame.confidence = 0
      this.frame.attention = undefined
    }
  }
  recall(traces: Trace[], now: number) {
    let best: Trace | undefined
    for (const t of traces) {
      if (t.hits < 2 || t.confidence <= 0.45 || (best && t.last <= best.last)) continue
      if (this.reliable(t, now)) best = t
    }
    return best?.path
  }
  private reliable(t: Trace, now: number) {
    return t.confidence * Math.exp(-Math.max(0, now - t.last) / (86400000 * (5 + t.hits * 2))) > 0.42
  }
  learn(
    raw: XY[], traces: Trace[], now: number, pinned: ReadonlySet<number> = new Set(),
    source: 'pointer' | 'demonstration' = 'pointer',
  ) {
    const path = samplePath(raw, 32, source)
    if (!path.length || path.some((p) => Math.abs(p.x) > 16 || Math.abs(p.y) > 16)) return
    // At a small scale a fixed tolerance could equate a vertical stroke with
    // a horizontal one. Match the nearest shape, not the oldest in range.
    let found: Trace | undefined
    let best = 0.17
    if (source === 'demonstration') {
      const radius = Math.max(...path.map((p) => dist(p, path[0])))
      if (radius < 1e-6) return
      best = Math.min(best, 0.08 * radius)
    }
    for (const trace of traces) {
      const delta = error(path, trace.path, 32)
      if (delta < best) {
        found = trace
        if (source === 'pointer') break
        best = delta
      }
    }
    if (this.last && this.last !== found && span(path) > 0.52 * span(this.last.path))
      this.last.confidence *= 0.55
    this.clear()
    if (found) {
      found.confidence = limit(found.confidence + 0.29)
      found.hits = Math.min(1000, found.hits + 1)
      found.last = now
      this.pulse(path[31], found.confidence, 'memory')
      return found
    }
    if (traces.length >= 48) {
      const victim = traces
        .filter((t) => !pinned.has(t.id))
        .sort((a, b) => a.confidence - b.confidence || a.last - b.last)[0]
      if (!victim) return
      traces.splice(traces.indexOf(victim), 1)
    }
    let id = Math.floor(now)
    while (traces.some((t) => t.id === id)) id++
    const entry = { id, path, confidence: 0.34, hits: 1, last: now }
    traces.push(entry)
    return entry
  }
}
