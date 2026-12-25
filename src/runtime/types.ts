import type { Motion } from '../symbiosis/learning'
import type { WorldState } from '../adaptation/world'
import type { Growth } from '../genesis/growth'
import type { Sculpture } from '../genesis/creation'
import type { PeerState } from '../genesis/peer'

export type XY = { x: number; y: number }
export type XYZ = XY & { z: number }
export type Drawing = Extract<Motion, { kind: 'draw' }>
export type OrganKind = 'shell' | 'shield' | 'gill' | 'vane'
export type Organ = OrganKind | 'all' | 'spine' | 'core' | 'filament' | 'body'
export type Side = 'both' | 'left' | 'right' | 'top' | 'bottom' | 'here' | 'next'
export type JointDefinition = XYZ & { id: number; organ: OrganKind; t: number; min: number; max: number }
export type Pick = { category: number; joint: number }
export type Selection = { organ: Organ; side: Side; ids?: number[] }
export type FormName = '原生' | '防御' | '绽放' | '游弋' | '解构' | '共振' | '休眠'
export type Tool =
  | 'hand'
  | 'orbit'
  | 'draw'
  | 'wire'
  | 'membrane'
  | 'rail'
  | 'field'
  | 'barrier'
  | 'gravity'
  | 'magnet'
  | 'light'
  | 'shadow'
  | 'drop'
  | 'cut'
export type Pose = {
  angles: number[]
  spine: number[]
  rotation: number
  tilt: number
  zoom: number
  lift: number
  core: number
  filament: number
  yaw?: number
  form: FormName
  bend: number
  twist: number
  shift: number
}
export type Take = { name: string; frames: Pose[]; period: number }
export type BodyFrame = {
  drive: Float32Array
  offsets: Float32Array
  warmth: number
  core: number
  coreBias: XY
  coreFlux: number
  lamp: XYZ
  cut: number
  energy: number
  twist: number
}
export type Echo = {
  drive: Float32Array
  offsets: Float32Array
  turn: number
  lift: number
  zoom: number
  shift: number
  yaw: number
}
export type MimicKind = 'body' | 'dust' | 'probe' | 'watch'
// Borrowed, per-frame buffers. Neither the archive nor the camera owns these values.
export type MimicFrame = {
  kind?: MimicKind
  active: boolean
  listening: boolean
  progress: number
  confidence: number
  points: XY[]
  focus?: XY
  driven: boolean
  drive: Float32Array
  fading: boolean
  particles: Float32Array
  inkCount: number
  dustCount: number
}
export type RuntimeFrame = BodyFrame & {
  mimic?: MimicFrame
  still?: boolean
  resting?: boolean
  suspension?: number
  field?:import('../genesis/imprint').FieldFrame
  selectedObject?:number
  world: WorldState
  ghosts: Echo[]
  growth: Growth[]
  peer?: PeerState
  gift?: Sculpture
  bodyOffset: XY
  presentation: number
  scale: number
  yaw: number
  door: number
  shadow: number
  highlight: number
  peerLink?: XY
  orbit: number
  clock: number
  witness: boolean
}
export const emptySelection = (): Selection => ({ organ: 'shell', side: 'both' })
export const limit = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const unit = (x: number) => ((x = limit(x)), x * x * (3 - 2 * x))
export const follow = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
export const zero = (): XY => ({ x: 0, y: 0 })
export const TAU = 2 * Math.PI
export const spineCount = 81
export const driveWidth = 256
export function defineJoint(id: number, organ: OrganKind, p: XYZ, t: number): JointDefinition {
  const { x, y, z } = p
  return {
    id,
    organ,
    x,
    y,
    z,
    t,
    min: organ === 'gill' ? -0.54 : -0.29,
    max: organ === 'gill' ? 1.48 : organ === 'vane' ? 1.34 : 1.16,
  }
}


