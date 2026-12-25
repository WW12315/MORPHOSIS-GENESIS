import * as T from 'three'
import { type BodyFrame, type JointDefinition, driveWidth, spineCount, limit } from '../runtime/types'
import { centerline, rail, normalAngle } from '../embodiment/bodyPlan'
const rest = Array.from({ length: spineCount }, (_, i) => centerline(i / (spineCount - 1)))
const texture = (n: number) => {
  const t = new T.DataTexture(new Float32Array(n * 4), n, 1, T.RGBAFormat, T.FloatType)
  t.magFilter = t.minFilter = T.NearestFilter
  t.needsUpdate = true
  return t
}
export class Kinetics {
  readonly restRail = texture(spineCount)
  constructor() {
    const row = this.restRail.image.data as Float32Array
    rail.forEach((p, i) => row.set([p.x, p.y, p.z, p.angle], 4 * i))
    this.restRail.needsUpdate = true
  }
  readonly jointState = texture(driveWidth)
  readonly spineState = texture(spineCount)
  readonly orientation = texture(spineCount)
  private anchorTemp = new T.Vector3()
  readonly uniforms = {
    restRail: { value: this.restRail },
    orientation: { value: this.orientation },
    jointState: { value: this.jointState },
    spineState: { value: this.spineState },
    cut: { value: 0 },
    highlight: { value: 0 },
    keyLamp: { value: new T.Vector3(-0.53, 0.86, 0.57) },
  }
  private enabled = false
  upload(data?: BodyFrame, highlight = 0) {
    if (!data && !this.enabled) return
    const joint = this.jointState.image.data as Float32Array,
      curve = this.spineState.image.data as Float32Array
    if (data) {
      joint.set(data.drive)
      curve.set(data.offsets)
    } else {
      joint.fill(0)
      curve.fill(0)
    }
    // Transport cross sections instead of shearing them as the ring uncoils.
    const o = this.orientation.image.data as Float32Array
    for (let k = 0; k < spineCount; k++) {
      const i = Math.max(k - 1, 0),
        j = Math.min(k + 1, spineCount - 1),
        a = rest[i],
        b = rest[j]
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        x = dx + curve[j * 4] - curve[i * 4],
        y = dy + curve[j * 4 + 1] - curve[i * 4 + 1],
        z = dz + curve[j * 4 + 2] - curve[i * 4 + 2]
      const yaw = Math.atan2(y, x) - Math.atan2(dy, dx),
        pitch = Math.atan2(z, Math.hypot(x, y)) - Math.atan2(dz, Math.hypot(dx, dy))
      o[4 * k] = Math.cos(yaw)
      o[4 * k + 1] = Math.sin(yaw)
      o[4 * k + 2] = pitch
      o[4 * k + 3] = curve[4 * k + 3]
    }
    this.orientation.needsUpdate = true
    this.enabled = !!data
    this.jointState.needsUpdate = this.spineState.needsUpdate = true
    this.uniforms.cut.value = data?.cut ?? 0
    this.uniforms.highlight.value = highlight
    const l = data?.lamp
    this.uniforms.keyLamp.value.set(l?.x ?? -0.53, l?.y ?? 0.86, l?.z ?? 0.57)
  }
  shift(p: T.Vector3, t: number) {
    const row = limit(t) * (spineCount - 1),
      i = 4 * Math.floor(row),
      d = this.spineState.image.data!,
      u = row % 1
    const at = (k: number) => d[i + k] * (1 - u) + d[Math.min(i + 4, 4 * (spineCount - 1)) + k] * u
    p.x += at(0)
    p.y += at(1)
    p.z += at(2)
    return p
  }
  anchor(j: JointDefinition) {
    const pos = this.anchorTemp.set(j.x, j.y, j.z),
      r = this.jointState.image.data![4 * j.id + 1],
      q = Math.hypot(j.x, j.y) || 1
    pos.x += (r * j.x) / q
    pos.y += (r * j.y) / q
    pos.z += 0.34 * r
    const row = limit(j.t) * (spineCount - 1),
      i = 4 * Math.floor(row),
      d = this.orientation.image.data!,
      u = row % 1
    const at = (k: number) => d[i + k] * (1 - u) + d[Math.min(i + 4, 4 * (spineCount - 1)) + k] * u
    const p = centerline(j.t),
      a = normalAngle(j.t),
      c = Math.cos(a),
      s = Math.sin(a),
      x = pos.x - p.x,
      y = pos.y - p.y,
      z = pos.z - p.z
    const ca = Math.cos(at(3)),
      sa = Math.sin(at(3)),
      cp = Math.cos(at(2)),
      sp = Math.sin(at(2)),
      yaw = a + Math.atan2(at(1), at(0))
    const radial = x * c + y * s,
      normal = ca * radial + sa * z,
      depth = -sa * radial + ca * z,
      tangent = y * c - x * s,
      right = cp * tangent - sp * depth
    pos.set(
      p.x + normal * Math.cos(yaw) - right * Math.sin(yaw),
      p.y + normal * Math.sin(yaw) + right * Math.cos(yaw),
      p.z + sp * tangent + cp * depth,
    )
    return this.shift(pos, j.t)
  }
  dispose() {
    this.restRail.dispose()
    this.orientation.dispose()
    this.jointState.dispose()
    this.spineState.dispose()
  }
}
