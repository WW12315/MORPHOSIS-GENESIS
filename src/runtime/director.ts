import { publishControls, publishMeter } from '../bridge/presentation'
import { type Frame } from '../state'
import type { View } from '../types'
import type { Voice } from '../audio'
import type { Symbiosis } from '../symbiosis/session'
import { type Point, type Motion, resample } from '../symbiosis/learning'
import {
  type RuntimeFrame,
  type XY,
  type Drawing,
  type Tool,
  type Organ,
  limit,
  dist,
  follow,
  lerp,
  unit,
  zero,
} from './types'
import { parts, targets } from './input'
import type { Workbench } from '../bridge/workbench'
import { blank, ProfileStore, type ExperienceRecord } from './profile'
import { Rig, type EchoSource, type Perform } from '../embodiment/rig'
import { Composer } from '../embodiment/composer'
import { Events, type EventName } from '../embodiment/events'
import { Touch } from '../embodiment/touch'
import { Speech } from '../embodiment/speech'
import { Guide } from '../embodiment/guide'
import { score, type Signal } from '../embodiment/motion'
import { Observation } from '../scene/observation'
import { World } from '../adaptation/world'
import { type Kind } from '../adaptation/matter'
import { evaluateRules } from '../adaptation/rules'
import { Planner, type Goal } from '../adaptation/goals'
import { Projection } from '../adaptation/projection'
import { Timeline, type Snapshot } from '../adaptation/history'
import { WindowBridge } from '../adaptation/windows'
import { force } from '../adaptation/fields'
import { type Sculpture } from '../genesis/creation'
import { type PeerState, interact } from '../genesis/peer'
import { available, buildOrgan } from '../genesis/material'
import { organs, grow } from '../genesis/growth'
import { Narrative } from '../genesis/narrative'
import { maintain } from '../genesis/wear'
import { evolve } from '../genesis/evolution'

