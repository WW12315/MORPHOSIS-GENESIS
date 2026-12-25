import { limit } from './types'
import type { Ball } from '../adaptation/world'
import type { Mission } from '../adaptation/goals'
export type Outcome = '协作' | '独立承接' | '环境辅助' | '主动稳定' | '掉落' | '受扰动'
export type Report = {
  outcome: Outcome
  quality: number
  effort: number
  helped: boolean
  target: number
  gravity: number
}
// Evaluate a continuous support interval, never a single frame. After a hand leaves,
// wait for the inherited impulse to decay before counting independent seconds.
export class Episode {
  target = 0
  time = 0
  independent = 0
  helped = false
  lastHelp = -5
  effort = 0
  assisted = 0
  stable = 0
  private reported?: Outcome
  private unstable = 0
  reset(id = 0) {
    Object.assign(this, new Episode())
    this.target = id
    this.reported = undefined
  }
  observe(b: Ball, t: Mission, dt: number, gravity: number): Report | undefined {
    if (this.target !== b.id) this.reset(b.id)
    const a = b.load
    if (!a || dt <= 0) return
    this.time += dt
    const hand = a.user > 0.018,
      env = a.environment > 0.072
    if (hand) {
      this.helped = true
      this.lastHelp = this.time
    }
    const steady = !!t.attached && !b.lost && Math.hypot(b.vx, b.vy) < 0.47
    this.unstable = steady ? 0 : this.unstable + dt
    if (this.unstable > 0.6 && this.reported && this.reported !== '掉落' && this.reported !== '受扰动') {
      this.reported = undefined
      this.time = dt
      this.lastHelp = hand ? dt : -5
      this.effort = 0
    }
    this.effort += dt * a.active
    this.stable = steady ? this.stable + dt : 0
    const alone =
      steady &&
      gravity > 0.6 &&
      this.time - this.lastHelp > 0.65 &&
      !env &&
      a.body > 0.006 &&
      a.disturbance < 0.28
    this.independent = alone ? this.independent + dt : 0
    this.assisted = steady && hand ? this.assisted + dt : 0
    let outcome: Outcome | undefined
    if (this.independent > 0.85) outcome = '独立承接'
    else if (this.assisted > 0.62) outcome = '协作'
    else if (steady && env && this.stable > 0.95) outcome = '环境辅助'
    else if (
      this.stable > 2 &&
      !alone &&
      !hand &&
      !env &&
      this.time - this.lastHelp > 0.65 &&
      a.active > 0.015
    )
      outcome = '主动稳定'
    else if (!steady && ((b.lost && this.time > 1.45) || this.time > 6.5))
      outcome = a.disturbance > 0.3 ? '受扰动' : '掉落'
    if (!outcome || outcome === this.reported) return
    // One report per continuous load regime. A stable handover is a new regime,
    // but remains marked as helped for structural evaluation.
    if (outcome === '主动稳定' && this.reported === '独立承接') return
    this.reported = outcome
    const effort = this.effort / this.time,
      quality = limit(0.54 * this.independent + 0.42 / Math.max(1, this.time) - effort * 0.12)
    const report = { outcome, quality, effort, helped: this.helped, target: b.id, gravity }
    return report
  }
}
