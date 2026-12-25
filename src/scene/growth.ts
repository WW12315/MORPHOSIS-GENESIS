import * as T from 'three'
import { type Growth, type Organism } from '../genesis/growth'
import { TAU, type XYZ } from '../runtime/types'
import { Cable, metal, shellPart, disposeTree } from './detail'
class Appendage {
  readonly root = new T.Group()
  private arm = new Cable(17, 9)
  private nodes: T.Mesh[] = []
  private film?: T.Mesh
  constructor(
    public kind: Organism,
    public id: number,
  ) {
    this.root.add(this.arm.mesh)
    const n =
      kind === '护羽'
        ? 8
        : kind === '支架'
          ? 4
          : kind === '共鸣器'
            ? 6
            : kind === '托盘'
              ? 8
              : kind === '金属膜'
                ? 3
                : 1
    for (let i = 0; i < n; i++) {
      const m =
        kind === '共鸣器'
          ? new T.Mesh(new T.TorusGeometry(0.22, 0.022, 8, 38), metal(i % 2))
          : kind === '护羽'
            ? shellPart(0.068, 0.33, 0.043, 1)
            : kind === '支架'
              ? shellPart(0.11, 0.11, 0.09)
              : kind === '托盘'
                ? shellPart(0.16, 0.27, 0.046, 1)
                : shellPart(0.046, 0.046, 0.046)
      this.nodes.push(m)
      this.root.add(m)
    }
    if (kind === '金属膜') {
      this.film = new T.Mesh(new T.PlaneGeometry(0.64, 1.15, 12, 20), metal(0, 0.49))
      this.root.add(this.film)
    }
  }
  update(g: Growth, origin: T.Vector3) {
    this.root.position.copy(origin)
    this.root.rotation.z = Math.atan2(origin.y, origin.x) - Math.PI * 0.5 + g.angle
    this.root.scale.setScalar(g.extension)
    this.root.visible = g.extension > 0.004
    const points: XYZ[] = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16,
        q = g.draw?.[Math.floor((g.draw.length - 1) * t)]
      return {
        x: (q ? q.x * 0.31 : 0.21 * Math.sin(t * 5 + g.phase)) * t,
        y: t * (g.kind === '感知丝' ? 1.82 : 1.12),
        z: 0.31 * t + 0.2 * Math.cos(g.phase + 3 * t) * t,
      }
    })
    this.arm.set(points, g.kind === '支架' ? 0.07 : 0.026, 0, 0.18, 0.48)
    this.nodes.forEach((m, i) => {
      const u = (i + 1) / this.nodes.length,
        p = points[Math.round(u * 16)]
      m.position.set(p.x, p.y, p.z)
      if (this.kind === '护羽') {
        m.position.x += 0.17
        m.rotation.set(0.25 * Math.sin(g.phase + u * 3), 0.41, -0.73 - 0.24 * Math.sin(g.phase + u * 4))
      }
      if (this.kind === '托盘') {
        const a = TAU * u
        m.position.set(0.23 * Math.cos(a), 1.1 + 0.23 * Math.sin(a), 0.36)
        m.rotation.set(0.19 * Math.sin(g.phase), 0.43, a - Math.PI / 2)
      }
      if (this.kind === '共鸣器') {
        m.rotation.x = 1.26 + 0.42 * Math.sin(g.phase + u * 2)
        m.scale.setScalar(0.65 + u * 0.55 + 0.18 * Math.sin(g.phase * 4 + i))
      }
    })
    if (this.film) {
      this.film.position.set(0.14, 0.55, 0.12)
      const p = this.film.geometry.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setZ(i, 0.11 * Math.sin(p.getY(i) * 8 + g.phase * 2 + p.getX(i) * 3))
      p.needsUpdate = true
      this.film.geometry.computeVertexNormals()
    }
  }
}
export class Garden {
  root = new T.Group()
  items: Appendage[] = []
  update(list: Growth[], anchor: (i: number) => T.Vector3) {
    if (
      this.items.length !== list.length ||
      this.items.some((v, i) => list[i].root !== v.id || list[i].kind !== v.kind)
    ) {
      disposeTree(this.root)
      this.root.clear()
      this.items = list.map((g) => new Appendage(g.kind, g.root))
      for (const a of this.items) this.root.add(a.root)
    }
    this.items.forEach((a, i) => a.update(list[i], anchor(a.id)))
  }
}
