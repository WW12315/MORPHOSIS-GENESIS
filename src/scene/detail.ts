import * as T from 'three'
import studio from '../shaders/studio.glsl?raw'
import { type XY, type XYZ, limit, TAU } from '../runtime/types'
const shader = `varying vec3 n;varying vec3 w; void main(){n=normalMatrix*normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`
export function metal(tone = 0, opacity = 1) {
  return new T.ShaderMaterial({
    uniforms: { tint: { value: tone }, alpha: { value: opacity }, signal: { value: 0 } },
    vertexShader: shader,
    side: T.DoubleSide,
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    fragmentShader:
      studio +
      `varying vec3 n; varying vec3 w; uniform float tint,alpha,signal;
  void main(){vec3 N=normalize(n);if(N.z<0.)N=-N;vec3 c=mercury(N,w,0.);
  float lit=max(0.,dot(N,normalize(vec3(-.53,.86,.57))));
  float edge=pow(1.-abs(N.z),2.5);
  if(tint>.5)c=mix(c,vec3(.55+.38*lit+.1*N.z)+.14*edge,.87);
  if(tint<-.5)c*=.38;
  c+=vec3(.94,.082,.011)*signal*(.23+edge*.84);
  gl_FragColor=vec4(c,alpha);}`,
  })
}
export function disposeTree(o: T.Object3D) {
  o.traverse((m) => {
    if (m instanceof T.Mesh || m instanceof T.Line || m instanceof T.Points) {
      m.geometry.dispose()
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose()
    }
  })
}
export const vec = (p: XY, z = 0) => new T.Vector3(p.x, p.y, 'z' in p ? (p as XYZ).z : z)
// Reuse tube buffers. A parallel-transport frame avoids a twist at near-vertical tangents.
export class Cable {
  private g = new T.BufferGeometry()
  private p: T.BufferAttribute
  private n: T.BufferAttribute
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private path: T.Vector3[] = []
  private side = new T.Vector3()
  private up = new T.Vector3()
  private tangent = new T.Vector3()
  readonly capacity: number
  readonly sides: number
  constructor(capacity = 84, sides = 7, tone = 0, opacity = 1) {
    this.capacity = capacity
    this.sides = sides
    this.p = new T.BufferAttribute(new Float32Array(capacity * sides * 3), 3)
    this.n = new T.BufferAttribute(new Float32Array(capacity * sides * 3), 3)
    this.g.setAttribute('position', this.p)
    this.g.setAttribute('normal', this.n)
    const ix: number[] = []
    for (let i = 1; i < capacity; i++)
      for (let j = 0; j < sides; j++) {
        const a = (i - 1) * sides + j,
          b = (i - 1) * sides + ((j + 1) % sides)
        ix.push(a, b, b + sides, a, b + sides, a + sides)
      }
    this.g.setIndex(ix)
    this.mesh = new T.Mesh(this.g, metal(tone, opacity))
    this.mesh.frustumCulled = false
  }
  set(points: XY[], width: number, z = 0, signal = 0, taper = 0) {
    const n = Math.min(this.capacity, points.length)
    this.mesh.visible = n >= 2 && width > 0.0001
    if (!this.mesh.visible) return
    const v = this.path,
      side = this.side.set(0, 0, 1),
      up = this.up,
      d = this.tangent
    for (let i = 0; i < n; i++) {
      const p = points[i]
      ;(v[i] ??= new T.Vector3()).set(p.x, p.y, 'z' in p ? (p as XYZ).z : z)
    }
    for (let i = 0; i < n; i++) {
      d.subVectors(v[Math.min(i + 1, n - 1)], v[Math.max(0, i - 1)]).normalize()
      if (d.lengthSq() < 0.5) d.set(1, 0, 0)
      if (Math.abs(side.dot(d)) > 0.996) side.set(0, 1, 0)
      up.crossVectors(d, side).normalize()
      side.crossVectors(up, d).normalize()
      const r = width * (1 - (taper * i) / (n - 1))
      for (let j = 0; j < this.sides; j++) {
        const a = (TAU * j) / this.sides,
          b = Math.cos(a),
          c = Math.sin(a),
          x = side.x * b + up.x * c,
          y = side.y * b + up.y * c,
          w = side.z * b + up.z * c
        this.n.setXYZ(i * this.sides + j, x, y, w)
        this.p.setXYZ(i * this.sides + j, v[i].x + x * r, v[i].y + y * r, v[i].z + w * r)
      }
    }
    this.n.needsUpdate = this.p.needsUpdate = true
    this.g.setDrawRange(0, (n - 1) * this.sides * 6)
    this.mesh.material.uniforms.signal.value = limit(signal)
  }
}
export function polyline(points: XYZ[], r: number, tone = 0, closed = false) {
  const path = new T.CatmullRomCurve3(
    points.map((p) => vec(p)),
    closed,
  )
  return new T.Mesh(new T.TubeGeometry(path, Math.max(24, points.length * 2), r, 9, closed), metal(tone))
}
export function shellPart(x: number, y: number, z: number, tone = 1) {
  return new T.Mesh(new T.SphereGeometry(1, 24, 14).scale(x, y, z), metal(tone))
}
