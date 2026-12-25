import {
  type JointDefinition,
  type Pose,
  type FormName,
  type Selection,
  type XY,
  type Organ,
  limit,
  follow,
  spineCount,
  driveWidth,
  TAU,
  lerp,
  unit,
} from '../runtime/types'
import { normalAngle } from './bodyPlan'
import { foundation } from '../genesis/morphology'
import { configurations, displacement, formAngle } from './forms'
import { type Signal, sample, wave } from './motion'
export type EchoSource = { score: Signal[]; u: number; amount: number; target: Organ; reverse: number }
export type Perform = {
  form?: FormName
  weight: number
  roll: number
  pulse: number
  scan: number
  hold?: boolean
}
export type Stimulus = {
  time: number
  speed: number
  level: number
  pitch: number
  breeze: XY
  gesture?: EchoSource
  performance?: Perform
  reduced: boolean
  bias: number
  wear: number[]
  locked: boolean
}
export const matches = (organ: Organ, j: JointDefinition) =>
  organ === 'all' || organ === j.organ || (organ === 'shell' && j.organ === 'shield')

type Travel = { start: number; target: number; elapsed: number; duration: number }
const radiansPerSecond = 1.3

// Advance on the simulation clock, not on wall time: pause, seek and slow motion stay coherent.
function advanceTravel(plan: Travel, dt: number) {
  plan.elapsed += dt
  if (plan.elapsed + 1e-9 >= plan.duration) {
    plan.elapsed = plan.duration
    return plan.target
  }
  return lerp(plan.start, plan.target, unit(plan.elapsed / plan.duration))
}

