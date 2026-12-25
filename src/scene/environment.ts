import * as T from 'three'
import { type RuntimeFrame, type XY, TAU, unit } from '../runtime/types'
import { Cable, metal, shellPart } from './detail'
import { Artifact } from './artifact'
import { Chamber } from './chamber'
export class Environment {
  root = new T.Group()
  private count = 0
  private cables: Cable[] = []
  private balls: T.Mesh<T.SphereGeometry, T.ShaderMaterial>[] = []
  private marks: T.Mesh<T.TorusGeometry, T.ShaderMaterial>[] = []
  private films: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  private rivets: T.Mesh<T.SphereGeometry, T.ShaderMaterial>[] = []
  private lamp = shellPart(0.078, 0.078, 0.078)
  private chamber = new Chamber()
  private object = new Artifact()
  private split = new Cable(40, 9)
  constructor() {
    this.root.add(this.chamber.root, this.object.root, this.lamp, this.split.mesh)
  }
  private line(p: XY[], r: number, z: number, hot = 0, tone = 0, opacity = 1) {
    if (p.length < 2) return
    let c = this.cables[this.count++]
    if (!c) {
      this.cables.push((c = new Cable(100, 7)))
      this.root.add(c.mesh)
    }
    c.mesh.material.uniforms.tint.value = tone
    c.mesh.material.uniforms.alpha.value = opacity
    c.mesh.material.transparent = opacity < 1
    c.mesh.material.depthWrite = opacity >= 1
    c.set(p, r, z, hot)
  }
  private film(i: number, p: XY[]) {
    let mesh = this.films[i]
    if (!mesh) {
      mesh = new T.Mesh(new T.BufferGeometry(), metal(0, 0.39))
      this.films.push(mesh)
      this.root.add(mesh)
      mesh.frustumCulled = false
      mesh.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 74), 3))
      const ix = []
      for (let j = 1; j <= 72; j++) ix.push(0, j, j + 1)
      mesh.geometry.setIndex(ix)
    }
    mesh.visible = true
    const a = mesh.geometry.attributes.position
    let x = 0,
      y = 0
    p.forEach((n, k) => {
      x += n.x
      y += n.y
      a.setXYZ(k + 1, n.x, n.y, 1.77 + 0.07 * Math.sin(k * 0.3 + n.y * 2))
    })
    a.setXYZ(0, x / p.length, y / p.length, 1.61)
    a.setXYZ(p.length + 1, p[0].x, p[0].y, 1.77)
    mesh.geometry.setDrawRange(0, 3 * p.length)
    a.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  update(r: RuntimeFrame, center: T.Vector3) {
    this.root.position.copy(center)
    this.count = 0
    const s = r.world,
      t = r.clock
    let films = 0
    this.chamber.update(r.door, t)
    this.object.update(r.gift)
    for (const c of s.curves) {
      const path = c.closed ? [...c.nodes, c.nodes[0]] : c.nodes
      const active = r.selectedObject === c.id ? 0.88 : 0.01
      if (c.kind === 'membrane') {
        this.film(films++, c.nodes)
        this.line(path, 0.012, 1.83, active, 1)
      } else if (c.kind === 'rail') {
        this.line(path, 0.058, 1.79, active, -1)
        for (const k of [-1, 1])
          this.line(
            path.map((p) => ({ x: p.x, y: p.y + 0.048 * k })),
            0.017,
            1.86,
            active,
            1,
          )
      } else if (c.kind === 'barrier') {
        this.line(path, 0.098, 1.84, active, 1, 0.5)
        this.line(path, 0.01, 1.96, 0.3, -1)
      } else if (c.kind === 'field') {
        for (let k = -2; k <= 2; k++)
          this.line(
            path.map((p, i) => ({ x: p.x, y: p.y + k * 0.044 + 0.023 * Math.sin(i * 0.3 - t * 2) })),
            0.022,
            1.78,
            active,
            1,
            0.3,
          )
      } else this.line(path, 0.021, 1.84, active, 1)
    }
    for (let i = films; i < this.films.length; i++) this.films[i].visible = false
    let count = 0
    const hinge = (p: XY, radius: number) => {
      let m = this.rivets[count]
      if (!m) {
        this.rivets.push((m = shellPart(1, 1, 0.72, 0)))
        this.root.add(m)
      }
      count++
      m.visible = true
      m.position.set(p.x, p.y, 1.995)
      m.scale.setScalar(radius)
    }
    for (const arm of s.supports) {
      this.line([arm.a, arm.b], 0.036, 1.95, 0.18)
      hinge(arm.a, 0.057)
      hinge(arm.b, 0.057)
      const x = (arm.a.x + arm.b.x) / 2,
        y = (arm.a.y + arm.b.y) / 2
      if (arm.origin) {
        const root = arm.origin,
          joint = { x: root.x * 0.47 + x * 0.53, y: Math.min(root.y, y) - 0.26 },
          foot = { x, y: y - 0.09 }
        this.line([root, joint], 0.041, 1.87)
        this.line([joint, foot], 0.048, 1.91)
        this.line([arm.a, foot, arm.b], 0.019, 1.93)
        this.line(
          [{ x: root.x + 0.04, y: root.y - 0.07 }, { x: joint.x + 0.03, y: joint.y - 0.08 }, foot],
          0.016,
          1.89,
          0.46,
        )
        hinge(root, 0.087)
        hinge(joint, 0.073)
        hinge(foot, 0.084)
      }
    }
    for (let i = count; i < this.rivets.length; i++) this.rivets[i].visible = false
    this.line(s.drawing.slice(-100), 0.013, 2.66, 1)
    this.line(s.shadowPath, 0.032, -1.88)
    this.line(s.shadowGoal, 0.014, -1.87, 0.93)
    s.drops.forEach((b, i) => {
      let o = this.balls[i]
      if (!o) {
        this.balls.push((o = shellPart(1, 1, 1, 0)))
        this.root.add(o)
      }
      o.visible = true
      const v = Math.min(0.3, 0.07 * Math.hypot(b.vx, b.vy))
      o.position.set(b.x, b.y, 2.04)
      o.scale.set(b.radius * (1 + v), b.radius * (1 - v * 0.48), b.radius)
      o.rotation.z = Math.atan2(b.vy, b.vx)
      o.material.uniforms.signal.value = b.heat * 0.48 + (r.selectedObject === b.id ? 0.31 : 0)
    })
    for (let i = s.drops.length; i < this.balls.length; i++) this.balls[i].visible = false
    s.fields.magnets.forEach((p, i) => {
      let o = this.marks[i]
      if (!o) {
        this.marks.push((o = new T.Mesh(new T.TorusGeometry(0.17, 0.016, 8, 48), metal(0))))
        this.root.add(o)
      }
      o.visible = true
      o.position.set(p.x, p.y, 1.94)
      o.material.uniforms.signal.value = p.strength < 0 ? 1 : 0
      o.scale.setScalar(1 + 0.22 * Math.sin(t * 4))
    })
    for (let i = s.fields.magnets.length; i < this.marks.length; i++) this.marks[i].visible = false
    this.lamp.visible = r.shadow > 0.001
    if (this.lamp.visible) this.lamp.position.set(r.lamp.x * 1.5, r.lamp.y * 1.5, 2.2)
    if (r.peerLink)
      this.line(
        Array.from({ length: 38 }, (_, i) => {
          const u = i / 37
          return {
            x: 1.48 * (1 - u) + r.peerLink!.x * u,
            y: 0.31 * (1 - u) + r.peerLink!.y * u + Math.sin(u * Math.PI) * 0.17 * Math.cos(t + u * 3),
          }
        }),
        0.019,
        2.8,
        0.4,
      )
    if (r.peer) {
      const p = r.peer,
        l = p.mode === '共筑' ? 1.26 : p.mode === '传递' ? 0.99 : p.seek * 0.88
      for (const side of [-1, 1])
        this.line(
          Array.from({ length: 27 }, (_, i) => {
            const k = i / 26
            return {
              x: side * (1.24 - k * l),
              y: 0.2 * Math.sin(p.phase + k * 3 + side) * k + 0.25 * (1 - k),
            }
          }),
          0.015,
          1.86,
          0.2,
        )
    }
    if (r.gift && r.gift.age < 4.4) {
      const g = r.gift,
        k = unit(g.age / 4.4)
      this.split.set(
        Array.from({ length: 36 }, (_, i) => {
          const u = i / 35
          return { x: g.x * u + Math.cos(TAU * u) * u * k, y: g.y * u + Math.sin(TAU * u) * u * k }
        }),
        0.055 * (1 - k),
        2.25,
        0.4,
        0.64,
      )
    } else this.split.mesh.visible = false
    for (let i = this.count; i < this.cables.length; i++) this.cables[i].mesh.visible = false
  }
}
