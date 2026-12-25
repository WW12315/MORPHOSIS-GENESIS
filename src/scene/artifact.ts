import * as T from 'three'
import { type Sculpture } from '../genesis/creation'
import { TAU, unit } from '../runtime/types'
import { polyline, shellPart, disposeTree } from './detail'
// One model for the gallery and the downloadable mesh.
export function sculpture(s: Sculpture) {
  const g = new T.Group()
  g.name = 'NOA-' + String(s.code).padStart(6, '0')
  for (let k = 0; k < 3; k++) {
    const p = s.points.map((p, i) => {
      const a = (i * TAU) / s.points.length,
        b = (k * TAU) / 3 + a * s.petals,
        dr = 0.054 * Math.cos(b)
      return { x: p.x + dr * Math.cos(a), y: p.y + dr * Math.sin(a), z: p.z + 0.054 * Math.sin(b) }
    })
    g.add(polyline(p, k === 0 ? 0.043 : 0.023, k === 0 ? 1 : k === 1 ? -1 : 0, true))
  }
  for (let i = 0; i < s.petals; i++) {
    const p = s.points[Math.floor((i * s.points.length) / s.petals)],
      a = (i * TAU) / s.petals
    const petal = shellPart(0.085, 0.285, 0.048, 1)
    petal.position.set(p.x * 0.71, p.y * 0.71, p.z * 0.65)
    petal.rotation.set(0.29 * Math.cos(a), a * s.twist * 0.45, a - Math.PI * 0.5)
    g.add(petal)
    const jewel = shellPart(0.068, 0.068, 0.068)
    jewel.position.set(p.x, p.y, p.z)
    g.add(jewel)
    const stem = polyline(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0.37 * p.x + 0.12 * Math.sin(a), y: 0.37 * p.y - 0.12 * Math.cos(a), z: p.z - 0.1 },
        p,
      ],
      0.012,
      0,
    )
    g.add(stem)
  }
  g.add(shellPart(0.205, 0.205, 0.205, 0))
  return g
}
export class Artifact {
  root = new T.Group()
  private item?: Sculpture
  update(g?: Sculpture) {
    this.root.visible = !!g
    if (!g) return
    if (g.code !== this.item?.code || g.petals !== this.item.petals || g.twist !== this.item.twist) {
      disposeTree(this.root)
      this.root.clear()
      this.root.add(sculpture(g))
      this.item = g
    }
    const w = unit(g.age / 4.2)
    this.root.position.set(g.x, g.y, 2.29)
    this.root.scale.setScalar(w * 1.38)
    this.root.rotation.set(
      0.38 * Math.sin(g.age * 0.7),
      0.49 * Math.sin(g.age * 0.47) + g.angle,
      g.age * 0.16,
    )
    this.root.children[0].children.forEach((o, i) => {
      if (i >= 3 && i % 3 === 0) o.scale.y = 0.92 + 0.24 * Math.sin(g.age / g.tempo + i * 0.63)
    })
  }
}
