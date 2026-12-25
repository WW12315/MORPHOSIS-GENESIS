import { follow, limit, type XY } from '../runtime/types'
export class Observation {
  focus?: XY
  zoom = 1
  dx = 0
  dy = 0
  cut = false
  radius = 0
  angle = 0
  pitch = 0
  toggle(p?: XY) {
    this.focus = this.focus ? undefined : p
  }
  reset() {
    this.focus = undefined
    this.angle = this.pitch = 0
    this.cut = false
  }
  step(dt: number, instant = false) {
    const k = instant ? 1 : limit(1 - Math.exp(-7 * dt))
    this.zoom += ((this.focus ? 1.84 : 1) - this.zoom) * k
    this.dx += (-(this.focus?.x ?? 0) * 1.62 - this.dx) * k
    this.dy += (-(this.focus?.y ?? 0) * 1.62 - this.dy) * k
    this.radius = follow(this.radius, this.cut ? 0.74 : 0, 14, dt)
  }
}
