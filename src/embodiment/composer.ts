import { type Pose, type Take, lerp, limit } from '../runtime/types'
import type { Rig } from './rig'

type PlaybackOptions = {
  rate?: number
  over?: number
  repeat?: number
  reverse?: boolean
  keepRotation?: boolean
}
type Playhead = {
  item: Take
  position: number
  period: number
  rate?: number
  remaining: number
  reverse: boolean
  keepRotation: boolean
}

export function interpolate(a: Pose, b: Pose, u: number): Pose {
  const out = {
    ...b,
    yaw: lerp(a.yaw ?? 0, b.yaw ?? 0, u),
    angles: a.angles.map((v, i) => lerp(v, b.angles[i], u)),
    spine: a.spine.map((v, i) => lerp(v, b.spine[i], u)),
  }
  for (const k of [
    'rotation',
    'tilt',
    'zoom',
    'lift',
    'core',
    'filament',
    'bend',
    'twist',
    'shift',
  ] as const)
    out[k] = lerp(a[k], b[k], u)
  return out
}
export class Composer {
  history: Pose[] = []
  private tape?: Take
  private elapsed = 0
  private playhead?: Playhead
  get recording() {
    return !!this.tape
  }
  get playing() {
    return !!this.playhead
  }
  get full() {
    return this.tape?.frames.length === 120
  }
  position() {
    if (!this.playhead) return
    const { item, ...cursor } = this.playhead
    return { name: item.name, ...cursor }
  }
  seek(index: ReturnType<Composer['position']>, library: Take[]) {
    this.stop()
    if (!index) return
    const { name, ...cursor } = index
    const item = library.find((a) => a.name === name)
    if (item) this.playhead = { item, ...cursor }
  }
  push(pose: Pose) {
    this.history.push(pose)
    if (this.history.length > 24) this.history.shift()
  }
  undo() {
    this.playhead = undefined
    return this.history.pop()
  }
  record(name: string, p: Pose) {
    this.tape = { name, frames: [p], period: 0.1 }
    this.elapsed = 0
  }
  finish() {
    const t = this.tape
    this.tape = undefined
    return t
  }
  play(item: Take, options: PlaybackOptions = {}) {
    const { rate, over, repeat = 1, reverse = false, keepRotation = false } = options
    const end = item.frames.length - 1
    this.playhead = {
      item,
      position: reverse ? end : 0,
      period: over && end > 0 ? over / (end * repeat) : item.period,
      rate: over ? 1 : rate,
      remaining: repeat,
      reverse,
      keepRotation,
    }
  }
  adjustTempo(factor: number, speed: number) {
    const head = this.playhead
    if (!head) return
    head.rate = limit((head.rate ?? speed) * factor, 0.28, 2.4)
    return head.rate
  }
  reverse() {
    if (this.playhead) this.playhead.reverse = !this.playhead.reverse
  }
  stop() {
    this.playhead = undefined
  }
  apply(dt: number, rig: Rig, speed: number) {
    if (!this.tape && !this.playhead) return
    // tick may finish the recording's last frame. That frame still owns the same channels.
    const keepRotation = this.playhead?.keepRotation
    const frame = this.tick(dt, () => rig.snapshot(), speed)
    if (frame) rig.restore(frame, true, keepRotation)
  }
  tick(dt: number, pose: () => Pose, speed: number) {
    if (this.tape && this.tape.frames.length < 120) {
      this.elapsed += dt
      if (this.elapsed >= this.tape.period) {
        this.elapsed -= this.tape.period
        this.tape.frames.push(pose())
      }
    }
    const p = this.playhead
    if (!p) return
    const { frames } = p.item
    const end = frames.length - 1
    if (end <= 0) {
      this.stop()
      return frames[0]
    }
    // Advance along the playback direction. Carry excess time across loop boundaries.
    const fromStart = p.reverse ? end - p.position : p.position
    const progress = fromStart + (dt * (p.rate ?? speed)) / p.period
    const loops = Math.floor((progress + 1e-9) / end)
    if (loops >= p.remaining) {
      this.stop()
      return frames[p.reverse ? 0 : end]
    }
    p.remaining -= loops
    const local = Math.max(0, progress - loops * end)
    p.position = p.reverse ? end - local : local
    if (p.position >= end) return frames[end]
    const i = Math.floor(p.position)
    return interpolate(frames[i], frames[i + 1], p.position - i)
  }
}
