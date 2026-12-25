import * as T from 'three'
import { metal, shellPart, polyline } from './detail'
import { TAU, unit } from '../runtime/types'
export class Chamber {
  root = new T.Group()
  private iris = new T.Group()
  private floor = new T.Group()
  private panels: T.Mesh[] = []
  private built = false
  private build() {
    this.built = true
    this.root.add(this.iris, this.floor)
    const base = new T.Mesh(new T.CircleGeometry(3.67, 96), new T.MeshBasicMaterial({ color: 0x111719 }))
    base.position.z = -1.9
    this.floor.add(base)
    for (let i = 0; i < 13; i++) {
      const ring = new T.Mesh(
        new T.TorusGeometry(1.56 + i * 0.154, i % 3 ? 0.018 : 0.062, 9, 100),
        metal(i % 3 ? -1 : 0),
      )
      ring.position.z = -1.5 + i * 0.04
      this.floor.add(ring)
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * TAU) / 32,
        c = Math.cos(a),
        s = Math.sin(a)
      const part = new T.Mesh(new T.BoxGeometry(0.76, 0.19, 0.093), metal(i % 6 ? -1 : 0))
      part.position.set(2.94 * c, 2.94 * s, -0.64)
      part.rotation.z = a + 0.21
      this.iris.add(part)
      const wire = polyline(
        [
          { x: 1.41 * c, y: 1.41 * s, z: -0.7 },
          { x: 2.2 * c - 0.31 * s, y: 2.2 * s + 0.31 * c, z: -0.38 },
          { x: 3.36 * c, y: 3.36 * s, z: -0.48 },
        ],
        0.017,
        i % 5 ? -1 : 0,
      )
      this.iris.add(wire)
      if (i % 4 === 0) {
        const seed = shellPart(0.28, 0.16, 0.15, 1)
        seed.position.set(2.25 * c, 2.25 * s, -0.4)
        seed.rotation.z = a + 0.43
        this.floor.add(seed)
      }
    }
    for (let i = 0; i < 12; i++) {
      const plate = new T.Mesh(
        new T.RingGeometry(0.02, 3.8, 10, 1, (i * TAU) / 12, TAU / 12 - 0.009),
        metal(1),
      )
      this.panels.push(plate)
      this.root.add(plate)
    }
  }
  update(door: number, time: number) {
    this.root.visible = door > 0.012
    if (!this.root.visible) return
    if (!this.built) this.build()
    this.root.position.z = -4.4
    this.root.scale.setScalar(unit(door * 2.1) * 0.73)
    this.iris.rotation.z = time * 0.057
    this.floor.rotation.z = -time * 0.023
    this.panels.forEach((p, i) => {
      const a = ((i + 0.5) * TAU) / 12,
        d = unit((door - 0.16) * 1.25) * 4.5
      p.visible = d < 3.71
      p.scale.setScalar(1 - unit(d / 4.45))
      p.position.set(Math.cos(a) * d, Math.sin(a) * d, -0.04)
      p.rotation.z = d * 0.03
    })
  }
}
