import type { Life } from './symbiosis/life'

export const PI = Math.PI,
  TAU = PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => ((t = clamp(t)), t * t * (3 - 2 * t))
export const attenuate = (x: number, y: number, k: number, dt: number) => mix(x, y, 1 - Math.exp(-k * dt))
export const chapters = [
  { name: '潜伏', en: 'Dormant', headline: '非有机生命体', caption: 'Non-organic anima', action: '建立接触' },
  { name: '感知', en: 'Sensing', headline: '感知', caption: 'Sensing', action: '唤醒液态核心' },
  { name: '觉醒', en: 'Awakening', headline: '觉醒', caption: 'Awakening', action: '演化形态' },
  { name: '进化', en: 'Evolution', headline: '进化', caption: 'Evolution', action: '穿过界面' },
  { name: '突破', en: 'Breach', headline: '突破', caption: 'Breach', action: '重新组装' },
] as const
export const phaseIndex = (n: number) => Math.round(clamp(n, 0, chapters.length - 1))
export class Spring {
  x = 0
  v = 0
  goal = 0
  constructor(val = 0) {
    this.set(val)
  }
  set(n: number) {
    this.x = this.goal = n
    this.v = 0
  }
  update(dt: number, speed = 14, damping = 0.89) {
    const n = Math.ceil(clamp(dt, 0, 0.1) * 120)
    for (let i = 0; i < n; i++) {
      const h = Math.min(dt, 0.1) / n
      this.v += ((this.goal - this.x) * speed * speed - 2 * damping * speed * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}
export type Frame = {
  runtime?: import('./runtime/types').RuntimeFrame
  display: number
  time: number
  dt: number
  driftWeight: number
  roll: number
  yaw: number
  pitch: number
  zoom: number
  panX: number
  panY: number
  open: number
  split: number
  liquid: number
  under: number
  fold: number
  x: number
  y: number
  pressure: number
  wake: number
  flare: number
  trust: number
  speed: number
  bands: Float32Array
  impulse: number
  response: number
  vitality: number
  toy: number
  trail: { x: number; y: number }[]
  reflex: number
  sweep: number
  contact: number
  drag: number
  reach: number
  targetX: number
  targetY: number
  focus: number
  focusT: number
  turned: number
  beat: number
  scatter: number
  reduced: boolean
}
export const initialFrame = (): Frame => ({
  display: 0,
  time: 0,
  dt: 0.016,
  driftWeight: 1,
  roll: 0,
  yaw: 0,
  pitch: 0,
  zoom: 1,
  panX: 0,
  panY: 0,
  open: 0,
  split: 0,
  liquid: 0,
  under: 0,
  fold: 0,
  x: -1000,
  y: -1000,
  pressure: 0,
  wake: 0,
  flare: 0,
  trust: 0,
  speed: 0,
  bands: new Float32Array(8),
  impulse: 0,
  response: 0,
  vitality: 1,
  toy: 0,
  trail: [],
  reflex: 0,
  sweep: -1,
  contact: 0,
  drag: 0,
  reach: 0,
  targetX: 0,
  targetY: 0,
  focus: 0,
  focusT: 0,
  turned: 0,
  beat: 0,
  scatter: 0,
  reduced: false,
})
export class Memory {
  trust = 0
  tension = 0
  last = -10
  lastSample = -10
  firstContact = false
  gestures: { x: number; y: number; time: number }[] = []
  touch(x: number, y: number, time: number) {
    this.trust = clamp(this.trust + 0.16)
    this.last = time
    this.firstContact = true
    this.gestures.push({ x, y, time })
    if (this.gestures.length > 10) this.gestures.shift()
  }
  move(x: number, y: number, speed: number, time: number) {
    this.tension = Math.max(this.tension, clamp((speed - 0.34) * 0.55))
    if (speed < 0.4 && time - this.lastSample > 0.16) {
      this.trust = clamp(this.trust + 0.014)
      this.lastSample = time
    }
    this.last = time
  }
  settle(dt: number) {
    this.tension *= Math.exp(-dt * 1.75)
  }
  // Intervals remain recognizable without replaying a long wait at the end.
  echo() {
    return this.gestures
      .slice(-5)
      .map((g, i, a) => ({ x: g.x, y: g.y, delay: i ? clamp(g.time - a[i - 1].time, 0.19, 0.95) : 0 }))
  }
}

// Times are in foreground seconds. A gesture has its own clock: looking at the
// visitor can suspend it without rewinding it or starting another timeline.
const lengths = {
  dormant: 2.55,
  alert: 2.1,
  observe: 4.55,
  probe: 10.8,
  hesitate: 4.65,
  introspect: 12.1,
  stretch: 10.8,
  mimic: 2.1,
  play: 11.7,
  invite: 6.8,
  sleep: 14.4,
  recall: 6.5,
}
export type Behavior = keyof typeof lengths

type Attention = {
  idleTime: number
  enabled: boolean
  phase: number
  lookX: number
  lookY: number
  hasTarget: boolean
  memory: Memory
  life?: Life
  remembered?: boolean
}
const neutral = {
  yaw: 0,
  pitch: 0,
  roll: 0,
  open: 0,
  split: 0,
  driftWeight: 1,
  reach: 0,
  probeX: 0,
  probeY: 0,
  inviting: false,
  toy: 0,
  impulse: 0,
  dream: 0,
  sweep: -1,
}

export class BehaviorController {
  readonly pose = { ...neutral }
  state: Behavior = 'dormant'
  private elapsed = 0
  private duration = lengths.dormant
  private plan: Behavior[] = []
  private first = true
  private side = -1
  private last: Behavior = 'dormant'
  private trace: ReturnType<Memory['echo']> = []
  private imitated = -1
  private follow = 0
  private random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  reset(instant = false) {
    this.state = 'dormant'
    this.elapsed = this.follow = 0
    this.duration = lengths.dormant
    this.plan.length = 0
    this.first = true
    this.last = 'dormant'
    if (instant) {
      this.imitated = -1
      Object.assign(this.pose, neutral)
    }
  }

  answer() {
    // A real contact finishes the invitation, without counting an automatic
    // approach as a touch or letting the tip chase the pointer indefinitely.
    if (this.state === 'probe') this.elapsed = this.duration
  }

  private schedule({ phase, hasTarget, memory, life, remembered }: Attention) {
    const canReach = phase < 2
    const offer: Behavior[] = ['alert', 'observe']
    if (canReach) offer.push('probe', 'hesitate')
    const fresh = memory.gestures.length >= 2 && memory.gestures.at(-1)!.time > this.imitated
    if (life && (!this.first || fresh || remembered || life.fear > 0.45 || life.familiarity > 0.3)) {
      const intent = life.choose({ phase, hasTarget, remembered: !!remembered, fresh }, this.last)
      this.side = hasTarget && this.pose.yaw > 0 ? 1 : -this.side
      this.plan = intent === 'probe' ? offer : [intent]
      return
    }
    if (this.first) {
      this.side = -1
      this.plan = life ? offer : [...offer, 'introspect', 'stretch']
      // Answer recent taps before the long exploratory sequence, not half a minute later.
      if (fresh) this.plan.unshift('mimic')
      return
    }
    // Choose a different motif at each rest, not a new random target each frame.
    const curiosity = 0.24 + (hasTarget ? 0.21 : 0) + 0.22 * memory.trust
    this.side = this.random() < 0.62 ? -this.side : this.side
    if (fresh && this.last !== 'mimic') this.plan = ['mimic']
    else if (this.last !== offer.at(-1) && this.random() < curiosity) this.plan = offer
    else if (this.last === 'introspect' || (this.last !== 'stretch' && this.random() < 0.5))
      this.plan = ['stretch']
    else this.plan = ['introspect']
  }

  private advance(input: Attention) {
    if (this.state === 'dormant') this.schedule(input)
    this.elapsed -= this.duration
    const next = this.plan.shift() ?? 'dormant'
    if (next === 'dormant') {
      this.last = this.state
      this.first = false
    }
    this.state = next
    this.duration = lengths[next] * (this.first ? 1 : 0.8 + this.random() * 0.43)
    if (next === 'mimic') {
      this.trace = input.memory.echo()
      this.imitated = input.memory.gestures.at(-1)!.time
      this.duration = lengths.mimic + this.trace.reduce((sum, item) => sum + item.delay, 0)
    }
  }

  update(dt: number, input: Attention) {
    const { idleTime, enabled, lookX, lookY, hasTarget, phase } = input
    if (!enabled && (this.state !== 'dormant' || this.elapsed > 0)) this.reset()
    if (this.state === 'sleep' && hasTarget && idleTime < 0.22) {
      this.state = 'alert'
      this.elapsed = 0
      this.duration = lengths.alert
      this.plan = phase < 2 ? ['observe', 'probe', 'hesitate'] : ['observe']
    }
    const interrupted = this.state !== 'dormant' && idleTime < 1.05
    if (enabled && !interrupted) {
      this.elapsed += dt
      if (this.state === 'dormant') this.elapsed = Math.min(this.elapsed, idleTime)
      if (this.elapsed >= this.duration) this.advance(input)
    }
    const p = this.pose,
      s = this.side,
      t = this.elapsed / this.duration
    const ramp = (a: number, b: number) => ease((t - a) / (b - a))
    const pulse = (a: number, b: number, c: number, d: number) => ramp(a, b) - ramp(c, d)
    let yaw = 0,
      pitch = 0,
      roll = 0,
      open = 0,
      split = 0,
      drift = 1,
      reach = 0
    p.inviting = false
    p.toy = p.impulse = p.dream = 0
    p.sweep = -1
    switch (this.state) {
      case 'alert': {
        // Sudden check, a beat of absolute stillness, then face the disturbance.
        const turn = ramp(0.38, 0.94)
        yaw = s * 0.23 + turn * (hasTarget ? 0.38 * lookX : 0.29 * s)
        pitch = -0.19 + turn * (0.35 + lookY * 0.19)
        roll = -s * 0.14
        open = 0.09 + 0.12 * turn
        drift = 0
        break
      }
      case 'observe': {
        // Run down the spine towards the sensory end; a real touch travels back up.
        p.sweep = 1.18 - 1.36 * ramp(0.04, 0.65)
        const turn = ramp(0, 0.5),
          flare = pulse(0.09, 0.52, 0.68, 1)
        yaw = s * (0.49 + 0.54 * turn - 0.38 * ramp(0.6, 1)) + 0.29 * lookX
        pitch = 0.19 + 0.39 * flare + lookY * 0.24
        roll = s * (-0.14 + 0.45 * turn)
        open = 0.21 + 0.4 * turn + 0.16 * flare
        split = 0.19 * flare
        drift = 0.25 + 0.75 * turn
        break
      }
      case 'probe': {
        const aim = ramp(0.22, 0.55),
          lift = pulse(0.05, 0.32, 0.49, 0.73)
        yaw = s * (0.65 - 0.32 * aim) + 0.33 * lookX
        pitch = 0.19 - 0.38 * lift + 0.26 * lookY
        roll = s * (0.31 - 0.51 * aim)
        open = 0.61 - 0.25 * lift + 0.11 * aim
        reach = ramp(0, 0.21) - 0.28 * pulse(0.24, 0.32, 0.35, 0.48)
        // When no usable cursor exists, feel out the air inside the ring instead.
        p.probeX = -0.3 - 0.77 * ramp(0.09, 0.5) + 1.36 * ramp(0.56, 1)
        p.probeY = s * (0.61 - 1.37 * aim + 1.41 * ramp(0.69, 1))
        p.inviting = hasTarget && t >= 0.45 && t < 1
        drift = 1 - 0.79 * aim
        break
      }
      case 'hesitate': {
        const retreat = ramp(0.02, 0.22),
          retry = pulse(0.28, 0.46, 0.52, 0.86)
        yaw = s * (0.33 + 0.46 * retreat - 0.27 * retry - 0.67 * ramp(0.6, 1)) + 0.25 * lookX
        pitch = 0.19 - 0.44 * retreat + 0.19 * retry
        roll = s * (-0.2 + 0.31 * retreat)
        open = 0.72 - 0.4 * retreat + 0.16 * retry - 0.27 * ramp(0.58, 1)
        reach = (1 - 0.62 * retreat) * (1 - ramp(0.54, 0.86)) + 0.36 * retry
        drift = 0.32
        break
      }
      case 'introspect': {
        p.sweep = 1.14 - 1.28 * ramp(0.18, 0.88)
        if (phase < 2) reach = pulse(0.18, 0.32, 0.78, 0.89) * 0.96
        const expose = pulse(0.13, 0.41, 0.73, 0.97),
          turn = pulse(0, 0.3, 0.68, 1)
        const scan = pulse(0.37, 0.63, 0.7, 0.94)
        yaw = -s * (0.98 * turn - 1.22 * scan)
        pitch = -0.66 * turn + 1.05 * scan
        roll = s * (0.48 * turn - 0.24 * scan)
        open = 0.86 * turn - 0.47 * scan
        split = 0.76 * expose - 0.16 * scan
        drift = 1 - 0.62 * scan
        break
      }
      case 'stretch': {
        p.sweep = 0.46 + 0.68 * Math.sin(6.28 * t * 1.8)
        const turn = pulse(0.07, 0.45, 0.57, 0.98),
          arch = pulse(0, 0.26, 0.41, 0.75)
        const unfurl = pulse(0.34, 0.63, 0.69, 1)
        yaw = s * (2.51 * turn - 0.27 * arch)
        pitch = 0.94 * arch - 0.63 * unfurl
        roll = s * (-0.65 * arch + 0.87 * unfurl)
        open = 0.45 * arch + 0.84 * unfurl
        split = 0.27 * unfurl
        break
      }
      case 'play': {
        const show = pulse(0, 0.17, 0.83, 1),
          toss = Math.sin(t * PI * 6.4)
        const share = pulse(0.38, 0.58, 0.75, 0.92)
        p.toy = show
        p.probeX =
          mix(0.89 + 0.31 * toss, hasTarget ? lookX * 1.88 : -0.76, share) + 0.27 * Math.sin(t * PI * 11)
        p.probeY = -0.32 - 0.78 * Math.abs(Math.sin(PI * t * 4)) + share * (0.8 + lookY)
        p.impulse = show * Math.pow(Math.abs(Math.cos(PI * t * 4)), 10)
        p.sweep = 0.45 + toss * 0.55
        open = show * (0.53 + 0.28 * p.impulse)
        roll = -0.36 * show * toss
        yaw = -0.42 * show + 0.17 * lookX
        pitch = 0.32 * show * toss
        reach = show
        break
      }
      case 'sleep': {
        const rest = pulse(0, 0.2, 0.78, 1),
          dream = pulse(0.25, 0.38, 0.63, 0.76)
        p.dream = dream
        p.sweep = dream > 0.01 ? 0.48 + 0.66 * Math.sin(t * TAU * 2.7) : -1
        pitch = -0.52 * rest
        yaw = -0.83 * rest
        roll = 0.78 * rest
        open = 0.09 * rest + 0.24 * dream
        drift = 1 - 0.89 * rest
        break
      }
      case 'recall': {
        const hold = pulse(0, 0.18, 0.82, 1)
        p.dream = hold
        roll = 0.21 * hold * Math.cos(t * TAU)
        pitch = -0.25 * hold
        open = 0.4 * hold
        p.sweep = t * 1.3 - 0.15
        break
      }
      case 'invite': {
        const invite = ramp(0, 0.24) * (1 - ramp(0.88, 1))
        p.impulse = invite * Math.pow(Math.max(0, Math.cos(t * TAU * 5)), 6)
        yaw = 0.41 * lookX * invite
        pitch = 0.36 * lookY * invite
        open = 0.48 * invite + 0.35 * p.impulse
        p.sweep = 1.16 - 1.32 * ramp(0.05, 0.5)
        break
      }
      case 'mimic': {
        let beat = 0.52
        for (const g of this.trace) {
          beat += g.delay
          const tap = Math.exp(-(((this.elapsed - beat) / 0.115) ** 2))
          yaw += (g.x - 0.5) * tap * 1.8
          pitch += (g.y - 0.5) * tap * 1.55
          roll += (g.x < 0.5 ? -1 : 1) * 0.22 * tap
          open += 0.52 * tap
          split += 0.13 * tap
        }
        drift = 0.16
        break
      }
    }
    // Soft input only adds a glance. On release the suspended gesture continues.
    this.follow = attenuate(this.follow, interrupted ? 1 : 0, 7, dt)
    const k = !enabled ? 6 : this.state === 'mimic' ? 15 : this.state === 'alert' ? 7 : 4
    const amount = phase === 0 ? 1 : phase === 1 ? 0.72 : 0.56
    p.yaw = attenuate(p.yaw, yaw * amount + this.follow * lookX * 0.46, k, dt)
    p.pitch = attenuate(p.pitch, pitch * amount + this.follow * lookY * 0.32, k, dt)
    p.roll = attenuate(p.roll, roll * amount, k, dt)
    p.open = attenuate(p.open, open, k, dt)
    p.split = attenuate(p.split, split, k, dt)
    p.driftWeight = attenuate(p.driftWeight, drift * (1 - this.follow), 9, dt)
    p.reach = reach
    return p
  }
}
