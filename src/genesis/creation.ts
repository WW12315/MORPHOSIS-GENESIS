import { type Drawing, type XYZ, limit, TAU } from '../runtime/types'
import { pathAt } from '../symbiosis/learning'
import type { Traits } from './evolution'
export type Sculpture = {
  code: number
  points: XYZ[]
  petals: number
  twist: number
  tempo: number
  age: number
  angle: number
  x: number
  y: number
}
// Store the finished coordinates, not a copy of the private score or recordings.
export function forge(d: Drawing | undefined, beats: number[], traits: Traits): Sculpture {
  const tempo = limit((beats.at(-1) ?? 1.6) / Math.max(1, beats.length - 1), 0.25, 2.4),
    twist = 1.3 + traits.curiosity * 2 + tempo * 0.41
  const petals = Math.round(4 + traits.rhythm * 4 + Math.min(5, beats.length)),
    points: XYZ[] = []
  let code = 172
  for (let i = 0; i < 160; i++) {
    const u = i / 160,
      a = TAU * u,
      q = TAU * (petals * u),
      p = d ? pathAt(d.points, u) : { x: Math.cos(q), y: Math.sin(q) }
    const weight = Math.sin(a * 0.5) ** 2
    const r = 0.75 + Math.cos(q) * 0.22 + Math.sin(3 * a) * 0.12 + 0.155 * p.x * weight
    const v = {
      x: r * Math.cos(a) + 0.19 * p.x * weight,
      y: r * Math.sin(a) + 0.19 * p.y * weight,
      z: 0.24 * Math.sin(q) + 0.29 * p.y * weight + 0.11 * Math.cos(3 * a),
    }
    points.push(v)
    code = (code * 31 + Math.floor((v.x + 2) * 331 + (v.y + 2) * 137 + v.z * 47)) % 1000000
  }
  return { code, points, petals, twist, tempo, age: 0, angle: 0, x: 0, y: 0 }
}
export function artwork(g: Sculpture) {
  return {
    format: 'NOA·OBJECT',
    version: 1,
    code: g.code,
    points: g.points.map(({ x, y, z }) => ({ x, y, z })),
    petals: g.petals,
    twist: g.twist,
    tempo: g.tempo,
  }
}
