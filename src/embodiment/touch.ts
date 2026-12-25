import { type XY, limit } from '../runtime/types'
export class Touch {
  pressure = 0
  held = 0
  anchor = 0
  start: XY = { x: 0, y: 0 }
  id = -1
  kind: 'joint' | 'body' | 'core' | 'filament' | 'object' | 'gift' | 'tool' | 'view' = 'joint'
  delta = { x: 0, y: 0 }
  last = { x: 0, y: 0 }
  moved = false
  vx = 0
  vy = 0
  begin(id: number, kind: Touch['kind'], p: XY, j = 0, angle = 0) {
    this.id = id
    this.kind = kind
    this.start = this.last = p
    this.held = j
    this.anchor = angle
    this.moved = false
    this.delta = { x: 0, y: 0 }
    this.vx = this.vy = 0
  }
  move(p: XY) {
    this.delta = { x: p.x - this.start.x, y: p.y - this.start.y }
    this.vx = limit((p.x - this.last.x) * 26, -3, 3)
    this.vy = limit((p.y - this.last.y) * 26, -3, 3)
    this.moved ||= Math.hypot(this.delta.x, this.delta.y) > 0.03
    this.last = p
  }
  angle(axis: XY) {
    const d = Math.hypot(axis.x, axis.y) || 1
    return this.anchor + ((this.delta.x * axis.x + this.delta.y * axis.y) / d) * 1.6 + 0.36 * this.delta.y
  }
  end() {
    this.id = -1
    this.held = 0
    this.pressure = 0
  }
}
