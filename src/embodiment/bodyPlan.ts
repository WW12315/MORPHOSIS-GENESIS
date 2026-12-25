import { spineCount, limit, lerp } from '../runtime/types'
// A suspended, swept rail with an exposed waist. Drive all sockets, CPU positions
// and vertex transforms from the very same sampled rest curve, including its normals.
function design(t: number) {
  const a = 6.12 * t - 0.63
  return {
    x: -0.23 - 0.92 * Math.sin(a) + 0.44 * Math.cos(t * Math.PI),
    y: 2.26 - 4.67 * t + 0.13 * Math.sin(t * 6.28),
    z: 0.42 * Math.cos(t * 6.1 + 0.36) - 0.18 * Math.sin(t * 10),
    angle:
      Math.atan2(5.63 * Math.cos(a) + 1.382 * Math.sin(t * Math.PI), 4.67 - 0.8164 * Math.cos(t * 6.28)) -
      Math.PI,
  }
}
export const rail = Array.from({ length: spineCount }, (_, i) => design(i / (spineCount - 1)))
export function restAt(t: number) {
  const k = limit(t) * (spineCount - 1),
    i = Math.min(spineCount - 2, Math.floor(k)),
    a = rail[i],
    b = rail[i + 1],
    u = k - i
  return {
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    z: lerp(a.z, b.z, u),
    angle: lerp(a.angle, b.angle, u),
  }
}
export const normalAngle = (t: number) => restAt(t).angle
export function centerline(t: number) {
  const { x, y, z } = restAt(t)
  return { x, y, z }
}
