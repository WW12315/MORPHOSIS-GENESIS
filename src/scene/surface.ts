import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { clamp, PI, TAU } from '../state'
import {defineJoint, type OrganKind, type JointDefinition} from '../runtime/types'

export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export type Vec = Vector3
export const { sin, cos, sqrt, abs, pow } = Math
export const mat = {
  bone: 0,
  pearl: 1,
  chrome: 2,
  gun: 3,
  titanium: 4,
  rubber: 5,
  liquid: 6,
  nerve: 7,
  line: 8,
  insignia: 9,
  brushed: 10,
  glass: 11,
  wall: 12,
  edge: 13,
} as const
export type Offset = Vector3 | ((s: number) => Vector3)
export type Point = (s: number) => Vector3
export const origin = v()
export const unit = (s: number) => s
const half = () => 0.5
const widthAt = (r: number | ((t: number) => number), t: number) => (typeof r === 'function' ? r(t) : r)

// Store skin, travel on the spine, and the rest-to-exploded vector per vertex.
// All the small components of one assembly can then share a single GPU draw.
export class Geometry {
  category = 0
  // Zero means rigid. The plate, its fasteners and any trim share a single hinge.
  joint = 0
  jointIds: number[] = []
  pivots: number[] = [0, 0, 0, 0]
  joints: JointDefinition[] = []
  bindJoint(p: Vec, t: number, organ: OrganKind) {
    this.joint = this.pivots.length / 4
    if (this.joint > 255) throw new RangeError('Joint index exceeds the vertex attribute capacity')
    this.pivots.push(p.x, p.y, p.z, t)
    this.joints.push(defineJoint(this.joint,organ,p,t))
  }
  groups: number[] = []
  xyz: number[] = []
  attrib: number[] = []
  move: number[] = []
  indices: number[] = []
  vert(p: Vec, u: number, w: number, m: number, t: number, d: Vec, ao = 1) {
    this.groups.push(this.category)
    this.jointIds.push(this.joint)
    this.xyz.push(p.x, p.y, p.z)
    this.attrib.push(u, w, m, t)
    this.move.push(d.x, d.y, d.z, ao)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, d, b, c, d)
  }
  build() {
    const g = new BufferGeometry()
    for (const [name, data, n] of [
      ['position', this.xyz, 3],
      ['spec', this.attrib, 4],
      ['motion', this.move, 4],
    ] as const) {
      g.setAttribute(name, new BufferAttribute(new Float32Array(data), n))
    }
    g.setAttribute('category', new BufferAttribute(new Float32Array(this.groups), 1))
    g.setAttribute('joint', new BufferAttribute(new Uint8Array(this.jointIds), 1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  tube(
    path: Point,
    r: number | ((t: number) => number),
    m: number,
    N = 48,
    K = 9,
    travel: (s: number) => number = half,
    d: Offset = origin,
    occlusion = 1,
  ) {
    const start = this.xyz.length / 3
    let last: Vec | undefined
    for (let i = 0; i <= N; i++) {
      const s = i / N,
        t = travel(s),
        p = path(s),
        tangent = path(s + 0.00012)
          .sub(path(s - 0.00012))
          .normalize()
      if (tangent.lengthSq() < 0.01) tangent.set(1, 0, 0)
      if (!last) last = abs(tangent.z) < 0.95 ? v(0, 0, 1) : v(1, 0, 0)
      const b = tangent.clone().cross(last).normalize(),
        n = b.clone().cross(tangent).normalize()
      last = n
      const R = widthAt(r, s),
        delta = typeof d === 'function' ? d(s) : d
      for (let j = 0; j < K; j++) {
        const a = (TAU * j) / K
        this.vert(
          p
            .clone()
            .addScaledVector(n, R * cos(a))
            .addScaledVector(b, R * sin(a)),
          s,
          j / K,
          m,
          t,
          delta,
          occlusion,
        )
        if (i) {
          const k = start + (i - 1) * K,
            h = (j + 1) % K
          this.quad(k + j, k + h, k + K + h, k + K + j)
        }
      }
    }
  }
  sphere(p: Vec, axis: Vec, r: number, depth: number, m: number, t = 0.5, d = origin, K = 12, N = 8) {
    const normal = axis.clone().normalize(),
      a = v()
        .crossVectors(normal, Math.abs(normal.z) < 0.9 ? v(0, 0, 1) : v(1, 0, 0))
        .normalize(),
      b = normal.clone().cross(a)
    const start = this.xyz.length / 3
    for (let i = 0; i <= N; i++) {
      const angle = PI * (i / N - 0.5),
        size = r * cos(angle),
        c = p.clone().addScaledVector(normal, depth * sin(angle))
      for (let j = 0; j < K; j++) {
        const u = (TAU * j) / K
        this.vert(
          c
            .clone()
            .addScaledVector(a, size * cos(u))
            .addScaledVector(b, size * sin(u)),
          i / N,
          j / K,
          m,
          t,
          d,
        )
        if (i) {
          const k = start + (i - 1) * K,
            h = (j + 1) % K
          this.quad(k + j, k + h, k + K + h, k + K + j)
        }
      }
    }
  }
  // A two-sided curved lamina. Close the hem with three tight rings to catch the strip lights.
  panel(
    surface: (u: number, w: number, h: number) => Vec,
    thickness: number,
    m: number,
    t: (u: number, w: number) => number,
    d: Offset,
    N = 14,
    K = 18,
    bevel = 0.017,
    ao = 1,
  ) {
    const start = this.xyz.length / 3
    const arr = (count: number) => [
      0,
      0.015,
      ...Array.from({ length: count - 1 }, (_, i) => 0.028 + (0.944 * (i + 1)) / count),
      0.985,
      1,
    ]
    const us = arr(N),
      ws = arr(K),
      L = ws.length,
      sz = us.length * L
    for (let side = 0; side < 2; side++)
      for (let i = 0; i < us.length; i++)
        for (let j = 0; j < ws.length; j++) {
          let u = us[i],
            w = ws[j]
          const edge = Math.min(u, w, 1 - u, 1 - w)
          const h = (side ? -0.95 : 0) * thickness + (side ? 1 : -1) * bevel * pow(1 - clamp(edge / 0.029), 2)
          u += (0.5 - u) * 0.022 * pow(abs(2 * w - 1), 8)
          w += (0.5 - w) * 0.024 * pow(abs(2 * u - 1), 8)
          const a = surface(u, w, h),
            delta = typeof d === 'function' ? d(u) : d
          this.vert(a, u, w, m, t(u, w), delta, side ? ao * 0.72 : ao)
          const k = start + side * sz + i * L + j
          if (i && j) this.quad(k - L - 1, k - 1, k, k - L)
          if (!side) {
            if ((!i || i === us.length - 1) && j) this.quad(k - 1, k, k + sz, k - 1 + sz)
            if ((!j || j === L - 1) && i) this.quad(k - L, k, k + sz, k - L + sz)
          }
        }
  }
}
