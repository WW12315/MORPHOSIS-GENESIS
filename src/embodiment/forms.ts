import { type FormName, type JointDefinition, TAU } from '../runtime/types'
export const forms: FormName[] = ['原生', '防御', '绽放', '游弋', '解构', '共振', '休眠']
// Axial shortening and changes in the centre line are independent of the hinges.
export const configurations: Record<FormName, number[]> = {
  原生: [0, 0, 0, 0.62, 1],
  防御: [-0.19, -0.3, -0.17, 0.88, 1.08],
  绽放: [0.89, 0.91, 1.07, 0.85, 0.715],
  游弋: [0.1, 0.28, 0.17, 0.17, 0.86],
  解构: [0.58, 0.69, 0.85, 0.79, 0.63],
  共振: [0.44, 1.13, 1.06, 0.84, 0.88],
  休眠: [-0.23, -0.42, -0.24, 0.32, 0.84],
}
export function formAngle(j: JointDefinition, f: FormName) {
  const k = j.organ === 'gill' ? 1 : j.organ === 'vane' ? 2 : 0
  const fan = f === '绽放' ? 0.16 * Math.sin(24 * j.t) : f === '解构' ? 0.22 * Math.cos(j.id * 5.7) : 0
  return configurations[f][k] + fan
}
import { centerline } from './bodyPlan'
export { centerline }
export function displacement(f: FormName, t: number, time: number) {
  const p = centerline(t),
    x = p.x * 0.52,
    y = p.y * 0.5,
    q = t * TAU
  switch (f) {
    case '防御':
      return { x: -0.87 * x, y: -0.87 * y, z: 0.22 * Math.sin(q * 2), w: 0.16 }
    case '绽放':
      return { x: 0.32 * x, y: 0.32 * y, z: 0.41 * Math.sin(q * 3), w: 0.23 * Math.sin(4 * q) }
    case '游弋': {
      const p = centerline(t)
      return {
        x: (0.5 - t) * 5.75 - p.x,
        y: 0.58 * Math.sin(q * 1.07 - time * 1.35) - p.y,
        z: 0.49 * Math.cos(q * 1.07 - time * 1.35) - p.z,
        w: 0.4 * Math.cos(q),
      }
    }
    case '解构':
      return { x: 0.32 * x, y: 0.38 * y, z: 0.62 * Math.sin(q * 2), w: 0.8 * Math.sin(q * 3) }
    case '共振':
      return {
        x: 0.23 * x,
        y: -0.47 * y,
        z: 0.45 * Math.sin(q * 4 - time * 2),
        w: 0.56 * Math.sin(q * 3 - time * 1.3),
      }
    case '休眠':
      return { x: -1.23 * x, y: -1.23 * y, z: (t - 0.5) * 1.47, w: -0.43 }
    default:
      return { x: 0, y: 0, z: 0, w: 0 }
  }
}
