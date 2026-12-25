import { type Drawing, type XY, limit, lerp, TAU } from '../runtime/types'
import { pathAt } from '../symbiosis/learning'
export type Variant = '忠实' | '镜像' | '倒放' | '放大' | '立体' | '互补' | '变奏' | '混合'
export const variants: Variant[] = ['忠实', '镜像', '倒放', '放大', '立体', '互补', '变奏', '混合']
export interface Signal extends XY {
  speed: number
  turn: number
  direction: number
  expansion: number
  acceleration: number
  power: number
  depth: number
}
const signedAngle = (x: number, y: number) => Math.atan2(Math.sin(x - y), Math.cos(x - y))
// Temporal, not gesture-class sampling. A corner remains local and a held point stays still.
export function score(draw: Drawing, variant: Variant = '忠实', other?: Drawing): Signal[] {
  const rows: Signal[] = []
  let heading = 0,
    speed = 0,
    phi = 0,
    turn = 0
  const n = 121,
    amp = variant === '放大' ? 1.28 : 1
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      t = variant === '倒放' ? 1 - u : u
    const p = pathAt(draw.points, t),
      q = other && pathAt(other.points, t)
    let x = p.x * amp * (variant === '镜像' ? -1 : 1),
      y = -p.y * amp
    if (variant === '互补') {
      const end = draw.points[draw.points.length - 1],
        start = draw.points[0]
      x = end.x + start.x - x
      y = -end.y - start.y - y
    }
    if (variant === '变奏') {
      x += 0.26 * Math.sin(TAU * (u * 2 + y * 0.3))
      y += 0.3 * Math.cos(TAU * (u + x * 0.26))
    }
    if (variant === '混合' && q) {
      x = lerp(x, q.x, 0.42)
      y = lerp(y, -q.y, 0.42)
    }
    const prev = rows[i - 1],
      dx = x - (prev?.x ?? x),
      dy = y - (prev?.y ?? y),
      d = Math.hypot(dx, dy)
    const angle = d > 0.002 ? Math.atan2(dy, dx) : heading,
      theta = Math.atan2(y, x)
    const current = limit(((d * (n - 1)) / Math.max(0.44, draw.duration)) * 0.17, 0, 1.6)
    const acceleration = limit((current - speed) * 2.8, -1, 1)
    if (i > 1 && d > 0.002) turn = limit(0.4 * turn + signedAngle(angle, heading) * 2.6, -1, 1)
    else turn *= 0.4
    const radius = Math.hypot(x, y),
      delta = prev ? radius - Math.hypot(prev.x, prev.y) : 0
    phi += i ? signedAngle(theta, Math.atan2(prev.y, prev.x)) : theta
    rows.push({
      x,
      y,
      turn,
      speed: current,
      acceleration,
      direction: phi,
      expansion: limit(delta * 13, -1, 1),
      power: limit(radius * 0.75 + d * 3),
      depth: variant === '立体' ? Math.sin(2 * TAU * u) * 0.93 : 0,
    })
    heading = angle
    speed = current
  }
  return rows
}
export const sample = (s: Signal[], t: number) => s[Math.round(limit(t) * (s.length - 1))]
export function wave(signal: Signal[], u: number, t: number, travel: number) {
  const s = sample(signal, u - 0.19 * t * travel),
    a = t * 5.63 + 0.335
  const radial = Math.cos(a) * s.x + Math.sin(a) * s.y
  const flank = Math.cos(a) * s.y - Math.sin(a) * s.x
  return {
    open: limit(
      0.33 + 0.53 * radial + 0.21 * flank + 0.24 * s.expansion + 0.28 * s.acceleration + 0.17 * s.turn,
      -0.21,
      1.2,
    ),
    lift: s.depth + 0.39 * flank + 0.13 * s.turn,
    x: s.x * 0.52,
    y: s.y * 0.52,
    phase: s.direction,
  }
}
