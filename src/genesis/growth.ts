import { type XY, type Drawing, limit, TAU } from '../runtime/types'
import { pathAt } from '../symbiosis/learning'
export const organs = ['感知丝', '护羽', '支架', '金属膜', '托盘', '共鸣器'] as const
export type Organism = (typeof organs)[number]
export type Growth = {
  kind: Organism
  root: number
  age: number
  cost: number
  phase: number
  angle: number
  extension: number
  rate: number
  draw?: XY[]
}
export const prices = [9, 14, 18, 21, 23, 16]
export function sprout(kind: Organism, root: number, gesture?: Drawing): Growth {
  const i = organs.indexOf(kind),
    draw = gesture ? Array.from({ length: 14 }, (_, i) => pathAt(gesture.points, i / 13)) : undefined
  return { kind, root, age: 0, cost: prices[i], phase: root * 2.39, angle: 0, extension: 0, rate: 1, draw }
}
export function grow(parts: Growth[], dt: number, energy: number, wind: XY, pulse: number) {
  for (const p of parts) {
    p.age = limit(p.age + dt * p.rate, 0, 8)
    p.phase = (p.phase + dt * (1.26 + energy * 1.5 + pulse * 2)) % TAU
    p.angle = 0.29 * Math.sin(p.phase) + 0.21 * wind.x + pulse * 0.3
    const k = limit(p.age / 3.4)
    p.extension = k * k * (3 - 2 * k) * (1 + 0.08 * Math.sin(p.phase * 2) + energy * 0.25)
  }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].rate < 0 && parts[i].age <= 0) parts.splice(i, 1)
}
