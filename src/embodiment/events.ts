import { type Perform } from './rig'
import { type FormName, limit, unit, TAU } from '../runtime/types'
export const events = ['拆解', '液滴', '排练', '邀请', '校准', '修复', '蜕变', '赠礼'] as const
export type EventName = (typeof events)[number]
const durations = [16, 17, 18, 15, 14, 18, 21, 22]
export class Events {
  name?: EventName
  elapsed = 0
  next = 12
  serial = 0
  cycle = 0
  spot = 0
  answer = 0
  target: number[] = []
  wait = 0
  manual = false
  stamp = 0
  start(name: EventName, manual = true) {
    this.name = name
    this.elapsed = 0
    this.stamp++
    this.manual = manual
    this.serial++
    this.spot = 0
    this.answer = 0
    this.target = [1, 22, 38, 12].slice(0, 3 + (this.cycle % 2))
    this.wait = 0
  }
  cancel() {
    this.name = undefined
    this.next = 16 + (this.serial % 3) * 6
    this.elapsed = 0
  }
  touch(id: number) {
    if (this.name !== '邀请' || this.elapsed < 5) return false
    if (id === this.target[this.answer]) this.answer++
    else this.answer = 0
    if (this.answer >= this.target.length) {
      this.cycle++
      this.start('邀请')
      return true
    }
    return false
  }
  update(
    dt: number,
    enabled: boolean,
    quiet: boolean,
    known: boolean,
    ready: boolean,
    curiosity: number,
  ): Perform | undefined {
    // Explicit demonstrations only. Agency composes spontaneous motion.
    if (!this.name) return
    if (!enabled) return
    const ix = events.indexOf(this.name!),
      duration = durations[ix]
    this.elapsed += dt
    const t = this.elapsed,
      u = t / duration,
      w = unit((u - 0.05) * 3.8) * unit((1 - u) * 4)
    if (u >= 1) {
      this.cancel()
      return
    }
    const form: FormName = (
      ['解构', '绽放', '共振', '原生', '游弋', '绽放', u < 0.43 ? '休眠' : '绽放', '绽放'] as FormName[]
    )[ix]
    const pulse = ix === 3 ? 0 : w * (0.5 + 0.5 * Math.sin(t * 3)),
      scan = limit((t - 1) / (duration - 3))
    if (ix === 3)
      this.spot =
        t < 5 ? this.target[Math.floor(t / 0.84) % this.target.length] : (this.target[this.answer] ?? 0)
    return {
      form,
      weight: w,
      roll: ix === 0 ? w * (0.22 + u * 1.16) : w * 0.38 * Math.sin(TAU * u),
      pulse,
      scan,
    }
  }
}