import { MimicryController } from './mimicry'
import { Agency } from './agency'
import { Episode } from './episode'
import { Edits } from './edits'
import { gravityText } from './operations'
import { experience } from './archive'
import { Imprint } from '../genesis/imprint'
import { Morphology } from '../genesis/morphology'
import { Dialogue, supportsWaveMeaning } from '../symbiosis/dialogue'
export type Hooks = {
  tip: (s: string) => void
  prepare: () => void
  resetIdle: () => void
  available: () => boolean
  clean: () => boolean
  camera: () => void
  feedback: (x: number, y: number) => void
  stopOrbit: () => void
}
export type LiveEcho = EchoSource & { pos: number; duration: number; loop: number }
type AutoPose = Pick<Frame, 'yaw' | 'pitch' | 'roll' | 'open' | 'zoom'>
export class MorphosisRuntime {
  rig: Rig
  profile: ExperienceRecord
  store: ProfileStore
  ui: Workbench
  private captureTarget?: HTMLCanvasElement
  bridge: WindowBridge
  guide: Guide
  voice: Voice
  bond: Symbiosis
  speech: Speech
  view: View
  hooks: Hooks
  private mimicry = new MimicryController()
  touch = new Touch()
  composer = new Composer()
  events = new Events()
  history = new Timeline()
  world = new World()
  planner = new Planner()
  observation = new Observation()
  projection = new Projection()
  story = new Narrative()
  peer?: PeerState
  gift?: Sculpture
  gesture?: LiveEcho
  organ: Organ = 'all'
  tool: Tool = 'orbit'
  lastJoint = 0
  lastIds: number[] = []
  hold = false
  clock = 0
  speed = 1
  cursor = zero()
  lastPath: XY[] = []
  beats: number[] = []
  private level = 0
  private pitch = 0
  private signal?: EchoSource
  private demo?: Perform
  private cache?: Drawing
  private scored: Signal[] = []
  private stopped = false
  private manual = false
  private manualAt = 0
  private nextAdaptation = 9
  private nextAudio = 0
  private lastNoise = 0
  private selected = 0
  private tickCount = 0
  private lastEvent = 0
  private beatStart = -10
  private tapped = 0
  private lastRule = 0
  private eventStep = 0
  private dirty = false
  private incoming?: Snapshot
  private stage = 0
  private hidden = false
  private lastMove = -100
  private lastPointer: XY = { x: -500, y: -500 }
  private refresh = 0
  private nextReview = 0
  private now = 0
  edits = new Edits()
  agency = new Agency()
  dialogue = new Dialogue()
  episode = new Episode()
  morphology = new Morphology()
  imprint = new Imprint()
  objectId = 0
  lastResult = ''
  private highWater = 0
  private autoTask = false
  private lastAuto = 0
  private issuedSignal = 0
  private lastRipple = -1
  private nextBody = -1
  private lastBody = zero()
  private lastSnapshot = ''
  private resumeAim?: string
  private movePath: XY[] = []
  private lastPrediction = -1
  private gravityAt = -5
  private lastSpeech = -30
  private handId = 0
  private outcomeAt = -10
  private assistAt = -10
  private nativeUntil = -10
  private influenced = 0
  private gaze = zero()
  private autoPose?: AutoPose
  private resumeFrom?: AutoPose
  private resumeProgress = 1
  get learning() {
    return !this.hidden && !this.blocksInput && this.clock >= this.highWater - 0.00001
  }
  get assisted() {
    return this.clock - this.assistAt < 0.48
  }
  get motive() {
    return this.agency.intent?.state === '进行' ? this.agency.intent.goal : undefined
  }
  private perceiveBody(tip = false) {
    if (!this.learning) return
    this.hooks.feedback(this.lastPointer.x, this.lastPointer.y)
    this.bond.contact(tip)
    this.dialogue.event(this, 'contact')
    experience(
      this.profile.mind,
      'gentle',
      limit(1 - Math.hypot(this.world.state.fields.wind.x, this.world.state.fields.wind.y) * 0.44),
    )
    evolve(this.profile.traits, 'touch', 0.24)
    this.persist()
  }
  select(id: number) {
    this.objectId = id
    this.ui.store.setState({ selected: id })
    const p = this.objectPoint(id)
    if (p) this.imprint.pulse(p, 0.85, 'memory')
  }
  objectPoint(id: number): XY | undefined {
    const s = this.world.state,
      curve = s.curves.find((v) => v.id === id)
    return s.drops.find((v) => v.id === id) ?? curve?.nodes[Math.floor(curve.nodes.length / 2)]
  }
  express(text: string, id?: number) {
    if (this.hidden || this.bridge.other) return
    const p = id ? this.objectPoint(id) : undefined,
      v = this.view
    this.lastSpeech = this.now
    this.ui.store.setState({
      thought: {
        text,
        x: v.cx + (p?.x ?? this.rig.pan + 1.12) * v.factor,
        y: v.cy - (p?.y ?? this.rig.height + 0.14) * v.factor,
        serial: this.tickCount,
      },
    })
  }
  activityText() {
    if (this.view.kind === 'wave' && this.mimicry.active) {
      const response = this.mimicry.impression
      if (!response?.begun) return '我在看你的笔迹。'
      if (this.mimicry.frame.fading) {
        if (response.kind === 'dust') return '微粒在散开。'
        if (response.kind === 'body') return '我在慢慢舒展开。'
      }
      return {
        body: '我在用身体学这一笔。',
        dust: '我在让微粒沿着它走。',
        probe: '我在试其中一小段。',
        watch: '我还在看……',
      }[response.kind]
    }
    if (this.gesture || this.bond.imitating) return '我在模仿。'
    if (this.rig.spin) return '我在旋转。'
    const goal = this.motive
    return goal
      ? {
          探索: '我在看看周围。',
          调整: '我在调整平衡。',
          承接: '我想接住它。',
          亲近: '我想靠近一点。',
          重访: '我在试你教过的动作。',
          邀请: '一起试试？',
          休憩: '我想静一会儿。',
        }[goal]
      : '我在看。'
  }
  gravityChanged() {
    const g = this.world.state.fields.gravity
    this.agency.reconsider()
    this.gravityAt = this.clock
    this.imprint.pulse(zero(), 1, 'response')
    this.episode.reset()
    this.morphology.trial = undefined
    this.ui.store.setState({ gravity: gravityText(g) })
  }
  cancelGoal() {
    if (this.profile.mind.unfinished) {
      this.profile.mind.unfinished = undefined
      this.persist()
    }
    this.agency.cancel(this.planner.task?.ball)
    this.clearAutoPose()
    this.episode.reset()
    this.autoTask = false
    this.resumeAim = undefined
    if (this.lastAuto && !this.manual) {
      this.rig.shift = this.rig.lift = this.rig.bend = 0
    }
    this.lastAuto = 0
    this.planner.stop(this.world)
    this.world.assist = undefined
    this.dialogue.invitationUntil = 0
  }
  offer(id: number) {
    if (this.blocksInput) return
    if (this.planner.task) this.cancelGoal()
    this.episode.reset(id)
    this.lastResult = ''
    const offered = this.world.state.drops.find((b) => b.id === id)
    if (offered) {
      offered.origin = undefined
      offered.load = undefined
    }
    this.agency.offer(id)
    if (!this.guide.busy && !this.rig.spin) this.manual = false
    this.dialogue.event(this, 'offer', id)
  }
  together(word?: string) {
    if (this.view.kind === 'wave') return
    if (this.blocksInput) return this.note('请先恢复活动')
    const b =
      this.world.state.drops.find((v) => v.id === this.objectId) ??
      this.world.state.drops.find((v) => v.id > 0) ??
      this.createDrop({ x: -1.46, y: 1.48 })
    if (!b) return
    this.select(b.id)
    const transport =
      this.profile.mind.duet > 0 &&
      (!!this.world.state.curves.find((q) => q.kind === 'rail') ||
        b.lost ||
        this.world.state.fields.gravity.y > -0.6)
    this.startGoal(transport ? '运送' : '接住', b.id)
    if (transport && this.planner.task) {
      const nodes = this.world.state.curves.find((q) => q.kind === 'rail')?.nodes
      this.planner.task.dest = nodes?.[Math.floor(nodes.length / 2)] ?? { x: b.x > 0 ? -1.4 : 1.4, y: 0.5 }
    }
    this.dialogue.event(this, 'offer', b.id)
    if (word) this.express(word + '。', b.id)
  }
  createDrop(p: XY, v = zero()) {
    if (this.view.kind === 'wave') return
    const b = this.world.drop({ x: limit(p.x, -2.96, 2.96), y: limit(p.y, -2.56, 2.56) }, v, 0.157)
    if (b) {
      this.edits.objectsBeforeCreation(this.world, b.id)
      this.select(b.id)
      this.imprint.pulse(b, 0.9)
    }
    return b
  }
  reenact(path: XY[], sample?: number) {
    // Archive coordinates are world units. Normalize short traces before the
    // pixel-based resampler, without moving the camera or the organism.
    const origin = path[0]
    const extent = Math.max(...path.map((p) => dist(p, origin)))
    if (!Number.isFinite(extent) || extent < 1e-6) return this.express('能再画一次吗？')
    const scale = Math.max(110, 32 / extent)
    const drawing = resample(path.map((p, i) => ({
      x: (p.x - origin.x) * scale, y: (origin.y - p.y) * scale, t: i * 0.046,
    })))
    if (drawing?.kind !== 'draw') return this.express('能再画一次吗？')
    if (this.view.kind === 'wave') this.guide.cancel()
    this.imitate(drawing, '忠实', false, sample)
  }
  attend(kind: 'contact' | 'offer' | 'stroke') {
    this.influenced = this.clock + 2.4
    this.nativeUntil = this.clock + 1.1
    this.imprint.pulse(this.cursor, 0.83, 'memory')
    if (kind === 'stroke' && this.profile.drawings.length && !this.ownsBody)
      this.imitate(this.profile.drawings.at(-1), '忠实', true)
  }
  private get resting() {
    return this.motive === '休憩' || this.rig.form === '休眠'
  }
  track(raw: Point[]) {
    if (this.view.kind === 'wave') {
      const p = raw.at(-1)
      if (p) this.mimicry.track(p, raw.length === 1, innerWidth, innerHeight)
      else this.mimicry.release()
      return true
    }
    if (!this.learning || raw.length < 3 || this.clock - this.lastPrediction < 0.055) return
    this.lastPrediction = this.clock
    this.imprint.predict(
      raw.map((p) => this.pos(p)),
      this.profile.mind.traces,
      Date.now(),
    )
  }
  leave() {
    this.lastPointer.x = -500
    this.handId = 0
    this.lastMove = -10
    this.world.assist = undefined
    this.endPath()
  }
  private sense(p: XY, speed: number) {
    if (this.clock - this.lastRipple > 0.125) {
      this.imprint.pulse(p, 0.25 + speed * 0.6, 'motion')
      this.lastRipple = this.clock
    }
    if (this.clock - this.lastMove > 0.48) this.endPath()
    if (!this.movePath.length || dist(this.movePath.at(-1)!, p) > 0.036) {
      this.movePath.push(p)
      if (this.movePath.length > 160) this.movePath.shift()
      if (this.movePath.length > 4) this.imprint.predict(this.movePath, this.profile.mind.traces, Date.now())
    }
  }
  private learnTrace(path: XY[], source: 'pointer' | 'demonstration' = 'pointer') {
    const m = this.profile.mind
    const pinned = new Set(m.words.flatMap((c) => (c.sample === undefined ? [] : [c.sample])))
    // Hovering over the dialogue controls must not evict a just-drawn sample.
    const recent = this.dialogue.recentTrace(this.clock)?.sample
    if (source === 'pointer' && recent !== undefined) pinned.add(recent)
    return this.imprint.learn(path, m.traces, Date.now(), pinned, source)
  }
  private endPath() {
    if (
      this.movePath.length >= 9 &&
      this.learning &&
      this.movePath.reduce((a, p, i, ps) => a + (i ? dist(p, ps[i - 1]) : 0), 0) > 0.72
    ) {
      this.learnTrace(this.movePath)
      this.persist()
    }
    this.movePath = []
  }
  private animateField(dt: number, f: Frame) {
    const frame = this.imprint.frame,
      b = this.rig,
      s = this.world.state,
      m = this.profile.mind
    if (this.clock - this.lastMove > 0.53 && this.movePath.length) this.endPath()
    this.imprint.tick(dt)
    const a = this.morphology.trial?.candidate ?? m.structure
    b.adaptation = a
    this.planner.reach = a.reach * 0.72
    this.planner.spread = a.span * 0.29
    this.planner.grip = a.tendon
    frame.trial = this.morphology.trial ? 1 : 0
    frame.deposit = limit(m.evidence / 115 + (a.reach + a.span + a.tendon) * 0.3)
    const g = s.fields.gravity,
      lift = limit((g.y + 3) / 3, -1, 2)
    const k = f.reduced ? 1 : 1 - Math.exp(-dt * 4)
    b.gravityLift += (lift * 0.27 - b.gravityLift) * k
    const shock = f.reduced ? 0 : Math.exp(-Math.max(0, this.clock - this.gravityAt) * 1.72)
    f.roll += shock * 0.24 * Math.sin((this.clock - this.gravityAt) * 5)
    f.open += Math.abs(lift) * 0.08 + shock * 0.27
    const predict = frame.attention,
      p = predict ?? this.cursor
    const nearby = this.clock - this.lastMove < 1.55 || this.clock < this.influenced
    if (!f.reduced && !this.manual && !this.gesture && !this.mimicry.active) {
      const strength = predict ? 0.19 : this.clock < this.influenced ? 0.16 : nearby ? 0.064 : 0
      this.gaze.x = follow(this.gaze.x, limit(p.x, -2, 2) * strength, 12, dt)
      this.gaze.y = follow(this.gaze.y, limit(p.y, -2, 2) * strength, 12, dt)
      f.yaw += this.gaze.x
      f.pitch += this.gaze.y
    } else {
      this.gaze.x = this.gaze.y = 0
    }
    const origin = this.touch.held ? b.joints[this.touch.held - 1]?.t : undefined
    const native = this.nativeUntil - this.clock
    for (const j of b.joints) {
      if (b.direct.has(j.id) || b.constrained.has(j.id)) continue
      const q = b.projected[j.id],
        d = dist(p, q)
      let response = 0
      if (nearby || predict)
        response += limit(1 - d / (0.61 + a.reach * 0.75)) * (predict?.x !== undefined ? 0.5 : 0.2)
      for (const r of frame.ripples) {
        if (r.age > 0.96 || r.source === 'response') continue
        const delta = Math.abs(dist(q, r) - r.age * 3.7)
        if (delta < 0.28) response += r.force * (1 - delta / 0.28) * (1 - r.age) * 0.35
      }
      if (origin !== undefined) response += Math.exp(-Math.abs(j.t - origin) * 6) * 0.39
      if (native > 0) response += Math.max(0, Math.sin(native * 10 - j.t * 3)) * 0.52
      if (response > 0.02) b.contact[j.id] = Math.max(b.contact[j.id], response)
      if (!this.manual && !f.reduced)
        b.extra[j.id] += limit(response, 0, 0.73) + (j.organ === 'gill' ? lift * 0.16 : 0)
    }
    const hand =
      (this.clock - this.lastMove < 3 || this.handId !== 0) &&
      this.touch.id < 0 &&
      this.lastPointer.x >= 0 &&
      !this.ui.store.getState().quick
        ? s.drops.find(
            (v) =>
              v.id > 0 &&
              (this.clock - this.lastMove < 3 || v.id === this.handId) &&
              Math.abs(v.x - this.cursor.x) < 0.43 &&
              v.y > this.cursor.y &&
              v.y - this.cursor.y < 0.41,
          )
        : undefined
    frame.hand = this.world.assist = hand ? this.cursor : undefined
    if (hand && hand.id !== this.handId) this.imprint.pulse(this.cursor, 0.8)
    this.handId = hand?.id ?? 0
    // Motion transfers a bounded impulse to the same field that moves nearby matter.
    const delta = { x: b.pan - this.lastBody.x, y: b.height - this.lastBody.y }
    if (!f.reduced && this.clock - this.lastMove > 0.45 && Math.hypot(delta.x, delta.y) > 0.0004) {
      s.fields.gust = { x: b.pan, y: b.height }
      s.fields.wind.x = limit(s.fields.wind.x + delta.x * 0.85, -2, 2)
      s.fields.wind.y = limit(s.fields.wind.y + delta.y * 0.85, -2, 2)
      if (this.clock > this.nextBody) {
        this.nextBody = this.clock + 0.6
        this.imprint.pulse(s.fields.gust, 0.33, 'response')
      }
    }
    this.lastBody = { x: b.pan, y: b.height }
  }
  // Cache only the autonomous contribution, never the user's camera or local touch response.
  private applyAutoPose(f: Frame, pose: AutoPose) {
    f.yaw += pose.yaw
    f.pitch += pose.pitch
    f.roll += pose.roll
    f.open += pose.open
    f.zoom *= pose.zoom
  }
  private holdAutoPose(f: Frame) {
    if (!this.autoPose) return
    this.resumeFrom = this.autoPose
    this.resumeProgress = 0
    this.applyAutoPose(f, this.autoPose)
  }
  private clearAutoPose() {
    this.autoPose = this.resumeFrom = undefined
    this.resumeProgress = 1
  }
  private blendAutoPose(f: Frame, dt: number, next: AutoPose) {
    const from = this.resumeFrom
    if (from) {
      this.resumeProgress = limit(this.resumeProgress + dt / 0.3)
      const t = unit(this.resumeProgress)
      next.yaw = lerp(from.yaw, next.yaw, t)
      next.pitch = lerp(from.pitch, next.pitch, t)
      next.roll = lerp(from.roll, next.roll, t)
      next.open = lerp(from.open, next.open, t)
      next.zoom = lerp(from.zoom, next.zoom, t)
      if (this.resumeProgress >= 1) this.resumeFrom = undefined
    }
    this.autoPose = next
    this.applyAutoPose(f, next)
  }
  private autonomy(dt: number, f: Frame, availableNow: boolean, viewHeld: boolean) {
    const w = this.world,
      s = w.state,
      b = this.rig,
      m = this.profile.mind
    const rail = s.curves.find((v) => v.kind === 'rail')?.nodes
    const track = this.imprint.recall(m.traces, Date.now())
    const life = this.bond.life,
      wind = s.fields.wind
    const available =
      availableNow &&
      !this.bond.busy &&
      !this.ui.open &&
      !this.events.name &&
      !this.peer &&
      !this.gift &&
      !this.manual &&
      !this.guide.busy &&
      !this.gesture &&
      !this.composer.playing &&
      !this.composer.recording &&
      this.touch.id < 0 &&
      (!this.planner.task || this.autoTask)
    if (this.resumeAim && available && this.clock > 1.9) {
      if (this.resumeAim === '重访' && track) this.agency.revisit = true
      this.resumeAim = undefined
      m.unfinished = undefined
    }
    const i = this.agency.tick(dt, {
      available,
      reduced: f.reduced,
      life,
      mind: m,
      drops: s.drops,
      cursor: this.cursor,
      present: this.clock - this.lastMove < 3.5 || this.clock < this.influenced,
      novelty: this.imprint.frame.confidence,
      rail: rail?.[0],
      wind: Math.hypot(wind.x, wind.y),
      social: this.clock - this.lastMove < 10,
      seedPath: track?.at(-1),
      canCreate: false,
    })
    if (!i) {
      if (viewHeld && this.agency.intent && !f.reduced) this.holdAutoPose(f)
      else this.clearAutoPose()
      if (this.autoTask && !this.agency.intent) {
        this.planner.stop(w)
        this.autoTask = false
        this.episode.reset()
      }
      if (!this.agency.intent && this.lastAuto) {
        this.lastAuto = 0
        m.unfinished = undefined
        if (!this.manual) b.shift = b.lift = b.bend = 0
      }
      return
    }
    const skills = i.skills,
      target = i.destination,
      start = this.lastAuto !== i.id
    if (start) {
      this.lastAuto = i.id
      this.imprint.pulse(target, 0.43, 'response')
      if (this.learning) {
        m.unfinished = i.goal === '重访' || i.goal === '邀请' ? { goal: i.goal, at: Date.now() } : undefined
        this.persist()
      }
    }
    const ball = s.drops.find((v) => v.id === i.target)
    const u = unit(i.age * 0.85) * unit((i.budget - i.age) * 0.85),
      q = target.x < 0 ? -1 : 1
    const approach = skills.includes('靠近') ? 1 : skills.includes('避让') ? -1 : 0
    b.shift = limit(target.x * 0.28 * approach, -0.68, 0.68) * u
    b.lift = limit(target.y * 0.19 * approach, -0.44, 0.44) * u
    const resting = skills.includes('等待'),
      bend = skills.includes('偏转') ? 0.52 : skills.includes('协调') ? 0.38 : 0.16
    b.bend = u * bend * Math.sin(i.age * (1.03 + m.character.balance))
    this.blendAutoPose(f, dt, {
      yaw: u * (resting ? 0.05 : limit(target.x * 0.24, -0.46, 0.46)),
      pitch: u * limit(target.y * 0.14, -0.31, 0.31),
      roll: u * q * (skills.includes('转向') ? 0.47 : 0.16) * Math.cos(i.age * 0.65),
      open: u * (skills.includes('舒展') ? 0.46 : 0.12),
      zoom: 1 - u * 0.08,
    })
    for (const j of b.joints) {
      const phase = i.age * (1.3 + life.energy) - j.t * 6.8
      const fold = skills.includes('折叠') ? -0.19 : skills.includes('舒展') ? 0.37 : 0.17
      b.extra[j.id] += u * (fold + (resting ? 0.022 : 0.24) * Math.sin(phase))
      if (skills.includes('模仿') && track) {
        const p = track[Math.floor(j.t * (track.length - 1))]
        if (p) b.extra[j.id] += u * 0.19 * p.y * Math.sin(phase)
      }
    }
    if (skills.includes('模仿') && track) {
      const a = track[Math.floor(limit(i.age / i.budget) * (track.length - 1))]
      b.shift += limit(a.x, -2, 2) * 0.22 * u
      b.lift += limit(a.y, -2, 2) * 0.28 * u
    }
    if (skills.includes('示意') && i.age > 1 && this.issuedSignal !== i.id) {
      this.issuedSignal = i.id
      this.dialogue.invitationUntil = this.clock + 8
      this.nativeUntil = this.clock + 1.85
      this.imprint.pulse({ x: b.pan, y: b.height }, 0.88, 'memory')
      const word = m.words.find((v) => v.confidence > 0.55 && (v.meaning === '邀请' || v.meaning === '接力'))
      if (word && this.now - this.lastSpeech > 16 && ball) this.express(word.word + '？', ball.id)
      life.socialDrive *= 0.34
    }
    if (ball && !this.planner.task && (skills.includes('支撑') || skills.includes('借力'))) {
      const pass =
        track?.at(-1) ??
        (this.clock - this.lastMove < 4
          ? this.cursor
          : { x: ball.x > 0 ? -1.65 : 1.65, y: 0.15 + 0.55 * life.energy })
      const dest =
        skills.includes('借力') && rail
          ? rail[Math.floor(rail.length / 2)]
          : skills.includes('传递')
            ? pass
            : (track?.at(-1) ?? { x: 0, y: 0.15 })
      const move = skills.includes('借力') || skills.includes('传递') || ball.lost
      this.autoTask = this.planner.start(move ? '运送' : '接住', w, dest, ball.id)
    }
  }
  private evaluate(dt: number) {
    const t = this.planner.task,
      s = this.world.state,
      m = this.profile.mind
    if (!this.learning || !t || this.touch.id >= 0) return
    const ball = s.drops.find((v) => v.id === t.ball)
    if (!ball || !['接住', '平衡', '保护', '运送'].includes(t.kind)) return
    if (this.handId === ball.id && (ball.load?.user ?? 0) > 0.018) this.assistAt = this.clock
    const result = this.episode.observe(ball, t, dt, Math.hypot(s.fields.gravity.x, s.fields.gravity.y))
    if (!result) return
    this.lastResult = result.outcome
    this.outcomeAt = this.clock
    if (this.autoTask && result.outcome === '独立承接') this.agency.settled()
    if (result.outcome === '协作') {
      m.duet = Math.min(1e7, m.duet + 1)
      this.dialogue.event(this, 'offer', ball.id)
      experience(m, 'signal', 1)
    }
    if (result.outcome === '掉落') {
      m.misses = Math.min(1e7, m.misses + 1)
      experience(m, 'balance', 0.12)
      if (this.autoTask) this.agency.finish(0.45)
    }
    if (result.outcome === '独立承接') {
      m.success = Math.min(1e7, m.success + 1)
      experience(m, 'balance', 1)
    }
    const change = this.morphology.consider(result, m.structure, available(this.profile.growth, !!this.gift))
    if (change) {
      this.imprint.pulse(ball, 1, 'memory')
      this.lastResult += ' · 结构' + change
    }
    if (
      change ||
      result.outcome === '协作' ||
      (result.outcome === '独立承接' && (!ball.origin || m.success === 1))
    ) {
      m.milestones.push({
        at: Date.now(),
        event: change ?? (result.outcome === '协作' ? '协作' : '独立承接'),
      })
      m.milestones = m.milestones.slice(-24)
    }
    if (!ball.origin && this.now - this.lastSpeech > 9 && result.outcome === '掉落')
      this.express('我没有接住。', ball.id)
    this.persist()
  }
  constructor(view: View, bond: Symbiosis, audio: Voice, hooks: Hooks, ui: Workbench, signal: AbortSignal) {
    this.hooks = hooks
    this.view = view
    this.voice = audio
    this.bond = bond
    const joints = view.joints ?? []
    this.rig = new Rig(joints)
    this.profile = blank(joints.length)
    this.store = new ProfileStore(joints.length, () => this.note('成长记录暂时无法写入浏览器，请导出备份。'))
    this.guide = new Guide(this)
    this.ui = ui
    this.world.capacity = () => this.note('空间已满 · 请先选中并删除一个物体')
    ui.commands = {
      action: (k, i) => this.guide.action(k, i),
      say: (t) => this.guide.say(t),
      read: (file) => void this.guide.lab.read(file),
      startSpeech: () => {
        if (ui.open && hooks.available()) this.speech.start()
      },
    }
    this.speech = new Speech(
      (t) => {
        if (hooks.available() && !this.bond.panel.open) this.guide.say(t)
      },
      (on, msg, phase) => {
        this.bond.syncVoice(phase)
        this.ui.voice(on)
        this.ui.message(msg)
        if (!this.ui.open && phase !== 'connecting') hooks.tip(msg.slice(0, 52))
      },
      () => this.guide.takeNames,
    )
    this.bond.panel.store.setState({
      speechSupported: window.isSecureContext && typeof this.speech.provider === 'function',
    })
    this.bridge = new WindowBridge(
      (t) => this.guide.say(t),
      (s) => this.note(s),
      signal,
    )
    signal.addEventListener(
      'abort',
      () => {
        this.disable()
        if (this.dirty && !this.bridge.other) this.store.save(this.profile, true)
        this.store.dispose()
        this.ui.commands = undefined
      },
      { once: true },
    )
    if (!joints.length) {
      this.disable()
      return
    }
    if (!this.bridge.other) {
      void this.store.open((data) => {
        this.profile = data
        data.traits.visits = Math.min(1e7, data.traits.visits + 1)
        data.mind.visits = Math.min(1e7, data.mind.visits + 1)
        const pending = data.mind.unfinished
        if (pending && Date.now() - pending.at < 3 * 86400000) this.resumeAim = pending.goal
        data.mind.unfinished = undefined
        this.render()
      })
    } else {
      this.ui.show(true)
      this.render()
      this.ui.message('辅助观察窗 · 用文字或构型控制主窗口。')
    }
    window.addEventListener('blur', () => this.release(), { signal })
    window.addEventListener(
      'pagehide',
      () => {
        this.suspend()
        if (this.dirty && !this.bridge.other) this.store.save(this.profile, true)
      },
      { signal },
    )
  }
  forgetBindings(id?: number) {
    const old = this.profile.bindings
    this.profile.bindings = old.filter((item) => id !== undefined && item.id !== id)
    if (old.length !== this.profile.bindings.length) this.persist()
  }
  get blocksInput() {
    return this.history.frozen || this.bridge.other || this.stopped
  }
  get playbackRate() {
    return this.blocksInput ? 0 : this.speed
  }
  get ownsBody() {
    return (
      this.ui.open ||
      this.manual ||
      this.stopped ||
      !!this.gesture ||
      this.mimicry.active ||
      !!this.events.name ||
      this.history.frozen ||
      !!this.peer ||
      this.touch.id >= 0 ||
      !!this.planner.task ||
      this.bridge.other ||
      !!this.gift
    )
  }
  note(text: string) {
    this.ui.message(text)
    if (!this.ui.open && !this.ui.store.getState().dock) this.hooks.tip(text)
  }
  persist() {
    if (this.bridge.other || this.hidden) return
    this.dirty = true
    this.store.save(this.profile)
  }
  private review() {
    const m = this.profile.mind,
      s = this.world.state
    const markers = {
      gentle: '靠近',
      balance: '承重',
      imitation: '模仿',
      initiative: '主动探索',
      signal: '共同回应',
    }
    const tendencies = Object.entries(m.character).sort((a, b) => b[1] - a[1])
    const habits =
      tendencies[0][1] > 0.515
        ? '较常选择：' + markers[tendencies[0][0] as keyof typeof markers]
        : '还没有明显的偏好'
    const parts = ['振幅', '弹性', '延展']
    const retained = [m.structure.span, m.structure.tendon, m.structure.reach]
      .map((x, k) => (x > 0 ? parts[k] + ' +' + Math.round(x * 100) + '%' : ''))
      .filter(Boolean)
    const structure = this.view.kind === 'wave' ? 'NØA · 04 行波型' :
      this.morphology.trial ? '正在试探局部结构' : retained.join(' · ') || '保持原生结构'
    const insights = {
      structure,
      habits,
      signals: m.cues.length,
      cues: m.cues.filter((c) => c.count >= 3 && c.strength > 0.6).length,
      traces: m.traces.length,
      objects: s.curves.length + s.drops.length,
      names: m.words.map(({ word, meaning }) => ({
        word,
        meaning: this.view.kind === 'wave' && !supportsWaveMeaning(meaning) ? '旧关联' : meaning,
      })),
      moments: m.milestones
        .slice(-6)
        .reverse()
        .map(
          (x) =>
            new Date(x.at).toLocaleDateString('zh-CN') +
            '　' +
            (['协作', '独立承接'].includes(x.event) ? x.event : '结构' + x.event),
        ),
    }
    const snapshot = JSON.stringify(insights)
    if (snapshot !== this.lastSnapshot) {
      this.lastSnapshot = snapshot
      this.ui.store.setState({ insights })
    }
  }
  render() {
    if (this.ui.store.getState().dock) this.review()
    publishControls(this)
  }
  show(on: boolean) {
    if (on && this.view.kind === 'wave') return
    if (this.hidden) return
    if (on === this.ui.open) return
    this.ui.store.setState({ quick: false, dock: false })
    if (on) {
      if (this.events.name && !this.events.manual) this.interruptEvent()
      this.hooks.prepare()
      this.bond.interrupt(true, true)
      if (this.tool === 'orbit') this.setTool('hand')
    } else {
      this.speech.stop()
      this.release()
      this.setTool('orbit')
    }
    this.ui.show(on)
    this.render()
    this.hooks.resetIdle()
  }
  setTool(t: Tool) {
    if (this.view.kind === 'wave' && t !== 'orbit' && t !== 'hand') return
    this.release()
    this.tool = t
    this.observation.cut = t === 'cut'
    this.ui.store.setState({ tool: t })
    this.render()
  }
  disable() {
    this.suspend()
    this.hidden = true
    this.ui.store.setState({ available: false })
    this.ui.show(false)
  }
  suspend() {
    this.speech.stop()
    this.ui.confirmConsent(false)
    this.release()
  }
  phaseChange() {
    this.suspend()
    if (this.ui.open) this.show(false)
    this.reset()
    this.history.clear()
  }
  clearConversation() {
    this.guide.clearRepeat()
    this.dialogue = new Dialogue()
    this.ui.store.setState({ thought: undefined })
  }
  resetView() {
    this.observation.reset()
    this.gaze = zero()
    this.clearAutoPose()
  }
  reset(clear = true) {
    this.guide.cancel()
    this.release()
    this.speed = 1
    this.stopped = this.manual = this.hold = false
    this.mimicry.reset()
    this.gesture = this.demo = this.signal = undefined
    this.interruptEvent()
    this.bond.stopPlayback()
    this.composer.stop()
    this.resetView()
    this.cancelGoal()
    this.rig.shape('原生')
    this.rig.direction = 1
    this.rig.flux = 0
    this.rig.constrained.clear()
    this.rig.direct.clear()
    this.history.resume()
    this.lastJoint = this.selected = 0
    this.organ = 'all'
    this.projection.active = false
    this.lastIds = []
    if (clear || this.view.kind === 'wave') this.clearConversation()
    else this.guide.language.last = undefined
    if (clear) {
      this.cancelGoal()
      this.edits.clear()
      this.imprint = new Imprint()
      this.morphology = new Morphology()
      this.agency = new Agency()
      this.highWater = 0
      this.lastResult = ''
      this.select(0)
      this.history.clear()
      this.world.reset()
      this.gravityChanged()
      this.peer = this.gift = undefined
      this.projection.active = false
      this.story.opened = false
      this.composer.finish()
      this.composer.history = []
      this.lastPath = []
    }
    this.render()
  }
  private interruptEvent() {
    if (this.events.name) {
      this.events.cancel()
      this.eventStep = this.selected = 0
      this.world.state.drops = this.world.state.drops.filter((v) => v.id > 0)
    }
  }
  wake(stopPlayback = true) {
    if (this.history.frozen) this.resume()
    this.stopped = false
    if (this.autoTask) this.cancelGoal()
    this.manual = true
    this.manualAt = this.now
    this.hooks.resetIdle()
    this.interruptEvent()
    if (stopPlayback) {
      this.mimicry.interrupt()
      this.bond.stopPlayback()
      this.composer.stop()
      this.gesture = undefined
    }
  }
  halt(hold = false) {
    this.release()
    this.stopped = true
    this.hooks.stopOrbit()
    this.world.assist = this.imprint.frame.hand = undefined
    this.assistAt = -10
    this.hooks.resetIdle()
    if (!hold) {
      this.mimicry.reset()
      this.guide.cancel()
      this.cancelGoal()
      this.rig.stopMotion()
      this.gesture = undefined
      this.composer.stop()
      this.bond.stopPlayback()
      this.interruptEvent()
    }
    this.note(hold ? '姿态保持中 · 说「继续」接着做' : '已停下 · 说「继续」恢复运动')
    this.render()
  }
  resume() {
    const branch = this.history.frozen && this.history.position < this.history.frames.length - 1
    this.history.resume()
    this.stopped = false
    this.manualAt = this.now
    if (!branch) this.rig.only = undefined
    else this.persist()
    this.hooks.resetIdle()
    this.render()
  }
  undo() {
    if (this.history.frozen || this.bridge.other) {
      this.note('请先恢复时间')
      return
    }
    this.release()
    const label = this.edits.undo()
    if (!label) {
      this.note('暂无可撤销的编辑')
      return
    }
    this.cancelGoal()
    this.select(0)
    if (label === '姿态') {
      this.guide.cancel()
      this.composer.stop()
      this.rig.only = undefined
    }
    if (label === '力场') this.gravityChanged()
    this.note('已撤销 · ' + label)
    this.render()
  }
  startEvent(name: EventName) {
    if (this.view.kind === 'wave') return
    this.wake()
    this.cancelGoal()
    this.peer = undefined
    this.projection.active = false
    this.setTool('hand')
    this.manual = false
    this.rig.shape('原生')
    this.events.start(name)
    this.note('观察 · ' + name)
  }
  startGoal(kind: Goal, id?: number) {
    if (this.view.kind === 'wave') return
    this.cancelGoal()
    this.wake()
    const p = dist(this.cursor, zero()) < 2.54 ? this.cursor : zero()
    const target =
      id ?? (this.world.state.drops.some((v) => v.id === this.objectId) ? this.objectId : undefined)
    const counter = this.world.state.counter
    if (!this.planner.start(kind, this.world, p, target)) return this.note('没有可用的目标')
    if (this.world.state.counter > counter) {
      this.edits.objectsBeforeCreation(this.world, this.world.state.counter)
      this.select(this.world.state.counter)
    }
    this.lastResult = ''
    this.setTool('hand')
    this.note('目标 · ' + kind)
  }
  acoustic(level: number, pitch: number) {
    if (level > 0.24 && this.level <= 0.24 && this.clock - this.lastNoise > 0.27 && this.learning) {
      evolve(this.profile.traits, 'music', level)
      this.persist()
    }
    this.level = limit(level)
    this.pitch = pitch
    if (level > 0.07) this.lastNoise = this.clock
  }
  assigned(id: number) {
    const name = this.profile.bindings.find((b) => b.id === id)?.take,
      t = this.profile.takes.find((t) => t.name === name)
    if (!t) return false
    this.wake()
    this.composer.play(t)
    this.note('记起了 · ' + t.name)
    return true
  }
  private pos(p: XY): XY {
    return { x: (p.x - this.view.cx) / this.view.factor, y: (this.view.cy - p.y) / this.view.factor }
  }
  stroke(d: Drawing, raw: Point[]) {
    const wave = this.view.kind === 'wave'
    if (wave && !this.mimicry.present(raw, innerWidth, innerHeight, this.resting)) return
    this.lastPath = raw.map((p) => this.pos(p))
    if (!this.learning) return
    {
      const m = this.profile.mind
      const outside = wave && this.lastPath.some((p) => Math.abs(p.x) > 16 || Math.abs(p.y) > 16)
      const path = outside ? d.points.map((p) => ({ x: p.x, y: -p.y })) : this.lastPath
      const sample = this.learnTrace(path, wave ? 'demonstration' : 'pointer')
      experience(m, 'imitation', 1)
      this.dialogue.event(this, 'stroke', 0, sample?.id)
      if (wave) this.referTo(d, sample?.id)
    }
    this.profile.drawings.push(d)
    if (this.profile.drawings.length > 12) this.profile.drawings.shift()
    this.gesture = undefined
    this.guide.cancel()
    this.interruptEvent()
    this.cancelGoal()
    this.stopped = false
    this.cache = undefined
    this.speed = 1
    this.rig.direction = 1
    this.composer.stop()
    evolve(this.profile.traits, 'draw', limit(1.2 / d.duration))
    this.persist()
  }
  perform(m: Motion, u: number, amount: number) {
    if (m.kind === 'draw') {
      if (this.view.kind === 'wave') {
        this.mimicry.replay(m, innerWidth, innerHeight, this.resting)
        return false
      }
      if (m !== this.cache) {
        this.cache = m
        this.scored = score(m, this.profile.variant, this.profile.drawings.at(-2))
      }
      this.signal = {
        score: this.scored,
        u: this.rig.direction < 0 ? 1 - u : u,
        amount,
        target: this.organ,
        reverse: this.rig.direction,
      }
    } else if (m.kind === 'open' || m.kind === 'fold')
      this.demo = {
        form: m.kind === 'open' ? '绽放' : '防御',
        weight: amount,
        pulse: 0,
        scan: u,
        roll: amount * (m.kind === 'open' ? -0.38 : 0.35),
      }
    return this.organ === 'all' || this.organ === 'filament'
  }
  private referTo(draw: Drawing, sample?: number) {
    const response = this.mimicry.impression
    if (!response) return
    this.guide.clearRepeat()
    this.dialogue.observe(this.clock, draw, response, sample)
  }
  imitate(draw?: Drawing, variant = this.profile.variant, byEvent = false, sample?: number) {
    const recent = this.view.kind === 'wave' ? this.dialogue.recentTrace(this.clock) : undefined
    draw ??= recent?.draw ?? this.profile.drawings.at(-1)
    if (!draw) {
      this.note('请先按住 Shift 画一笔。')
      return
    }
    if (this.view.kind === 'wave') {
      if (!byEvent) this.wake()
      if (!byEvent || !this.mimicry.active) this.mimicry.replay(draw, innerWidth, innerHeight, this.resting)
      if (!byEvent) this.referTo(draw, sample ?? (recent?.draw === draw ? recent.sample : undefined))
      return
    }
    if (variant === '混合' && this.profile.drawings.length < 2) {
      this.note('再画一笔，就能让两段轨迹混合。')
      return
    }
    if (!byEvent) this.wake()
    this.gesture = {
      score: score(draw, variant, this.profile.drawings.at(-2)),
      u: 0,
      amount: 0,
      pos: 0,
      target: this.organ,
      reverse: 1,
      duration: limit(draw.duration * 1.35, 2.6, 9.5),
      loop: byEvent ? 1 : 2,
    }
    this.note('正在模仿 · ' + targets[parts.indexOf(this.organ)] + ' / ' + variant)
  }
  solid(kind: Kind) {
    if (this.view.kind === 'wave') return
    this.gesture = undefined
    this.bond.stopPlayback()
    const path = this.lastPath.length
      ? this.lastPath
      : (this.profile.drawings.at(-1)?.points.map((p) => ({ x: p.x * 1.72, y: -p.y * 1.72 })) ?? [])
    if (!path.length) {
      this.note('请先按住 Shift 画一笔。')
      return
    }
    const obj = this.world.solid(path, kind)
    if (!obj) {
      if (this.world.state.curves.length < 10) this.note('轨迹过短，未能形成物质。')
      return
    }
    this.edits.objectsBeforeCreation(this.world, obj.id)
    this.select(obj.id)
    this.setTool('hand')
    this.note('已凝结 · 试试拉动它')
  }
  grow(index: number) {
    const p = this.profile,
      root = this.lastJoint || [10, 25, 36, 16, 44, 63, 79, 118][p.growth.length % 8]
    const ok = buildOrgan(p.growth, organs[index], root, !!this.gift, p.drawings.at(-1))
    if (!ok) {
      this.note('材料或连接位置不足，请先回收器官。')
      return
    }
    this.rig.contact[root] = 1
    this.rig.core = 0.66
    this.rig.zoom = 0.79
    evolve(p.traits, 'grow', 0.55)
    this.note('接入 · ' + organs[index])
    this.persist()
  }
  pointed() {
    const p = this.lastPointer
    const id = this.view.pickPart?.(p.x, p.y)?.joint || this.lastJoint
    return this.rig.joints[id - 1]
  }
  double(e: MouseEvent) {
    if (this.hidden || this.stage === 2 || this.bond.panel.open || e.shiftKey) return false
    const pick = this.view.pickPart?.(e.clientX, e.clientY)
    if (!pick && !this.observation.focus) return false
    this.observation.toggle(this.pos({ x: e.clientX, y: e.clientY }))
    this.selected = pick?.joint ?? 0
    return true
  }
  release() {
    const t = this.touch
    if (t.id < 0) return
    const id = t.id,
      canvas = this.captureTarget
    this.captureTarget = undefined
    t.end()
    if (canvas?.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    this.hooks.resetIdle()
  }
  pointer(e: PointerEvent, canvas: HTMLCanvasElement) {
    if (this.hidden || this.bond.panel.open) return false
    const t = this.touch,
      down = e.type === 'pointerdown',
      move = e.type === 'pointermove',
      up = e.type === 'pointerup',
      s = this.world.state,
      b = this.rig
    const px = { x: e.clientX, y: e.clientY },
      p = this.pos(px)
    if (move || down) {
      this.cursor = p
      this.lastPointer = px
    }
    if (move && t.id < 0) {
      if (!this.blocksInput && this.clock - this.lastMove < 0.16) {
        const dx = limit(e.movementX / 55, -2, 2),
          dy = limit(-e.movementY / 55, -2, 2)
        s.fields.wind = { x: dx, y: dy }
        s.fields.gust = p
        s.fields.vortex = limit(0.91 * s.fields.vortex + (p.x * dy - p.y * dx) * 0.26, -5, 5)
        if (Math.abs(dx) + Math.abs(dy) > 0.17)
          for (const j of b.joints)
            if (j.organ === 'gill' && dist(b.projected[j.id], p) < 0.28) b.vibration[j.id] = 0.68
      }
      if (!this.blocksInput && !e.buttons) this.sense(p, Math.hypot(e.movementX, e.movementY) / 48)
      this.lastMove = this.clock
    }
    if (down) {
      if (t.id >= 0) return true
      if (this.view.kind !== 'wave' && this.ui.store.getState().quick) this.ui.store.setState({ quick: false })
      if (this.stopped && !this.history.frozen) return false
      this.movePath = []
      if (this.events.name && !this.events.manual && this.events.name !== '邀请' && !this.world.closest(p))
        this.interruptEvent()
      if (!this.blocksInput && (e.shiftKey || (e.button === 1 && !this.ui.open))) return false
      if (!this.history.frozen && !this.bridge.other && e.button === 0) {
        if (this.clock - this.beatStart > 1.32) {
          this.beatStart = this.clock
          this.tapped = 0
          this.beats = []
        }
        this.beats.push(this.clock - this.beatStart)
        this.tapped++
      }
      if (e.button !== 0) return false
      this.hooks.resetIdle()
      this.hooks.stopOrbit()
      this.manualAt = this.now
      this.select(0)
      t.begin(e.pointerId, 'view', p)
      if (!this.blocksInput) {
        const hit = this.view.touchAt?.(px.x, px.y)
        if (hit) {
          this.lastJoint = hit.joint
          b.contact[hit.joint] = 1
          this.perceiveBody()
          this.imprint.pulse(p, .6)
        }
      }
      this.captureTarget = canvas
      canvas.setPointerCapture(e.pointerId)
      return true
    }
    if (t.id !== e.pointerId) return false
    if (!move && !up) {
      this.release()
      return true
    }
    t.move(p)
    if (move && t.moved) {
      this.observation.angle += e.movementX * 0.008
      this.observation.pitch = limit(this.observation.pitch + e.movementY * 0.008, -1.4, 1.4)
    }
    if (up) this.release()
    return true
  }
  private rules(dt: number, f: Frame, calm: number) {
    const b = this.rig,
      active = evaluateRules(this.profile.rules, {
        distance: Math.hypot(this.cursor.x, this.cursor.y),
        level: this.level,
        pitch: this.pitch,
        speed: f.speed,
        taps: this.tapped,
        x: this.cursor.x,
        idle: calm,
      })
    for (const { r, value: v } of active) {
      switch (r.output) {
        case 'open':
        case 'fold':
        case 'wave':
          for (const j of b.select(r))
            b.extra[j.id] =
              r.output === 'open'
                ? v
                : r.output === 'fold'
                  ? -v * 0.42
                  : v * (0.49 + 0.46 * Math.sin(this.clock * 5 - j.t * 12))
          break
        case 'spin':
          if (!b.turning) b.roll += dt * v * 3 * b.direction
          break
        case 'height':
          f.panY -= this.view.factor * v * 0.92
          break
        case 'pulse':
          f.impulse = Math.max(f.impulse, v)
          b.radius = Math.max(b.radius, v)
          break
        case 'reverse':
          if (!b.turning && this.clock - this.lastRule > 0.5) {
            this.lastRule = this.clock
            b.direction *= -1
            if (!b.spin) b.spin = 1.1
          }
          break
        case 'follow':
          f.pitch += this.cursor.y * 0.12
          f.yaw += this.cursor.x * 0.12
          break
        case 'play': // Archived play rules must not recreate liquid objects.
          break
        case 'stop':
          if (!b.turning) b.spin = 0
          break
      }
    }
    if (this.tapped >= 3 || this.clock - this.beatStart > 1.32) this.tapped = 0
  }
  private directEvent(dt: number, f: Frame, quiet: boolean) {
    if (this.view.kind === 'wave') return
    const e = this.events,
      b = this.rig,
      p = this.profile
    const enabled =
      !f.reduced &&
      !this.stopped &&
      !this.bond.busy &&
      !this.peer &&
      !this.planner.task &&
      !this.composer.playing &&
      !this.history.frozen &&
      this.touch.id === -1 &&
      this.stage < 2
    const live =
      enabled &&
      (!this.manual || e.manual) &&
      (!this.ui.open || e.manual) &&
      (!this.gift || e.manual || e.name === '赠礼')
    if (!live && e.name && !e.manual && this.bond.busy) this.interruptEvent()
    const was = e.name
    const act = e.update(
      live ? dt : 0,
      live || !!e.name,
      quiet && !this.gesture,
      !!p.drawings.length,
      p.traits.experience >= 5,
      p.traits.curiosity,
    )
    if (!act) {
      if (was && !e.name) {
        this.selected = 0
        this.world.state.drops = this.world.state.drops.filter((v) => v.id > 0)
        if (was === '修复') this.persist()
      }
      return
    }
    if (this.lastEvent !== e.stamp) {
      this.eventStep = 0
      this.lastEvent = e.stamp
      this.selected = 0
      if (e.name === '邀请' && this.view.locate && this.view.pickPart) {
        const visible: number[] = []
        for (const id of [2, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46, 50, 54]) {
          const a = this.view.locate(id),
            j = this.view.pickPart(a.x, a.y)?.joint
          if (j && visible.every((i) => dist(b.projected[i], b.projected[j]) > 0.51)) visible.push(j)
          if (visible.length >= 4) break
        }
        if (visible.length >= 3) e.target = visible.slice(0, 3 + (e.cycle % 2))
      }
    }
    const t = e.elapsed
    f.sweep = act.scan
    this.selected = e.name === '邀请' ? e.spot : 0
    if (e.name === '排练' && p.drawings.length && t > 1 + this.eventStep * 5.5 && this.eventStep < 3) {
      this.imitate(
        p.drawings.at(-1),
        (['忠实', p.traits.calm < 0.45 ? '放大' : '立体', p.drawings.length > 1 ? '混合' : '变奏'] as const)[
          this.eventStep++
        ],
        true,
      )
      if (this.gesture) this.gesture.duration = 4.7
    }
    if (e.name === '校准') {
      const scan = act.scan * 1.2 - 0.1
      for (const j of b.joints) {
        const k = Math.exp(-((j.t - scan) ** 2) / 0.004) * act.weight
        b.contact[j.id] = k
        b.extra[j.id] = k * 0.47
      }
      f.targetX = this.view.cx + Math.cos(2 * Math.PI * scan) * this.view.factor * 1.8
      f.targetY = this.view.cy - Math.sin(2 * Math.PI * scan) * this.view.factor * 1.8
      f.reach = act.weight
    }
    if (e.name === '修复') maintain(p.wear, b.joints, act.scan, dt)
    if (e.name === '赠礼' && t > 4 && this.eventStep === 0) {
      this.guide.lab.make()
      this.eventStep++
    }
    if (e.name === '邀请' && e.spot) {
      b.contact[e.spot] = 1 + 0.8 * Math.sin(8 * t)
      b.extra[e.spot] = 0.79
      const target = b.projected[e.spot]
      f.targetX = this.view.cx + target.x * this.view.factor
      f.targetY = this.view.cy - target.y * this.view.factor
      f.reach = act.weight
    }
    if (e.name === '拆解' && t > 4 && t < 11)
      for (const j of b.joints) b.contact[j.id] = limit(1 - Math.abs(j.t - (t - 4) / 7) * 12)
    return act
  }
  private capture(f: Frame, privateState = true): Snapshot {
    const b = this.rig
    const continuation = privateState
      ? {
          motor: b.dynamics(),
          gesture: this.gesture,
          sequence: this.guide.snapshot(),
          take: this.composer.position(),
          playback: this.bond.playbackState(),
          event: { ...this.events },
          step: this.eventStep,
          speed: this.speed,
          manual: this.manual,
          stopped: this.stopped,
          projection: this.projection.active,
          fixed: this.projection.fixed,
          opened: this.story.opened,
          randomTime: this.nextAdaptation,
          autonomous: this.autoTask,
        }
      : undefined
    return {
      t: this.clock,
      continuation,
      pose: b.snapshot(),
      world: this.world.state,
      growth: this.profile.growth,
      peer: this.peer,
      gift: this.gift,
      mission: this.planner.task,
      door: this.story.door,
      energy: f.impulse,
      echo: {
        drive: b.drive,
        offsets: b.offsets,
        turn: b.rotate,
        lift: b.height,
        zoom: b.scale,
        yaw: b.facing,
        shift: b.pan,
      },
      tip: [
        f.reach,
        (f.targetX - this.view.cx) / this.view.factor,
        (f.targetY - this.view.cy) / this.view.factor,
      ],
      base: [f.time, f.open, f.split, f.yaw, f.pitch, f.roll, f.liquid, f.under, f.zoom],
    }
  }
  load(entry: Snapshot) {
    const snap = structuredClone(entry)
    this.incoming = snap
    // Freeze loads the most recent sampled pose, a fraction of a second behind
    // the live clock. Only a real seek to an older frame invalidates the response.
    const seeking = this.history.frozen && this.history.position < this.history.frames.length - 1
    if (seeking) this.mimicry.reset()
    if (snap.t < this.clock) {
      this.edits.clear()
      this.episode.reset()
      this.agency.finish()
      this.clearAutoPose()
      this.gaze = zero()
      this.imprint.clear()
      if (this.view.kind !== 'wave' || !this.history.frozen || seeking) this.dialogue = new Dialogue()
      this.morphology = new Morphology()
      this.autoTask = false
      this.lastAuto = 0
      this.assistAt = -10
      this.movePath = []
      this.select(0)
      this.lastResult = ''
    }
    this.clock = snap.t
    this.world.load(snap.world, true)
    this.profile.growth = snap.growth
    this.gift = snap.gift
    this.peer = snap.peer
    this.story.door = snap.door
    this.planner.task = snap.mission
    this.autoTask = !!snap.continuation?.autonomous && !!snap.mission
    this.rig.restore(snap.pose, true)
    this.rig.drive.set(snap.echo.drive)
    this.rig.offsets.set(snap.echo.offsets)
    const c = snap.continuation
    if (c) {
      this.rig.reanimate(c.motor)
      this.gesture = this.view.kind === 'wave' ? undefined : c.gesture
      this.guide.restore(c.sequence)
      this.composer.seek(c.take, this.profile.takes)
      this.bond.restorePlayback(c.playback)
      Object.assign(this.events, c.event)
      this.lastEvent = this.events.stamp
      this.eventStep = c.step
      this.speed = c.speed
      this.manual = c.manual
      this.stopped = c.stopped
      this.projection.active = c.projection
      this.projection.fixed = c.fixed
      this.story.opened = c.opened
      this.nextAdaptation = c.randomTime
    } else {
      this.projection.active = snap.world.shadowPath.length > 0
      this.gesture = undefined
      this.guide.cancel()
      this.composer.stop()
    }
  }
  update(dt: number, f: Frame, phase: number, calm: number, availableNow: boolean, viewHeld = this.touch.id >= 0) {
    if (this.hidden) {
      f.runtime = undefined
      return
    }
    this.stage = phase
    const v = this.view,
      b = this.rig,
      c = this.cursor
    if (this.bridge.other && this.bridge.incoming) {
      this.load(this.bridge.incoming.state)
      this.bridge.incoming = undefined
    }
    const frozen = this.history.frozen || this.bridge.other,
      h = frozen ? 0 : dt
    this.clock += h
    this.highWater = Math.max(this.clock, this.highWater)
    this.now += dt
    this.tickCount++
    if (
      this.manual &&
      this.now - this.manualAt > 5 &&
      !this.ui.open &&
      !this.hold &&
      !this.composer.recording &&
      !this.composer.playing &&
      !this.guide.busy &&
      !b.articulating &&
      !this.gesture &&
      !this.stopped &&
      !b.only &&
      !b.spin &&
      !b.moving.size
    )
      this.manual = false
    if (this.tickCount % 2 === 0 && v.locate)
      for (const j of b.joints) {
        const pos = v.locate(j.id)
        const p = b.projected[j.id]
        p.x = (pos.x - v.cx) / v.factor
        p.y = (v.cy - pos.y) / v.factor
        p.z = pos.z
      }
    if (!frozen && !this.stopped) {
      this.guide.tick(dt)
      if (this.history.frozen) return
    }
    const p = this.profile,
      s = this.world.state,
      fields = s.fields,
      touch = this.touch
    const step = f.reduced ? 0 : h,
      manual = this.manual || this.bond.busy || this.mimicry.active || this.ui.open || this.stopped
    let act: Perform | undefined,
      echo = this.signal
    if (!frozen) {
      act = this.demo ?? this.directEvent(h, f, availableNow && calm > 3.1)
      const g = this.gesture
      if (g && !this.stopped) {
        g.pos += (h * this.speed) / g.duration
        const u = g.pos % 1
        g.u = g.reverse < 0 ? 1 - u : u
        g.amount = unit(u * 9) * unit((1 - u) * 8)
        if (g.pos >= g.loop) this.gesture = undefined
        else echo = g
      }
      if (!this.stopped) {
        this.animateField(h, f)
        this.autonomy(h, f, availableNow && !act && !echo && !this.mimicry.active, viewHeld)
        this.rules(h, f, calm)
        this.planner.tick(h, this.world, b, c, p.growth)
        this.projection.tick(s, b, h)
        if (this.peer)
          interact(
            this.peer,
            b,
            step,
            Math.max(f.impulse, this.level),
            this.planner.task ? undefined : this.world,
          )
        this.composer.apply(h, b, this.speed)
        if (this.composer.full) this.guide.action('record')
        if (p.growth.length) {
          const n = p.growth.length
          grow(p.growth, h, this.level, fields.wind, f.impulse)
          if (n !== p.growth.length) this.persist()
        }
        if (this.gift) {
          const g = this.gift
          g.age += h
          if (g.age < 3.6 && !(this.touch.id >= 0 && this.touch.kind === 'gift') && !this.peer)
            g.x = unit((g.age - 0.38) / 2.75) * 1.18
        }
        this.story.tick(h, this.events.serial, phase)
        this.world.step(h)
        if (s.signal > 0.12 && this.planner.task?.id) b.vibration[this.planner.task.id] = s.signal * 0.36
        this.evaluate(h)
      }
      const wind = {
        x: fields.wind.x * 0.52 + fields.gravity.x * 0.052,
        y: fields.wind.y * 0.52 + (fields.gravity.y + 3) * 0.052,
      }
      const bias = (p.traits.openness - 0.5) * 1.4
      b.advance(h, {
        time: this.clock,
        speed: this.speed * (manual ? 1 : 1.2 - 0.4 * p.traits.calm),
        level: this.level,
        pitch: this.pitch * 0.01,
        breeze: wind,
        gesture: echo,
        performance: act,
        reduced: f.reduced,
        bias,
        wear: p.wear,
        locked: this.stopped,
      })
      if (act) f.zoom *= 1 - 0.114 * act.weight
      if ((manual || act || echo) && phase < 2) {
        f.open *= 0.15
        f.split *= 0.1
        f.roll *= 0.1
        f.reflex *= 0.24
      }
      if (this.stopped) {
        f.speed = 0
        f.open = f.split = f.reflex = f.pressure = f.flare = f.driftWeight = 0
        f.sweep = -1
        f.bands.fill(0)
        f.response = 0
        f.reach = 0
      }
      f.roll += b.rotate
      f.yaw += b.facing
      f.pitch += b.pitch
      f.zoom *= b.scale * (this.peer ? 0.49 : 1) * (echo?.target === 'all' ? 1 - 0.13 * echo.amount : 1)
      if (echo && (echo.target === 'all' || echo.target === 'filament')) {
        const q = echo.score[Math.round(echo.u * (echo.score.length - 1))]
        f.targetX = v.cx + q.x * 1.55 * v.factor
        f.targetY = v.cy - q.y * 1.55 * v.factor
        f.reach = echo.amount
      } else if (b.tracking || b.reach > 0.02) {
        f.targetX = v.cx + (b.tracking ? c.x : 1.9 + 0.61 * Math.sin(b.motor)) * v.factor
        f.targetY = v.cy - (b.tracking ? c.y : 0.3 + 0.49 * Math.cos(b.motor)) * v.factor
        f.reach = b.reach
      }
      if (
        !this.stopped &&
        this.clock > this.nextAudio &&
        this.voice.active &&
        !this.speech.active &&
        this.clock - this.lastNoise > 0.37
      ) {
        let loud = 0,
          id = 0
        for (const j of b.joints)
          if (Math.abs(b.velocities[j.id]) > loud) {
            loud = Math.abs(b.velocities[j.id])
            id = j.id
          }
        if (loud > 0.62 || s.signal > 0.21) {
          const q = b.joints[id - 1],
            hz = s.signal > 0.21 ? 160 : q?.organ === 'gill' ? 1730 : q?.organ === 'vane' ? 950 : 420
          const pan = limit((q?.x ?? 0) * 0.5, -1, 1)
          this.voice.chime(hz, hz * 0.52, 0.18, 0.019 + 0.021 * limit(loud * 0.26), pan)
          this.voice.chime(hz * 2.3, hz, 0.08, 0.036, pan, 0, true)
          this.nextAudio = this.clock + 0.153
        }
      }
      this.history.record(dt, () => this.capture(f))
    } else if (this.incoming) {
      const a = this.incoming
      ;[f.time, f.open, f.split, f.yaw, f.pitch, f.roll, f.liquid, f.under, f.zoom] = a.base
      f.impulse = a.energy
      f.wake = f.speed = 0
      f.reach = a.tip[0]
      f.targetX = v.cx + a.tip[1] * v.factor
      f.targetY = v.cy - a.tip[2] * v.factor
      f.dt = 0
      f.pressure = f.flare = f.reflex = f.response = 0
      f.sweep = -1
      f.bands.fill(0)
      if (this.bridge.other) {
        if (this.bridge.mode === '背面') f.yaw += Math.PI
        this.observation.cut = this.bridge.mode === '剖视'
      }
    }
    this.signal = this.demo = undefined
    this.observation.step(dt, f.reduced)
    const camera = this.observation
    f.panX += camera.dx * v.factor
    f.panY -= camera.dy * v.factor
    f.zoom *= camera.zoom
    f.yaw += camera.angle
    f.pitch += camera.pitch
    if (camera.cut) {
      f.x = this.lastPointer.x
      f.y = this.lastPointer.y
    }
    const link = this.bridge.link(v.cx, v.cy, v.factor)
    if (link) {
      const pull = limit((Math.hypot(link.x, link.y) - 3) * 0.053, 0, 0.37)
      f.panX += Math.sign(link.x) * pull * v.factor
      // A moving cursor in the witness makes the tendril reach through the join.
      const remote = this.bridge.remote()
      if (remote && !this.blocksInput && !this.touch.held && !echo) {
        f.reach = 0.9
        f.targetX = v.cx + limit(link.x + remote.x, -3.8, 3.8) * v.factor
        f.targetY = v.cy - limit(link.y + remote.y, -2.4, 2.4) * v.factor
      }
    }
    const flow = force(fields, zero(), 0.36)
    const coreBias = {
      x: limit(flow.x * 0.028 + fields.wind.x * 0.044, -0.35, 0.35),
      y: limit((flow.y + 3) * 0.028 + fields.wind.y * 0.041, -0.35, 0.35),
    }
    const presentation = this.gift && !this.peer ? unit((this.gift.age - 0.38) / 2.75) : 0
    const body: RuntimeFrame = {
      still: frozen || this.stopped,
      resting: this.resting,
      mimic: v.kind === 'wave'
        ? this.mimicry.advance(this.stopped ? 0 : h, innerWidth, innerHeight, this.resting, f.reduced)
        : undefined,
      suspension: b.gravityLift,
      scale: b.scale,
      yaw: b.facing,
      bodyOffset: { x: b.pan, y: b.height + b.gravityLift },
      selectedObject: this.objectId,
      field: this.ui.store.getState().imprint && !f.reduced ? this.imprint.frame : undefined,
      presentation,
      drive: b.drive,
      offsets: b.offsets,
      warmth: this.level,
      core: b.radius * (0.61 + (0.39 * available(p.growth, !!this.gift)) / 100),
      coreFlux: b.motor * b.flux,
      coreBias,
      energy: f.impulse,
      twist: b.twist,
      lamp: fields.lamp,
      cut: camera.radius,
      world: s,
      ghosts: this.history.slices(),
      growth: p.growth,
      peer: this.peer,
      gift: this.gift,
      door: this.story.door,
      shadow: this.projection.active ? 1 : 0,
      highlight: touch.held || this.selected,
      peerLink: link,
      orbit: b.rotate,
      clock: this.clock,
      witness: this.bridge.other,
    }
    f.runtime = body
    this.bridge.tick(c, () => ({
      state: this.capture(f, false),
      camera: { yaw: f.yaw, pitch: f.pitch },
      ratio: devicePixelRatio,
      mouse: c,
    }))
    if (this.now > this.refresh) {
      publishMeter(this, f.zoom)
      const t = this.planner.task,
        m = p.mind
      const activity = frozen
        ? '时间冻结'
        : this.stopped
          ? '已停止'
          : this.mimicry.activity ?? (this.touch.id >= 0
            ? '接触'
            : this.assisted
              ? '共同承重'
              : this.imprint.frame.prediction.length > 2
                ? '意识残影'
                : t
                  ? t.kind + ' · ' + t.status
                  : this.gesture || this.bond.imitating
                    ? '模仿'
                    : this.rig.spin
                      ? '旋转'
                      : (this.motive ?? '感知'))
      // Count retained traces here, not just patterns observed more than once.
      const traces = v.kind === 'wave' ? m.traces.length : m.traces.filter((t) => t.hits > 1).length
      const evidence = `轨迹 ${traces}  /  命名 ${m.words.length}`
      const hint = frozen ? '拖动观察 · 按 T 继续'
        : this.stopped ? '输入「继续」恢复运动'
        : this.imprint.frame.prediction.length > 2 ? '顺着残影继续，或试着改变方向'
        : this.clock - this.lastMove < 2.4 && dist(this.cursor, zero()) < 2
          ? '轻触回应 · 双击局部观察'
          : '拖动旋转 · 滚轮缩放 · Shift + 拖动示范轨迹'
      const a = this.ui.store.getState(),
        gravity = gravityText(fields.gravity)
      if (activity !== a.activity || hint !== a.hint || evidence !== a.evidence || gravity !== a.gravity)
        this.ui.store.setState({ activity, hint, evidence, gravity })
      if (a.dock && this.now > this.nextReview) {
        this.review()
        this.nextReview = this.now + 0.5
      }
      this.refresh = this.now + 0.14
    }
  }
}
