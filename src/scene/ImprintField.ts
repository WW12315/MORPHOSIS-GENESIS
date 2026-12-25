import * as T from 'three'
import type { RuntimeFrame, XY } from '../runtime/types'
// A single transparent draw, with fixed storage for pressure folds, memory and a predictive seam.
export class ImprintField {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private position = new T.BufferAttribute(new Float32Array(8192 * 3), 3)
  private tint = new T.BufferAttribute(new Float32Array(8192 * 4), 4)
  private n = 0
  constructor() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', this.position.setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('tint', this.tint.setUsage(T.DynamicDrawUsage))
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute vec4 tint;varying vec4 ink;void main(){ink=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec4 ink;void main(){gl_FragColor=ink;}`,
    })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 3
  }
  private vertex(x: number, y: number, z: number, a: number, tone: number) {
    this.position.setXYZ(this.n, x, y, z)
    if (tone > 0) this.tint.setXYZW(this.n++, 1, 0.303, 0.134, a)
    else if (tone === 0) this.tint.setXYZW(this.n++, 0.24, 0.33, 0.34, a)
    else this.tint.setXYZW(this.n++, 0.99, 1, 0.997, a)
  }
  update(r: RuntimeFrame, center: T.Vector3) {
    const f = r.field
    this.mesh.visible = !!f
    if (!f) return
    this.mesh.position.copy(center)
    this.n = 0
    const strip = (a: XY, b: XY, width: number, alpha: number, tone: number, z = 2.37) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1,
        x = ((a.y - b.y) * width) / d,
        y = ((b.x - a.x) * width) / d
      this.vertex(a.x, a.y, z, alpha, tone)
      this.vertex(b.x, b.y, z, alpha, tone)
      this.vertex(a.x + x, a.y + y, z, alpha * 0.13, tone)
      this.vertex(b.x, b.y, z, alpha, tone)
      this.vertex(a.x + x, a.y + y, z, alpha * 0.13, tone)
      this.vertex(b.x + x, b.y + y, z, alpha * 0.13, tone)
    }
    for (const ripple of f.ripples) {
      const { x, y, age, force, source } = ripple,
        rad = (0.045 + age * (source === 'motion' ? 0.6 : 1.24)) * (0.6 + force * 0.52),
        a = (1 - age / 2.11) ** 2 * force
      const at = (i: number) => {
        const t = (i * Math.PI) / 10,
          k = rad * (1 + 0.095 * Math.cos(3 * t + x) + 0.052 * Math.sin(7 * t + age * 3))
        return { x: x + k * Math.cos(t) + age * 0.04, y: y + k * 0.72 * Math.sin(t + age * 0.13) }
      }
      let prev = at(0)
      for (let i = 1; i <= 20; i++) {
        const next = at(i),
          w = 0.52 + 0.48 * Math.cos(i * 0.55 + age * 2)
        strip(prev, next, rad * 0.18, 0.24 * a * w, i % 4 === 1 ? -1 : 0, -1.4)
        strip(prev, next, 0.023, a * w * 0.56, source === 'memory' ? 1 : 0, -1.39)
        prev = next
      }
    }
    for (let i = 1; i < f.prediction.length; i++) {
      const a = f.prediction[i - 1],
        b = f.prediction[i]
      const strength = f.confidence * (1 - (0.35 * i) / f.prediction.length)
      strip(a, b, 0.144, strength * 0.78, -1, 3.1)
      strip(a, b, -0.085, strength * 0.53, 0, 3.1)
      strip(a, b, 0.025, strength * (i % 3 ? 1.15 : 0.34), 1, 3.12)
    }
    if (f.attention && f.prediction.length > 2) {
      const p = f.attention
      const end = (i: number) => ({
        x: p.x + 0.081 * Math.cos((i * Math.PI) / 8),
        y: p.y + 0.081 * Math.sin((i * Math.PI) / 8),
      })
      for (let i = 0; i < 16; i++) strip(end(i), end(i + 1), 0.023, f.confidence, 1, 3.1)
    }
    if (f.hand)
      for (let i = -7; i < 7; i++) {
        const point = (k: number) => ({ x: f.hand!.x + k * 0.044, y: f.hand!.y + 0.002 * k * k })
        strip(point(i), point(i + 1), 0.052, 0.93, 1)
      }
    const b = r.world.drops.find((v) => v.id === r.selectedObject)
    if (b)
      for (let k = 0; k < 4; k++)
        for (let j = 0; j < 6; j++) {
          const at = (v: number) => ({
            x: b.x + (b.radius + 0.054) * Math.cos(k * Math.PI * 0.5 + v * 0.13),
            y: b.y + (b.radius + 0.054) * Math.sin(k * Math.PI * 0.5 + v * 0.13),
          })
          strip(at(j), at(j + 1), 0.018, 0.93, 1)
        }
    this.mesh.visible = this.n > 0
    this.mesh.geometry.setDrawRange(0, this.n)
    if (this.n) this.position.needsUpdate = this.tint.needsUpdate = true
  }
}
