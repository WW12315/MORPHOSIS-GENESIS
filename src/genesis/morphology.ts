import { limit } from '../runtime/types'
import type { Report } from '../runtime/episode'
export type Adaptation = { span: number; tendon: number; reach: number }
export const foundation = (): Adaptation => ({ span: 0, tendon: 0, reach: 0 })
const keys = ['span', 'reach', 'tendon'] as const
export type Axis = (typeof keys)[number]
type Trial = {
  axis: Axis
  candidate: Adaptation
  reference: number
  gravity: number
  trials: number
  sum: number
}
// Candidate changes are never archived. Compare unassisted outcomes under similar load.
export class Morphology {
  trial?: Trial
  private samples: Report[] = []
  private rejected: Axis | undefined
  reset() {
    this.samples = []
    this.trial = undefined
    this.rejected = undefined
  }
  consider(e: Report, stable: Adaptation, material: number) {
    if (e.helped || !['掉落', '独立承接'].includes(e.outcome) || e.gravity < 0.6) return
    const score = e.outcome === '掉落' ? 0 : e.quality
    const t = this.trial
    if (t) {
      if (Math.abs(e.gravity - t.gravity) > 0.65 || material < 12) {
        this.trial = undefined
        return '回退'
      }
      t.sum += score
      if (++t.trials < 2) return
      const ok = t.sum / t.trials > t.reference + 0.035
      if (ok) Object.assign(stable, t.candidate)
      this.rejected = ok ? undefined : t.axis
      this.trial = undefined
      return ok ? '保留' : '回退'
    }
    this.samples = this.samples.filter((x) => Math.abs(x.gravity - e.gravity) < 0.65).slice(-3)
    this.samples.push(e)
    if (this.samples.length < 3 || material < 12) return
    const fail = this.samples.filter((x) => x.outcome === '掉落').length
    const load = this.samples.reduce((a, x) => a + x.effort, 0) / this.samples.length
    if (!fail && load < 0.16) return
    const reference =
      this.samples.reduce((a, x) => a + (x.outcome === '掉落' ? 0 : x.quality), 0) / this.samples.length
    const scores = { span: fail * 0.31 + load, reach: fail * 0.4, tendon: load * 3 }
    const candidates = keys
      .map((axis) => ({ axis, score: scores[axis] - stable[axis] - (axis === this.rejected ? 1 : 0) }))
      .filter((x) => stable[x.axis] < 0.96)
    const best = candidates.sort((a, b) => b.score - a.score)[0]
    if (!best) return
    const axis = best.axis,
      candidate = { ...stable, [axis]: limit(stable[axis] + Math.min(0.23, material * 0.004)) }
    if (Object.values(candidate).reduce((a, b) => a + b, 0) * 9 > material) return
    this.trial = { axis, gravity: e.gravity, reference, candidate, trials: 0, sum: 0 }
    this.samples = []
    return '试探'
  }
}
