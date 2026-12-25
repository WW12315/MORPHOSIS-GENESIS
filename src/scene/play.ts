import * as T from 'three'
import { point } from './specimen'
import { filament } from './transforms'
import type { Frame } from '../state'
import studio from '../shaders/studio.glsl?raw'

// A drop pulled from the crescent. Two fine fibres take turns catching it.
export class Play {
  readonly group = new T.Group()
  private ball = new T.Mesh(
    new T.SphereGeometry(1, 40, 28),
    new T.ShaderMaterial({
      uniforms: { pulse: { value: 0 } },
      vertexShader: `varying vec3 n;varying vec3 w;void main(){n=normalMatrix*normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader:
        studio +
        `varying vec3 n;varying vec3 w;uniform float pulse;void main(){vec3 N=normalize(n);vec3 c=mercury(N,w,0.);c+=vec3(1.,.12,.04)*pulse*pow(1.-abs(N.z),1.2);gl_FragColor=vec4(c,1.);}`,
    }),
  )
  private hands = [filament(0.48, -1), filament(0.59, 1)]
  private start = new T.Vector3()
  private end = new T.Vector3()
  private trail = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xdf452d, transparent: true, opacity: 0.68, depthTest: false }),
  )
  private path = new T.BufferAttribute(new Float32Array(3 * 96), 3)
  constructor() {
    this.trail.geometry.setAttribute('position', this.path)
    this.trail.frustumCulled = false
    this.trail.renderOrder = 3
    this.group.add(this.ball, ...this.hands.map((h) => h.mesh), this.trail)
  }
  update(f: Frame, matrix: T.Matrix4, k: number, w: number, h: number) {
    this.ball.visible = f.toy > 0.002
    this.trail.visible = f.trail.length > 1
    if (this.trail.visible) {
      const count = Math.min(this.path.count, f.trail.length)
      for (let i = 0; i < count; i++) {
        const p = f.trail[i]
        this.path.setXYZ(i, (p.x - w * 0.5) / k, (h * 0.5 - p.y) / k, 2.25)
      }
      this.path.needsUpdate = true
      this.trail.geometry.setDrawRange(0, count)
    }
    const pos = this.ball.position.set((f.targetX - w * 0.5) / k, (h * 0.5 - f.targetY) / k, 2.13)
    const r = f.toy * 0.19 * (1 + 0.18 * f.impulse)
    this.ball.scale.set(r * (1 + 0.14 * Math.sin(f.time * 6)), r, r * 0.96)
    this.ball.material.uniforms.pulse.value = f.impulse
    for (let i = 0; i < 2; i++) {
      const root = this.start.copy(i === 0 ? left : right).applyMatrix4(matrix)
      this.end.copy(pos)
      this.end.x += r * (i === 0 ? -0.62 : 0.62)
      this.hands[i].update(f, root, this.end, f.toy * (0.86 + 0.14 * Math.sin(f.time * 3.1 + i * Math.PI)))
    }
  }
}
const left = point(0.037),
  right = point(0.965)
