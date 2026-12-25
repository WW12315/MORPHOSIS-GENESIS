import type { Traits } from './evolution'
import { type Drawing, type Pose, limit, follow } from '../runtime/types'
import type { World } from '../adaptation/world'
import type { Rig } from '../embodiment/rig'
import { score, sample } from '../embodiment/motion'
const scores = new WeakMap<Drawing, ReturnType<typeof score>>()
function trace(d: Drawing) {
  let cached = scores.get(d)
  if (!cached) {
    cached = score(d)
    scores.set(d, cached)
  }
  return cached
}
export const modes = ['试探', '模仿', '合拍', '传递', '共筑'] as const
export type PeerMode = (typeof modes)[number]
export type PeerRecord = { name: string; traits: Traits; pose?: Pose; draw?: Drawing }
export type PeerState = {
  record: PeerRecord
  mode: PeerMode
  age: number
  angle: number
  seek: number
  beat: number
  choice: number
  phase: number
  angles: number[]
  delay: number[]
  ball: number
  familiarity: number
  packet?: number
  catchSide?: number
  transfers?: number
  structure?: number
}
export function meet(p: PeerRecord, rig: Rig): PeerState {
  return {
    record: structuredClone(p),
    mode: '试探',
    age: 0,
    angle: 0,
    seek: 0,
    beat: 0,
    choice: 0,
    phase: 0,
    angles: Array.from(rig.angles),
    delay: [],
    ball: 0,
    familiarity: 0,
  }
}
export function interact(p: PeerState, rig: Rig, dt: number, pulse: number, world?: World) {
  p.age += dt
  p.phase += dt * (1.15 + p.record.traits.rhythm * 1.95)
  p.familiarity = limit(p.familiarity + dt * 0.018)
  if (p.age > 13 && p.mode === '试探') p.mode = '模仿'
  p.delay.push(rig.rotate)
  if (p.delay.length > 18) p.delay.shift()
  const q = p.record.traits,
    imitation = p.mode === '模仿'
  const reflex = p.mode === '合拍' ? Math.max(pulse, Math.sin(p.phase * 2.3) ** 14) : 0
  p.beat = Math.max(reflex, p.beat * Math.exp(-dt * 4))
  p.seek = limit(p.age * 0.34) * (0.65 + 0.35 * Math.sin(p.phase * 0.74))
  let yaw = imitation ? -(p.delay[0] ?? 0) : 0.31 * Math.sin(p.phase * 0.84) - 0.18
  if (p.record.draw && !imitation)
    yaw += sample(trace(p.record.draw), 0.5 - 0.5 * Math.cos(p.phase * 0.45)).x * 0.52
  p.angle = follow(p.angle, yaw, 4, dt)
  for (const j of rig.joints) {
    const own = p.record.pose?.angles[j.id - 1] ?? q.openness * 0.34 + 0.23 * Math.sin(p.phase - j.t * 6)
    const v = imitation ? rig.angles[j.id] : own + p.beat * 0.6 + (p.mode === '共筑' ? 0.34 : 0)
    p.angles[j.id] = follow(p.angles[j.id], v, 4, dt)
    if (p.mode === '合拍') rig.extra[j.id] = Math.max(0, Math.sin(p.phase * 2.3 - 1.2)) ** 12 * 0.45
  }
  if (!world) return
  if (p.mode === '传递') {
    const packet =
      world.state.drops.find((b) => b.id === p.packet) ??
      world.state.drops.at(-1) ??
      world.drop({ x: -1.3, y: 0.02 })
    if (!packet) return
    p.packet = packet.id
    p.catchSide ??= 1
    p.ball = limit((packet.x + 1.3) / 2.6)
    if (world.held === packet) return
    if (Math.abs(packet.x - 1.3 * p.catchSide) < 0.16 && Math.abs(packet.y) < 0.38) {
      p.catchSide *= -1
      p.transfers = (p.transfers ?? 0) + 1
      p.beat = 1
      rig.contact[1] = 1
    }
    world.action = (b) =>
      b !== packet
        ? { x: 0, y: 0 }
        : {
            x: (1.3 * p.catchSide! - b.x) * 8.6 - b.vx * 4.3,
            y: 3 + (0.57 * Math.sin(p.ball * Math.PI) - b.y) * 14 - b.vy * 6.2,
          }
  }
  if (p.mode === '共筑') {
    const c =
      world.state.curves.find((c) => c.id === p.structure) ??
      world.solid(
        Array.from({ length: 44 }, (_, i) => ({
          x: 1.33 * Math.cos((i * Math.PI) / 22),
          y: 0.49 * Math.sin((i * Math.PI) / 22),
        })),
        'membrane',
      )
    if (c) {
      p.structure = c.id
      c.nodes.forEach((v, i) => {
        const a = (Math.PI * 2 * i) / c.nodes.length
        v.rx = (1.23 + 0.17 * Math.sin(p.phase + Math.sign(v.x))) * Math.cos(a)
        v.ry =
          (0.43 + 0.11 * Math.cos(p.phase * 1.4) + 0.1 * p.beat) * Math.sin(a) +
          0.1 * Math.sin(3 * a + p.phase)
      })
    }
  }
}
