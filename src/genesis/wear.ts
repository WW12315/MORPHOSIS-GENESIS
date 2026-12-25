import { type JointDefinition, limit } from '../runtime/types'
export function abrade(wear: number[], id: number, pressure: number) {
  if (id > 0 && id < wear.length) wear[id] = limit(wear[id] + 0.038 + 0.05 * limit(pressure))
}
export function maintain(wear: number[], joints: JointDefinition[], scan: number, dt: number) {
  for (const j of joints) if (Math.abs(j.t - scan) < 0.18) wear[j.id] = limit(wear[j.id] - dt * 0.66)
}