export class Rig {
  readonly joints: JointDefinition[]
  readonly drive = new Float32Array(driveWidth * 4)
  readonly offsets = new Float32Array(spineCount * 4)
  readonly angles = new Float32Array(driveWidth)
  readonly velocities = new Float32Array(driveWidth)
  readonly target = new Float32Array(driveWidth)
  readonly weight = new Float32Array(driveWidth)
  readonly delay = new Float32Array(driveWidth)
  readonly vibration = new Float32Array(driveWidth)
  readonly extra = new Float32Array(driveWidth)
  readonly contact = new Float32Array(driveWidth)
  readonly direct = new Map<number, number>()
  readonly constrained = new Map<number, number>()
  readonly projected: (XY & { z?: number })[] = []
  readonly moving = new Set<number>()
  private frozenSpine?: number[]
  form: FormName = '原生'
  private angularVelocity = 0
  private readonly hingeTravel = new Map<number, Travel>()
  private rotationPlan?: Travel
  completedTurn?: number
  get turning() {
    return !!this.rotationPlan
  }
  get articulating() {
    return this.hingeTravel.size > 0
  }
  // Only commanded spins have their own tempo. Rule-driven spins use the body clock.
  spinRate?: number
  get spin() {
    return this.angularVelocity
  }
  set spin(value: number) {
    this.angularVelocity = value
    if (!value) {
      this.spinRate = undefined
      this.rotationPlan = undefined
      this.completedTurn = undefined
    }
  }
  yaw = 0
  facing = 0
  roll = 0
  tilt = 0
  zoom = 1
  lift = 0
  core = 0.62
  gravityLift = 0
  adaptation = foundation()
  filament = 0
  bend = 0
  twist = 0
  shift = 0
  rotate = 0
  pitch = 0
  scale = 1
  height = 0
  radius = 0
  reach = 0
  pan = 0
  impulse = 0
  tracking = false
  only?: Set<number>
  motor = 0
  direction = 1
  flux = 0
  constructor(joints: JointDefinition[]) {
    this.joints = joints
    for (const j of joints) this.projected[j.id] = { x: j.x, y: j.y }
  }
  startRotation(direction: number, rate: number, degrees?: number, seconds?: number) {
    const sign = direction || Math.sign(this.spin * this.direction) || this.direction
    this.spin = sign * this.direction * radiansPerSecond
    this.spinRate = rate
    this.completedTurn = undefined
    this.rotationPlan = undefined
    if (degrees === undefined && seconds === undefined) return

    // Start at the visible pose, not the old motor target, which can lead the display.
    const distance = degrees === undefined ? (seconds ?? 0) * radiansPerSecond * rate : (degrees * TAU) / 360
    this.roll = this.rotate
    this.rotationPlan = {
      start: this.rotate,
      target: this.rotate + sign * distance,
      elapsed: 0,
      duration: seconds ? seconds * rate : Math.max(0.32, distance / radiansPerSecond),
    }
  }
  reverseRotation() {
    this.spin *= -1
    const plan = this.rotationPlan
    if (!plan) return
    // Mirror only the untravelled part; never jump back to the original starting pose.
    plan.start = this.rotate
    plan.target = 2 * this.rotate - plan.target
    plan.duration -= plan.elapsed
    plan.elapsed = 0
  }
  private advanceRotation(dt: number, speed: number, offset: number, reduced: boolean) {
    const rate = this.spinRate ?? speed
    const plan = this.rotationPlan
    if (!plan) {
      this.roll += dt * this.spin * rate * this.direction
      this.rotate = reduced ? this.roll + offset : follow(this.rotate, this.roll + offset, 11, dt * rate)
      return
    }
    // The trajectory already eases both ends. A second spring would miss the endpoint.
    this.roll = this.rotate = advanceTravel(plan, dt * rate)
    if (plan.elapsed === plan.duration) {
      this.spin = 0
      this.completedTurn = ((plan.target - plan.start) * 360) / TAU
    }
  }
  select(s: Selection, hit = 0) {
    if (s.ids) return this.joints.filter((j) => s.ids!.includes(j.id))
    const list = this.joints.filter((j) => matches(s.organ, j))
    if (s.side === 'here') return list.filter((j) => j.id === hit)
    if (s.side === 'next') {
      const origin = this.joints.find((j) => j.id === hit)
      if (!origin) return []
      const neighbors = list
        .filter((j) => j.id !== hit)
        .sort((a, b) => Math.abs(a.t - origin.t) - Math.abs(b.t - origin.t))
      return neighbors.slice(0, 2)
    }
    return list.filter((j) => {
      const p = this.projected[j.id]
      return (
        s.side === 'both' ||
        (s.side === 'left'
          ? p.x < 0
          : s.side === 'right'
            ? p.x >= 0
            : s.side === 'top'
              ? p.y >= 0
              : p.y < 0)
      )
    })
  }
  settled(ids: number[]) {
    return ids.every(
      (id) =>
        !this.hingeTravel.has(id) &&
        this.delay[id] <= 0 &&
        Math.abs(this.angles[id] - this.target[id]) < 0.01 &&
        Math.abs(this.velocities[id]) < 0.06,
    )
  }
  set(
    ids: number[],
    value: number | ((current: number) => number),
    relative = false,
    order = 0,
    seconds?: number,
  ) {
    for (const id of ids) {
      const j = this.joints[id - 1]
      if (!j) continue
      const current = this.target[id]
      const next = typeof value === 'function' ? value(current) : (relative ? current : 0) + value
      this.target[id] = limit(next, j.min, j.max)
      this.delay[id] = order
        ? limit(0.5 + this.projected[id].x * 0.18 * order) * 1.8
        : Math.min(1, Math.abs(j.t - 0.36)) * 0.26
      if (seconds) {
        const startDelay = order ? (seconds * this.delay[id]) / 3 : 0
        this.delay[id] = 0
        this.hingeTravel.set(id, {
          start: this.angles[id],
          target: this.target[id],
          elapsed: -startDelay,
          duration: seconds - startDelay,
        })
      } else this.hingeTravel.delete(id)
      this.weight[id] = 1
      this.moving.delete(id)
    }
  }
  stopMotion() {
    this.spin = 0
    this.moving.clear()
    this.tracking = false
    this.flux = 0
    for (const j of this.joints) {
      if (this.hingeTravel.has(j.id) || this.delay[j.id] > 0 || this.weight[j.id])
        this.target[j.id] = this.angles[j.id]
    }
    this.delay.fill(0)
    this.velocities.fill(0)
    this.hingeTravel.clear()
  }
  shape(name: FormName) {
    this.hingeTravel.clear()
    this.form = name
    this.frozenSpine = undefined
    this.only = undefined
    this.moving.clear()
    this.spin = 0
    this.tracking = false
    this.core = configurations[name][3]
    this.zoom = configurations[name][4]
    this.bend = this.twist = this.filament = this.lift = this.shift = 0
    this.roll = this.tilt = this.yaw = 0
    for (const j of this.joints) {
      this.target[j.id] = formAngle(j, name)
      this.delay[j.id] = name === '原生' ? 0 : j.t * 0.52
      this.weight[j.id] = name === '原生' ? 0 : 1
    }
  }
  dynamics() {
    return {
      motor: this.motor,
      yaw: this.yaw,
      facing: this.facing,
      pins: [...this.constrained],
      direction: this.direction,
      spin: this.spin,
      spinRate: this.spinRate,
      rotationPlan: this.rotationPlan && { ...this.rotationPlan },
      completedTurn: this.completedTurn,
      travel: Array.from(this.hingeTravel, ([id, plan]) => [id, { ...plan }] as const),
      roll: this.roll,
      tilt: this.tilt,
      zoom: this.zoom,
      lift: this.lift,
      core: this.core,
      filament: this.filament,
      shift: this.shift,
      flux: this.flux,
      tracking: this.tracking,
      moving: [...this.moving],
      only: this.only ? [...this.only] : undefined,
      spine: this.frozenSpine,
      controls: [this.velocities, this.target, this.weight, this.delay, this.vibration, this.contact].map(
        (a) => a.subarray(0, this.joints.length + 1),
      ),
    }
  }
  reanimate(state: ReturnType<Rig['dynamics']>) {
    const { moving, only, spine, controls, pins, travel, rotationPlan, ...values } = state
    this.constrained.clear()
    for (const [id, angle] of pins) this.constrained.set(id, angle)
    Object.assign(this, values)
    this.rotationPlan = rotationPlan && { ...rotationPlan }
    this.hingeTravel.clear()
    for (const [id, plan] of travel) this.hingeTravel.set(id, { ...plan })
    this.moving.clear()
    moving.forEach((id) => this.moving.add(id))
    this.only = only ? new Set(only) : undefined
    this.frozenSpine = spine
    ;[this.velocities, this.target, this.weight, this.delay, this.vibration, this.contact].forEach((a, i) =>
      a.set(controls[i]),
    )
  }
  snapshot(): Pose {
    return {
      angles: Array.from(this.angles.slice(1, this.joints.length + 1)),
      spine: Array.from(this.offsets),
      rotation: this.rotate,
      yaw: this.facing,
      tilt: this.pitch,
      zoom: this.scale,
      lift: this.height,
      core: this.radius,
      filament: this.reach,
      form: this.form,
      bend: this.bend,
      twist: this.twist,
      shift: this.pan,
    }
  }
  restore(p: Pose, instant = false, keepRotation = false) {
    this.hingeTravel.clear()
    this.form = p.form
    if (!keepRotation) {
      this.spin = 0
      this.roll = p.rotation
    }
    this.yaw = p.yaw ?? 0
    this.tilt = p.tilt
    this.zoom = p.zoom
    this.lift = p.lift
    this.core = p.core
    this.filament = p.filament
    this.shift = p.shift
    this.bend = p.bend
    this.twist = p.twist
    this.moving.clear()
    this.tracking = false
    this.frozenSpine = p.spine.slice()
    this.flux = 0
    this.velocities.fill(0)
    this.weight.fill(1)
    this.delay.fill(0)
    this.vibration.fill(0)
    this.extra.fill(0)
    for (const j of this.joints) this.target[j.id] = limit(p.angles[j.id - 1] ?? 0, j.min, j.max)
    if (instant) {
      this.angles.set(this.target)
      this.offsets.set(p.spine)
      if (!keepRotation) this.rotate = this.roll
      this.facing = this.yaw
      this.pitch = this.tilt
      this.scale = this.zoom
      this.height = this.lift
      this.radius = this.core
      this.reach = this.filament
      this.pan = this.shift
    }
  }
  unlockSpine() {
    this.frozenSpine = undefined
  }
  advance(dt: number, s: Stimulus) {
    if (s.locked) return
    const { performance: event, gesture: g, time, reduced } = s,
      w = event?.weight ?? 0
    const form = event?.form,
      tr = g?.target,
      main = tr === 'all' || tr === 'body',
      spine = main || tr === 'spine'
    const head = g ? sample(g.score, g.u) : undefined,
      amt = g?.amount ?? 0,
      moving = s.locked ? 0 : 1
    const blend = (a: number, b: number, k = 7, rate = s.speed) =>
      reduced ? b : follow(a, b, k, dt * rate)
    this.motor += dt * s.speed * moving * this.direction
    const rollOffset = (event?.roll ?? 0) + (main && head ? amt * (head.direction * 0.32 + 0.29 * head.x) : 0)
    this.advanceRotation(dt, s.speed, rollOffset, reduced)
    this.facing = blend(this.facing, this.yaw, 4.6)
    this.pitch = blend(this.pitch, this.tilt + (main && head ? amt * 0.43 * head.y : 0), 11)
    this.scale = blend(this.scale, form ? lerp(this.zoom, configurations[form][4], w) : this.zoom)
    this.height = blend(this.height, this.lift + (main && head?.y ? amt * head.y * 0.31 : 0), 12)
    this.pan = blend(this.pan, this.shift + (main && head?.x ? amt * head.x * 0.39 : 0), 12)
    this.radius = blend(
      this.radius,
      limit(
        (form ? lerp(this.core, configurations[form][3], w) : this.core) +
          (head && (main || tr === 'core') ? amt * (0.4 + 0.42 * head.power) : 0) +
          0.19 * s.level * moving,
      ),
    )
    this.reach = blend(this.reach, this.filament)
    this.impulse = follow(this.impulse, 0, 4, dt)
    for (const j of this.joints) {
      const id = j.id,
        i = 4 * id,
        a = normalAngle(j.t),
        shell = j.organ === 'shell' || j.organ === 'shield'
      const can = !this.only || this.only.has(id),
        m = moving * Number(can),
        pinned = this.direct.get(id)
      if (!can && pinned === undefined) {
        this.extra[id] = 0
        this.velocities[id] = 0
        continue
      }
      this.delay[id] = Math.max(0, this.delay[id] - dt * s.speed)
      let target = this.delay[id] > 0 ? this.angles[id] : this.target[id]
      if (event && form) target = lerp(target, formAngle(j, form), w)
      let lift = 0,
        motion = 0
      if (g && (main || matches(g.target, j)) && can) {
        const v = wave(g.score, g.u, j.t, g.reverse)
        target = lerp(target, v.open * (shell ? 0.96 : 1.25), amt)
        lift = v.lift * amt
        motion = amt
      }
      if (this.moving.has(id) && can) target += 0.37 + 0.51 * Math.sin(this.motor * 5.8 - 12 * j.t)
      if (!this.weight[id] || event) {
        const wind = s.breeze.x * Math.cos(a) + s.breeze.y * Math.sin(a)
        target +=
          m *
          (s.bias * 0.09 +
            (shell ? 0.12 : 0.7) *
              (wind * 0.34 +
                s.level * (0.62 + 0.32 * Math.sin(4 * a + s.pitch)) +
                (event?.pulse ?? 0) * 0.57))
      }
      this.vibration[id] *= Math.exp(-dt * 5)
      this.contact[id] *= Math.exp(-dt * 4)
      if (!this.weight[id])
        target +=
          j.organ === 'shield'
            ? this.adaptation.span * 0.23
            : j.organ === 'gill'
              ? this.adaptation.reach * 0.28
              : 0
      target += this.vibration[id] * Math.cos(time * 33) + this.extra[id]
      this.extra[id] = 0
      const travel = this.hingeTravel.get(id)
      if (travel) {
        target = advanceTravel(travel, dt)
        if (travel.elapsed === travel.duration) this.hingeTravel.delete(id)
      }
      target = limit(pinned ?? this.constrained.get(id) ?? target, j.min, j.max)
      const steps = Math.max(1, Math.ceil(dt * 120)),
        h = dt / steps
      const k =
        (pinned !== undefined ? 39 : shell ? 8.4 : j.organ === 'vane' ? 13 : 18) *
        limit(s.speed, 0.28, 2.45)
      if (travel || reduced || pinned !== undefined) {
        this.angles[id] = target
        this.velocities[id] = 0
      } else
        for (let n = 0; n < steps; n++) {
          const v = (this.velocities[id] +=
            ((target - this.angles[id]) * k * k - this.velocities[id] * k * (shell ? 1.53 : 1.16)) * h)
          this.angles[id] = limit(this.angles[id] + v * h, j.min, j.max)
          if (this.angles[id] === j.min || this.angles[id] === j.max) this.velocities[id] *= 0.25
        }
      const angle = this.angles[id],
        intensity = Math.max(this.contact[id], Math.min(1, Math.abs(this.velocities[id]) * 0.13))
      const separation = lerp(this.form === '解构' ? 1 : 0, form === '解构' ? 1 : 0, w)
      this.drive[i] = angle
      this.drive[i + 1] = blend(
        this.drive[i + 1],
        Math.max(0, angle) * (shell ? 0.58 : 0.37) + separation * (shell ? 0.89 : 0.55) + lift * 0.16,
        11,
      )
      this.drive[i + 2] = intensity + motion * 0.06 + (this.constrained.has(id) ? 0.58 : 0)
      this.drive[i + 3] = s.wear[id] ?? 0
    }
    for (let i = 0; i < spineCount; i++) {
      const t = i / (spineCount - 1),
        index = 4 * i,
        a = displacement(this.form, t, this.motor),
        b = form ? displacement(form, t, this.motor) : a
      const v = g && spine ? wave(g.score, g.u, t, g.reverse) : undefined
      const base = [
        lerp(a.x, b.x, w) + 0.37 * this.adaptation.span * Math.sin(TAU * (t - 0.5)),
        lerp(a.y, b.y, w) + this.adaptation.reach * (0.5 - t) * 0.79 + this.bend * Math.sin(TAU * t),
        lerp(a.z, b.z, w) + 0.26 * this.adaptation.tendon * Math.cos(t * 8),
        lerp(a.w, b.w, w) + this.twist * (t - 0.5),
      ]
      const signal = v ? [v.x, v.y, v.lift, 0.27 * Math.sin(v.phase)] : null
      for (let l = 0; l < 4; l++)
        this.offsets[index + l] = blend(
          this.offsets[index + l],
          (this.frozenSpine ? lerp(this.frozenSpine[index + l], base[l], w) : base[l]) +
            (signal ? signal[l] * amt : 0),
          v ? 17 : 6,
        )
    }
  }
}
