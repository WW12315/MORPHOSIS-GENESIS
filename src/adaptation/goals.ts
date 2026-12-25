import { type XY, dist, limit, zero, follow } from '../runtime/types'
import type { Rig } from '../embodiment/rig'
import type { World } from './world'
import type { Growth } from '../genesis/growth'
import { force } from './fields'
import { closest } from './matter'
export const goals = ['平衡', '接住', '保护', '运送', '避开', '让路', '追踪', '穿环', '隐藏'] as const
export type Goal = (typeof goals)[number]
export type Mission = {
  kind: Goal
  dest: XY
  ball: number
  age: number
  status: '尝试中' | '维持' | '已达成' | '重试'
  limb: string
  id: number
  changes: number
  stable: number
  carrier?: XY
  attached?: boolean
  settled?: XY
  aperture?: number
}
export class Planner {
  task?: Mission
  reach = 0
  spread = 0
  grip = 0
  start(kind: Goal, w: World, dest: XY, target?: number) {
    const b =
      target !== undefined
        ? w.state.drops.find((v) => v.id === target)
        : (w.state.drops.filter((v) => v.id > 0).at(-1) ??
          (['平衡', '接住', '保护', '运送'].includes(kind)
            ? w.drop({ x: -0.36, y: 1.35 }, { x: 0.58, y: 0.12 })
            : undefined))
    if (!b && (target !== undefined || ['平衡', '接住', '保护', '运送'].includes(kind))) return false
    w.state.supports = []
    w.action = zero
    this.task = {
      kind,
      dest: { ...dest },
      ball: b?.id ?? 0,
      age: 0,
      status: '尝试中',
      limb: '',
      id: 0,
      changes: 0,
      stable: 0,
    }
    return true
  }
  stop(w: World) {
    this.task = undefined
    w.state.supports = []
    w.action = zero
  }
  tick(dt: number, world: World, rig: Rig, cursor: XY, growth: Growth[] = []) {
    const t = this.task,
      s = world.state
    s.supports.length = 0
    world.action = zero
    if (!t) return
    t.age += dt
    if (
      t.kind === '追踪' ||
      t.kind === '让路' ||
      t.kind === '避开' ||
      t.kind === '穿环' ||
      t.kind === '隐藏'
    ) {
      const ring = s.curves.find((c) => c.closed)
      const target =
        t.kind === '追踪'
          ? cursor
          : t.kind === '穿环' && ring
            ? ring.nodes.reduce(
                (p, n) => ({ x: p.x + n.x / ring.nodes.length, y: p.y + n.y / ring.nodes.length }),
                zero(),
              )
            : t.dest
      if (t.kind === '穿环') {
        if (!ring) {
          t.status = '重试'
          t.age = 0
          return
        }
        t.aperture = Math.min(...ring.nodes.map((n) => dist(n, target)))
        if (t.aperture < 0.44 || Math.abs(target.x) > 1.55 || Math.abs(target.y) > 1.44) {
          t.status = '重试'
          t.age = 0
          return
        }
      }
      if (t.kind === '隐藏') {
        if (rig.form !== '防御') rig.shape('防御')
        rig.core = 0
        t.status = rig.radius < 0.05 ? '已达成' : '尝试中'
        return
      }
      const away = t.kind === '让路' || t.kind === '避开',
        p = away ? { x: -Math.sign(target.x || 1) * 1.22, y: -Math.sign(target.y || 1) * 0.45 } : target
      rig.shift = limit(p.x, -1.5, 1.5)
      rig.lift = limit(p.y, -1.4, 1.4)
      rig.tilt = limit(p.y * 0.4, -0.8, 0.8)
      if (t.kind === '穿环') {
        const minimum = limit(t.aperture! / 3.2, 0.12, 0.67),
          shrink = limit(Math.min(t.age / 1.36, (4.1 - t.age) / 1.36))
        rig.zoom = 0.79 + shrink * (minimum - 0.79)
        rig.roll = Math.min(2, t.age * 0.5)
      }
      for (const j of rig.joints) {
        const a = rig.projected[j.id]
        if (away && dist(a, target) < 0.75) rig.extra[j.id] = -0.44
      }
      t.status =
        dist({ x: rig.pan, y: rig.height }, { x: rig.shift, y: rig.lift }) < 0.15 &&
        (t.kind !== '穿环' || t.age >= 4)
          ? '已达成'
          : '尝试中'
      return
    }
    const b = s.drops.find((b) => b.id === t.ball)
    if (!b) {
      t.status = '重试'
      return
    }
    if (world.held === b) {
      if (t.kind !== '运送') t.dest = { x: b.x, y: b.y }
      t.attached = false
      t.status = '尝试中'
      return
    }
    const f = force(s.fields, b),
      ahead = { x: b.x + 0.26 * b.vx + 0.034 * f.x, y: b.y + 0.26 * b.vy + 0.034 * f.y }
    const dest =
      t.kind === '接住'
        ? (t.settled ?? { x: limit(ahead.x, -1.6, 1.6), y: -0.76 })
        : t.kind === '保护'
          ? { x: 0, y: 0 }
          : t.dest
    const aim = { x: limit(dest.x, -2.36, 2.36), y: limit(dest.y, -1.9, 1.97) }
    // The end effector intercepts the falling ball, then carries a local magnetic contact.
    // Nothing pulls on a distant ball. A missed or broken contact must be reacquired.
    const floor = (t.carrier ??= { x: limit(ahead.x, -2.6, 2.6), y: Math.min(b.y - 0.18, aim.y - 0.17) })
    const offset = b.radius + 0.035,
      gap = Math.hypot(b.x - floor.x, b.y - floor.y - offset)
    if (gap > 0.65) t.attached = false
    if (gap < 0.27 && b.y > floor.y) {
      t.attached = true
      if (t.kind === '接住' && !t.settled) t.settled = { ...aim }
    }
    const intercept = t.attached
      ? aim
      : { x: ahead.x, y: Math.min(b.y, aim.y + Math.max(0, t.age - 0.38) * 1.6) }
    const move = (a: number, b: number) => a + limit((b - a) * dt * 6, -2.85 * dt, 2.85 * dt)
    floor.x = limit(move(floor.x, intercept.x), -2.92, 2.92)
    floor.y = limit(move(floor.y, intercept.y - offset), -2.83, 2.53)
    const barriers = s.curves.filter((c) => c.kind === 'barrier')
    // Re-score effectors on each step. The grabbed hinge is not admissible.
    let best = Infinity,
      choice = 0,
      limb = '神经丝'
    for (const j of rig.joints) {
      if (rig.direct.has(j.id) || rig.constrained.has(j.id) || (rig.only && !rig.only.has(j.id))) continue
      const a = rig.projected[j.id],
        r = dist(a, floor),
        type = j.organ === 'shell' || j.organ === 'shield' ? '外甲' : j.organ === 'vane' ? '护羽' : '鳃片'
      let cost =
        r +
        (type === '外甲' ? 0 : type === '护羽' ? 0.24 : 0.36) +
        Math.abs(rig.velocities[j.id]) * 0.05 -
        (j.id === t.id ? 0.32 : 0)
      const extension = growth.find(
        (g) =>
          g.root === j.id && g.extension > 0.43 && ['托盘', '金属膜', '支架', '感知丝'].includes(g.kind),
      )
      if (extension) cost -= extension.extension * (extension.kind === '托盘' ? 1.78 : 1.14)
      for (const c of barriers) {
        if (c.nodes.some((p) => dist(p, closest(p, a, floor)) < 0.13)) cost += 1.62
      }
      if (cost < best && cost < 2.45 + this.reach) {
        choice = j.id
        best = cost
        limb = extension?.kind ?? type
      }
    }
    if (t.id !== choice || t.limb !== limb) t.changes++
    t.id = choice
    t.limb = limb
    if (choice) {
      rig.extra[choice] = 0.81
      rig.contact[choice] = 0.61
    } else rig.filament = 1
    const err = { x: aim.x - b.x, y: aim.y - b.y },
      span = (t.kind === '保护' ? 0.41 : limb === '托盘' ? 0.74 : 0.54) + this.spread
    const slope = limit((floor.x - b.x) * 0.47 - b.vx * 0.09 - f.x * 0.025, -0.14, 0.14)
    rig.tilt = follow(rig.tilt, limit(-err.x * 0.4, -0.7, 0.7), 6, dt)
    const arm = {
      id: choice,
      part: limb,
      origin: choice ? { ...rig.projected[choice] } : undefined,
      a: { x: floor.x - span, y: floor.y + slope },
      b: { x: floor.x + span, y: floor.y - slope },
    }
    s.supports.push(arm)
    if (t.kind === '保护') {
      for (const p of [arm.a, arm.b])
        s.supports.push({ id: choice, part: limb, a: p, b: { x: p.x, y: p.y + 0.54 } })
      for (const j of rig.joints) if (j.organ === 'shell' && j.id !== choice) rig.extra[j.id] = -0.24
    }
    if (t.attached) {
      const max = (limb === '托盘' ? 28 : choice ? 21 : 15) + this.grip * 6
      world.action = (ball) => {
        if (ball.id !== t.ball || Math.hypot(ball.x - floor.x, ball.y - floor.y - offset) > 0.68)
          return zero()
        return {
          x: limit((floor.x - ball.x) * 62 - ball.vx * 12 - f.x, -max, max),
          y: limit(
            (floor.y + offset - ball.y) * 62 -
              ball.vy * (12 + this.grip * 3) -
              f.y * (0.84 - this.grip * 0.46),
            -max,
            max,
          ),
        }
      }
    }
    t.stable =
      t.attached && Math.hypot(err.x, err.y) < 0.16 && Math.hypot(b.vx, b.vy) < 0.4 ? t.stable + dt : 0
    t.status =
      b.lost && b.y < -2 ? '重试' : t.stable > 0.36 ? (t.kind === '运送' ? '已达成' : '维持') : '尝试中'
    if (b.y > -1.98) b.lost = false
  }
}
