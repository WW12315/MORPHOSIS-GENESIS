import { type XY, zero, dist, limit } from '../runtime/types'
import { type Fields, freshFields, force, updateFields } from './fields'
import { type Kind, type Structure, type Node, build, flex, closest } from './matter'
export type Ball = XY & {
  id: number
  vx: number
  vy: number
  radius: number
  spin: number
  heat: number
  age: number
  lost: boolean
  origin?: 'self'
  load?: { body: number; user: number; environment: number; active: number; disturbance: number }
}
export type Support = { a: XY; b: XY; id: number; part: string; origin?: XY }
export type WorldState = {
  drops: Ball[]
  curves: Structure[]
  fields: Fields
  supports: Support[]
  drawing: XY[]
  shadowPath: XY[]
  shadowGoal: XY[]
  time: number
  counter: number
  signal: number
}
const fresh = (): WorldState => ({
  drops: [],
  curves: [],
  fields: freshFields(),
  supports: [],
  drawing: [],
  shadowPath: [],
  shadowGoal: [],
  time: 0,
  counter: 0,
  signal: 0,
})
function collide(b: Ball, a: XY, c: XY, width: number, elasticity: number) {
  const p = closest(b, a, c),
    d = dist(b, p),
    penetration = width + b.radius - d
  if (penetration <= 0) return 0
  const x = d < 1e-6 ? 0 : (b.x - p.x) / d,
    y = d < 1e-6 ? 1 : (b.y - p.y) / d
  b.x += x * penetration
  b.y += y * penetration
  const dot = b.vx * x + b.vy * y
  if (dot >= 0) return 0
  b.vx = (b.vx - (1 + elasticity) * x * dot) * 0.997
  b.vy = (b.vy - (1 + elasticity) * y * dot) * 0.997
  b.heat = Math.max(b.heat, limit(-dot * 0.33))
  return -dot
}
export class World {
  state = fresh()
  private pending = 0
  held?: Ball | Node
  action: (b: Ball) => XY = zero
  assist?: XY
  capacity?: () => void
  clearObjects(id?: number) {
    this.release()
    const s = this.state
    s.drops = s.drops.filter((v) => id !== undefined && v.id !== id)
    s.curves = s.curves.filter((v) => id !== undefined && v.id !== id)
    s.supports = []
    s.drawing = []
    s.signal = 0
    this.action = zero
  }
  reset() {
    this.assist = undefined
    this.state = fresh()
    this.action = zero
    this.pending = 0
    this.held = undefined
  }
  load(s: WorldState, owned = false) {
    this.assist = undefined
    this.state = owned ? s : structuredClone(s)
    this.action = zero
    this.pending = 0
    this.held = undefined
  }
  drop(p: XY, v: XY = zero(), radius = 0.132) {
    const s = this.state
    if (s.drops.length >= 12) {
      this.capacity?.()
      return undefined
    }
    const b: Ball = {
      id: ++s.counter,
      x: p.x,
      y: p.y,
      vx: v.x,
      vy: v.y,
      radius: limit(radius, 0.05, 0.28),
      heat: 1,
      spin: 0,
      age: 0,
      lost: false,
    }
    s.drops.push(b)
    return b
  }
  solid(path: XY[], kind: Kind) {
    const s = this.state,
      obj = build(s.counter + 1, path, kind)
    if (obj) {
      if (s.curves.length >= 10) {
        this.capacity?.()
        return undefined
      }
      s.curves.push(obj)
      s.counter++
    }
    return obj
  }
  closest(p: XY) {
    for (const b of this.state.drops) if (dist(p, b) < b.radius + 0.12) return b
    let best = 0.18,
      result: Node | undefined
    for (const curve of this.state.curves)
      for (const n of curve.nodes) {
        const d = dist(p, n)
        if (d < best) {
          best = d
          result = n
        }
      }
    return result
  }
  drag(p: XY) {
    const n = this.held
    if (!n) return
    n.vx = limit((p.x - n.x) * 26, -5, 5)
    n.vy = limit((p.y - n.y) * 26, -5, 5)
    n.x = p.x
    n.y = p.y
    if ('rx' in n && n.fixed) {
      n.rx = p.x
      n.ry = p.y
    }
  }
  release() {
    this.held = undefined
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    this.pending += Math.min(0.18, dt)
    const h = 1 / 120
    while (this.pending + 1e-9 >= h) {
      this.solve(h)
      this.pending -= h
    }
  }
  private solve(h: number) {
    const s = this.state
    s.time += h
    s.signal *= 0.96
    updateFields(s.fields, h)
    for (const c of s.curves) flex(c, h, this.held && 'rx' in this.held ? this.held : undefined)
    for (const b of s.drops) {
      if (b === this.held || b.id < 0) continue
      const was = [b.x, b.y, b.vx, b.vy],
        a = force(s.fields, b),
        control = this.action(b)
      const load = (b.load ??= { body: 0, user: 0, environment: 0, active: 0, disturbance: 0 })
      const decay = Math.exp(-8 * h)
      load.body *= decay
      load.user *= decay
      load.environment *= decay
      load.active = load.active * decay + Math.hypot(control.x, control.y) * h
      load.disturbance =
        load.disturbance * decay + Math.hypot(a.x - s.fields.gravity.x, a.y - s.fields.gravity.y) * h
      if (s.fields.magnets.length) load.environment += Math.max(0, a.y - s.fields.gravity.y) * h
      const hand = this.assist
      if (hand && hand.y < b.y && Math.abs(hand.x - b.x) < 0.43 && b.y - hand.y < 0.41) {
        const lift = limit((hand.y + b.radius + 0.15 - b.y) * 44 - b.vy * 5, 0, 13)
        b.vy += h * lift
        load.user += h * lift
      }
      b.age += h
      b.heat *= 0.97
      b.spin += h * b.vx
      b.vx = limit((b.vx + (a.x + control.x) * h) * 0.997, -7, 7)
      b.vy = limit((b.vy + (a.y + control.y) * h) * 0.997, -7, 7)
      b.x += b.vx * h
      b.y += b.vy * h
      for (const c of s.curves) {
        const v = c.nodes
        for (let i = 0; i < c.length.length; i++) {
          const p = v[i],
            q = v[(i + 1) % v.length]
          if (c.kind === 'field') {
            const w = limit(1 - dist(b, closest(b, p, q)) / 0.55)
            b.vx += (q.x - p.x) * w * h * 13
            b.vy += (q.y - p.y) * w * h * 13
            continue
          }
          const impulse = collide(
            b,
            p,
            q,
            c.kind === 'rail' ? 0.045 : 0.024,
            c.kind === 'membrane' ? 0.79 : 0.27,
          )
          load.environment += impulse
          if (impulse > 0.2) {
            p.vy -= impulse * 0.15
            q.vy -= impulse * 0.15
            s.signal = Math.max(s.signal, limit(impulse * 0.2))
          }
        }
      }
      for (const arm of s.supports) {
        const impulse = collide(b, arm.a, arm.b, 0.035, arm.part === '金属膜' ? 0.79 : 0.19)
        if (arm.id > 0) load.body += impulse
        else load.active += impulse
        s.signal = Math.max(s.signal, limit(impulse * 0.26))
      }
      if (b.y < -2.78 + b.radius) {
        load.environment += Math.abs(b.vy)
        b.lost = true
        b.y = -2.78 + b.radius
        b.vy = Math.abs(b.vy) * 0.54
        b.vx *= 0.993
      }
      if (Math.abs(b.x) > 3.12 - b.radius) {
        b.vx *= -0.58
        b.x = Math.sign(b.x) * (3.12 - b.radius)
      }
      if (b.y > 2.78 - b.radius) {
        b.y = 2.78 - b.radius
        b.vy = -Math.abs(b.vy) * 0.52
      }
      if (!Number.isFinite(b.x + b.y + b.vx + b.vy)) {
        ;[b.x, b.y, b.vx, b.vy] = was.every(Number.isFinite) ? was : [0, 0, 0, 0]
      }
    }
    for (let i = 0; i < s.drops.length; i++)
      for (let j = i + 1; j < s.drops.length; j++) {
        const a = s.drops[i],
          b = s.drops[j],
          d = dist(a, b),
          overlap = a.radius + b.radius - d
        if (overlap <= 0) continue
        const x = d ? (a.x - b.x) / d : 1,
          y = d ? (a.y - b.y) / d : 0,
          k = Math.min(0, (a.vx - b.vx) * x + (a.vy - b.vy) * y) * 0.83
        if (a !== this.held) {
          a.x += x * overlap * 0.5
          a.y += y * overlap * 0.5
          a.vx -= x * k
          a.vy -= y * k
        }
        if (b !== this.held) {
          b.x -= x * overlap * 0.5
          b.y -= y * overlap * 0.5
          b.vx += x * k
          b.vy += y * k
        }
      }
  }
}
