import { follow } from '../runtime/types'
export class Narrative {
  opened = false
  door = 0
  seen = 0
  private previous = false
  tick(dt: number, serial: number, phase: number) {
    const auto = phase === 4 || (serial > 0 && serial % 7 === 5)
    this.door = follow(this.door, this.opened || auto ? 1 : 0, 0.93, dt)
    if (this.door > 0.91 && !this.previous) {
      this.seen++
      this.previous = true
    }
    if (this.door < 0.05) this.previous = false
  }
}
