import type { Pose, Echo } from '../runtime/types'
import type { WorldState } from './world'
import type { Growth } from '../genesis/growth'
import type { PeerState } from '../genesis/peer'
import type { Sculpture } from '../genesis/creation'
import type { Mission } from './goals'
import { limit } from '../runtime/types'
import type { Rig } from '../embodiment/rig'
import type { Guide } from '../embodiment/guide'
import type { Composer } from '../embodiment/composer'
import type { Events } from '../embodiment/events'
import type { Symbiosis } from '../symbiosis/session'
import type { LiveEcho } from '../runtime/director'
export type Continuation = {
  motor: ReturnType<Rig['dynamics']>
  gesture?: LiveEcho
  sequence: ReturnType<Guide['snapshot']>
  take: ReturnType<Composer['position']>
  playback: ReturnType<Symbiosis['playbackState']>
  event: Partial<Events>
  step: number
  speed: number
  manual: boolean
  stopped: boolean
  projection: boolean
  fixed: boolean
  opened: boolean
  randomTime: number
  autonomous?: boolean
}
export type Snapshot = {
  t: number
  continuation?: Continuation
  pose: Pose
  world: WorldState
  growth: Growth[]
  peer?: PeerState
  gift?: Sculpture
  mission?: Mission
  door: number
  echo: Echo
  energy: number
  tip: [number, number, number]
  base: [number, number, number, number, number, number, number, number, number]
}
export class Timeline {
  frames: Snapshot[] = []
  frozen = false
  ghosts = false
  position = 0
  private delta = 0
  branch = 0
  record(dt: number, read: () => Snapshot) {
    if (this.frozen) return
    this.delta += dt
    if (this.delta < 0.08 && this.frames.length) return
    this.delta %= 0.08
    this.frames.push(structuredClone(read()))
    if (this.frames.length > 160) this.frames.shift()
    this.position = this.frames.length - 1
  }
  freeze() {
    this.frozen = true
    this.position = Math.max(0, this.frames.length - 1)
    return this.current
  }
  get current() {
    return this.frames[this.position]
  }
  seek(index: number) {
    this.frozen = true
    this.position = limit(Math.round(index), 0, Math.max(0, this.frames.length - 1))
    return this.current
  }
  resume() {
    if (this.position < this.frames.length - 1) {
      this.frames.splice(this.position + 1)
      this.branch++
    }
    this.frozen = false
    this.delta = 0
  }
  clear() {
    this.frames = []
    this.position = 0
    this.frozen = false
    this.delta = 0
    this.ghosts = false
  }
  slices() {
    const out: Echo[] = []
    if (this.ghosts)
      for (let i = 1; i <= 4; i++) {
        const entry = this.frames[this.position - i * 7]
        if (entry) out.push(entry.echo)
      }
    return out
  }
}
