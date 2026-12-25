import { type XY, limit, dist, TAU } from '../runtime/types'
import type { Rig } from '../embodiment/rig'
import type { WorldState } from './world'
export function circle(): XY[] {
  return Array.from({ length: 65 }, (_, i) => ({
    x: Math.cos((i * TAU) / 64) * 1.54,
    y: Math.sin((i * TAU) / 64) * 1.54,
  }))
}
// Compare the radial envelope of the desired silhouette to projected plate anchors.
export class Projection {
  active = false
  fixed = false
  error = 0
  tick(s: WorldState, r: Rig, dt: number) {
    if (!this.active) {
      s.shadowPath = []
      return
    }
    const lamp = s.fields.lamp,
      z = Math.max(0.2, lamp.z)
    const path: XY[] = []
    let error = 0,
      gx = 0,
      gy = 0
    for (const j of r.joints) {
      if (j.organ !== 'shell' || j.id % 4 !== 1) continue
      const p = r.projected[j.id],
        h = (0.46 + 0.17 * (p.z ?? j.z)) / z
      const q = { x: p.x - lamp.x * h, y: p.y - lamp.y * h }
      path.push(q)
      if (!s.shadowGoal.length) continue
      const a = Math.atan2(q.y, q.x)
      let best = Infinity,
        to = q
      for (const v of s.shadowGoal) {
        const score = dist(v, q) + Math.abs(Math.sin((Math.atan2(v.y, v.x) - a) * 0.5)) * 1.7
        if (score < best) {
          best = score
          to = v
        }
      }
      error += dist(to, q)
      gx += q.x - to.x
      gy += q.y - to.y
      if (!this.fixed) {
        const radial = (to.x - q.x) * Math.cos(a) + (to.y - q.y) * Math.sin(a)
        for (let i = 0; i < 4; i++) {
          const id = j.id + i
          if (r.joints[id - 1]?.organ === 'shell' && !r.direct.has(id) && !r.constrained.has(id))
            r.target[id] = limit(r.target[id] + radial * dt * 1.9, -0.25, 1.1)
        }
      }
    }
    const n = path.length || 1
    this.error = error / n
    if (s.shadowGoal.length) {
      lamp.x = limit(lamp.x + (dt * gx * 2) / n, -1.9, 1.9)
      lamp.y = limit(lamp.y + (dt * gy * 2) / n, -1.9, 1.9)
    }
    if (path.length) path.push({ ...path[0] })
    s.shadowPath = path
  }
}
