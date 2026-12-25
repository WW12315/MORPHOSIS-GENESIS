import * as T from 'three'
import { Kinetics } from './kinetics'
import { type RuntimeFrame, driveWidth, spineCount } from '../runtime/types'
// Clones share the specimen's immutable buffers, never its pose or mutable textures.
export class Companion {
  root = new T.Group()
  private drive = new Float32Array(4 * driveWidth)
  private offsets = new Float32Array(4 * spineCount)
  private bank = new Kinetics()
  private mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(source: T.Mesh) {
    const material = (source.material as T.ShaderMaterial).clone()
    Object.assign(material.uniforms, this.bank.uniforms)
    this.mesh = new T.Mesh(source.geometry, material)
    this.mesh.frustumCulled = false
    this.root.add(this.mesh)
  }
  dispose() {
    this.bank.dispose()
  }
  update(r: RuntimeFrame, base: T.Vector3, sc: number) {
    const p = r.peer
    this.root.visible = !!p
    if (!p) return
    this.root.position.copy(base)
    this.root.position.x += 1.63
    this.root.scale.setScalar(sc * (0.87 + 0.19 * p.record.traits.openness))
    this.root.rotation.set(0.31 * Math.sin(p.phase * 0.48), Math.PI - 0.51, p.angle)
    const d = this.drive
    if (p.record.pose) this.offsets.set(p.record.pose.spine)
    else this.offsets.fill(0)
    for (let i = 1; i < p.angles.length; i++) {
      d[i * 4] = p.angles[i]
      d[i * 4 + 1] = Math.max(0, p.angles[i]) * 0.49
      d[i * 4 + 2] = p.beat
    }
    this.bank.upload({ ...r, drive: d, offsets: this.offsets, cut: 0 })
    const u = this.mesh.material.uniforms
    u.time.value = r.clock
    u.opening.value = p.beat * 0.25
    u.pointer.value.set(-500, -500)
    u.reflex.value.set(0, -1)
  }
}
