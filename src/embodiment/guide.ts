import type { MorphosisRuntime } from '../runtime/director'
import { limit, type Pose } from '../runtime/types'
import { LabActions } from '../runtime/labActions'
import type { LabAction } from '../bridge/workbench'
import { type Command, isRotation, Language } from './language'
import { install } from '../adaptation/rules'
import { circle } from '../adaptation/projection'
import { organs } from '../genesis/growth'
import { evolve } from '../genesis/evolution'
export { readArchive, type ExtendedArchive } from '../runtime/labActions'

// The front view looks down the Z axis. Positive roll is counterclockwise.
function resolveSpinDirection(c: Command) {
  if (/顺时针/.test(c.text)) return -1
  if (/逆时针|反时针/.test(c.text)) return 1
  return c.side === 'left' ? 1 : c.side === 'right' ? -1 : 0
}

function turnLabel(degrees: number) {
  const direction = degrees < 0 ? '顺时针' : '逆时针'
  return direction + '旋转 ' + Number(Math.abs(degrees).toFixed(2)) + '°'
}

// Conditions contain data only: a paused or rewound sequence must survive structuredClone.
type Completion =
  { kind: 'rotation' } | { kind: 'playback' } | { kind: 'hinges'; ids: number[]; remaining: number }

export class Guide {
  readonly language = new Language()
  private queue: Command[] = []
  private waiting: Completion[] = []
  private delay = 0
  private temporary?: { pose: Pose; remaining: number; keepRotation: boolean }
  readonly lab: LabActions
  private lastCommand?: Command
  private r: MorphosisRuntime
  constructor(runtime: MorphosisRuntime) {
    this.r = runtime
    this.lab = new LabActions(runtime)
  }
  get busy() {
    return this.queue.length > 0 || !!this.temporary
  }
  get takeNames() {
    return this.r.profile.takes.map((take) => take.name)
  }
  snapshot() {
    return {
      queue: this.queue,
      waiting: this.waiting,
      delay: this.delay,
      temporary: this.temporary,
      last: this.lastCommand,
      context: this.language.last,
    }
  }
  restore(s: ReturnType<Guide['snapshot']>) {
    this.queue = s.queue.slice()
    this.waiting = s.waiting.map((condition) => ({ ...condition }))
    this.delay = s.delay
    this.temporary = s.temporary && { ...s.temporary }
    this.lastCommand = s.last
    this.language.last = s.context
  }
  // Cancelling a queue is not the same as forgetting the last repeat target.
  clearRepeat() {
    this.lastCommand = undefined
    this.language.last = undefined
  }
  cancel() {
    this.queue = []
    this.waiting = []
    this.delay = 0
    this.temporary = undefined
  }
  say(text: string) {
    const r = this.r
    if (r.bridge.relay(text)) {
      if (r.bridge.linked) r.note('已送往主窗口')
      return
    }
    const raw = text.trim()
    if (!raw) return
    if (r.view?.kind === 'wave' && /水银|液滴|液态|外骨骼|甲片|外甲|拆解|解构|剖视|分离核心|托盘|接住|承接|一起吧|我来?帮你|弧轨|锁定关节|神经丝|感知鳃/.test(raw)) {
      r.note('这里可以轻触、旋转，或按住 Shift 画一笔。')
      return
    }
    if (r.dialogue?.handle(raw, r)) return
    const cmds = this.language.parse(raw, this.takeNames)
    if (!cmds.length) {
      if (
        r.dialogue &&
        (!this.language.issue || this.language.issue.startsWith('无法识别动作')) &&
        r.dialogue.unfamiliar(raw, r)
      )
        return
      r.note('未执行 · ' + (this.language.issue || '「' + raw.slice(0, 36) + '」不是明确的动作指令'))
      return
    }
    // Immediate corrections leave the current timeline intact. A delayed stop stays on it.
    const first = cmds[0]
    const correction = ['hold', 'resume', 'slower', 'faster', 'reverse'].includes(first.verb)
    if (!first.wait && (first.verb === 'stop' || (cmds.length === 1 && correction))) {
      this.execute(first)
      return
    }
    this.cancel()
    this.queue = cmds
    this.delay = first.wait ?? 0
    this.tick(0)
    r.render()
  }
  tick(dt: number) {
    const rig = this.r.rig
    if (rig.completedTurn !== undefined) {
      this.r.note('已完成 · ' + turnLabel(rig.completedTurn))
      rig.completedTurn = undefined
    }
    const temporary = this.temporary
    if (temporary) {
      temporary.remaining -= dt
      if (temporary.remaining <= 1e-9) {
        rig.restore(temporary.pose, false, temporary.keepRotation)
        this.temporary = undefined
      }
    }
    if (!this.queue.length) return
    this.delay -= dt
    if (this.delay > 1e-9 || !this.ready(dt)) return
    this.performGroup()
  }
  private ready(dt: number) {
    const { rig, composer } = this.r
    for (const condition of this.waiting) {
      if (condition.kind === 'rotation' && rig.turning) return false
      if (condition.kind === 'playback' && composer.playing) return false
      if (condition.kind !== 'hinges' || rig.settled(condition.ids)) continue
      // A pinned hinge cannot converge. Do not keep the next step queued indefinitely.
      condition.remaining -= dt
      if (condition.remaining <= 0) {
        this.cancel()
        this.r.note('编排已中断 · 关节未能到位，请检查锁定或约束')
      }
      return false
    }
    return true
  }
  private performGroup() {
    const group = [this.queue.shift()!]
    while (this.queue[0]?.parallel) group.push(this.queue.shift()!)
    const keepRotation = group.some(isRotation)
    const pending: Completion[] = []
    for (const command of group) {
      const condition = this.execute(command, keepRotation)
      if (condition) pending.push(condition)
    }
    this.waiting = []
    const next = this.queue[0]
    if (!next) return
    // Explicit offsets start at group onset, not after a long turn or a replay finishes.
    if (next.wait !== undefined) {
      this.delay = next.wait
      return
    }
    this.waiting = pending
    const fallback = pending.length ? 0 : (group[0].order ? 2.17 : 1.12) / group[0].rate
    this.delay = this.temporary?.remaining ?? fallback
  }
  private playTake(c: Command, keepRotation: boolean): Completion | undefined {
    const r = this.r
    const take = r.profile.takes.find((item) => item.name === c.takeName)
    if (!take) {
      r.note('未执行 · 找不到录制动作「' + c.takeName + '」')
      this.cancel()
      return
    }
    r.wake(!c.parallel)
    r.edits?.pose(r.rig)
    r.composer.push(r.rig.snapshot())
    r.composer.play(take, {
      rate: c.rate,
      over: c.over,
      reverse: c.reverse,
      repeat: c.repeat,
      keepRotation: keepRotation || r.rig.spinRate !== undefined,
    })
    this.lastCommand = c
    const repeats = c.repeat ? ' × ' + c.repeat + ' 次' : ''
    r.note((c.reverse ? '正在倒放 · ' : '正在回放 · ') + take.name + repeats)
    return { kind: 'playback' }
  }
  private rotate(c: Command): Completion | undefined {
    const rig = this.r.rig
    const degrees = c.degrees === undefined ? undefined : c.degrees * (c.repeat ?? 1)
    rig.startRotation(resolveSpinDirection(c), c.rate, degrees, c.over)
    const sign = Math.sign(rig.spin * rig.direction)
    const direction = sign < 0 ? '顺时针旋转' : '逆时针旋转'
    const label = degrees !== undefined ? turnLabel(sign * degrees) : direction
    const tempo = c.over ? ' · ' + c.over + ' 秒' : ' × ' + c.rate.toFixed(2)
    this.r.note('执行中 · ' + label + tempo)
    if (rig.turning) return { kind: 'rotation' }
  }
  private get controlsPlayback() {
    const { composer, rig } = this.r
    return composer.playing && (this.lastCommand?.verb === 'take' || rig.spinRate === undefined)
  }
  private adjustTempo(factor: number) {
    const r = this.r
    const { rig, composer } = r
    if (this.controlsPlayback) {
      const rate = composer.adjustTempo(factor, r.speed)
      if (rate === undefined) return
      if (this.lastCommand?.verb === 'take') this.lastCommand = { ...this.lastCommand, rate }
      r.note('回放速度 × ' + rate.toFixed(2))
    } else if (rig.spinRate !== undefined) {
      rig.spinRate = limit(rig.spinRate * factor, 0.28, 2.4)
      if (this.lastCommand && isRotation(this.lastCommand))
        this.lastCommand = { ...this.lastCommand, rate: rig.spinRate }
      r.note('转速 × ' + rig.spinRate.toFixed(2))
    } else {
      r.speed = limit(r.speed * factor, 0.28, 2.4)
      r.note('速度 × ' + r.speed.toFixed(2))
    }
  }
  private reverse() {
    const r = this.r
    const { rig, gesture } = r
    if (this.controlsPlayback) {
      r.composer.reverse()
      if (this.lastCommand?.verb === 'take')
        this.lastCommand = { ...this.lastCommand, reverse: !this.lastCommand.reverse }
      r.note('回放已反向')
    } else if (rig.spinRate !== undefined) {
      rig.reverseRotation()
      r.note('已反向 · 转速 × ' + rig.spinRate.toFixed(2))
    } else {
      rig.direction *= -1
      if (gesture) {
        gesture.pos = Math.floor(gesture.pos) + 1 - (gesture.pos % 1)
        gesture.reverse *= -1
      }
      r.note('已反向')
    }
  }
  private repeat(c: Command, keepRotation: boolean): Completion | undefined {
    const last = this.lastCommand
    if (this.r.view?.kind === 'wave' && this.r.blocksInput) {
      this.r.express('我停着。')
      return
    }
    if (!last) {
      const r = this.r
      if (r.view?.kind === 'wave') {
        const recent = r.dialogue.recentTrace(r.clock)
        if (!recent) r.express('能再示范一次吗？')
        else r.imitate(recent.draw)
      } else r.imitate()
      return
    }
    const repeat = c.repeat ?? last.repeat
    if (last.degrees && last.degrees * (repeat ?? 1) > 3600) {
      this.cancel()
      this.r.note('未执行 · 一次最多旋转 10 圈')
      return
    }
    const next = {
      ...last,
      correct: false,
      parallel: c.parallel,
      repeat,
      rate: c.rate === 1 ? last.rate : c.rate,
      reverse: c.reverse ?? last.reverse,
    }
    return this.execute(next, keepRotation)
  }
  private execute(c: Command, keepRotation = false): Completion | undefined {
    const r = this.r,
      b = r.rig,
      p = r.profile,
      k = c.verb
    // Also guard saved instructions and compound commands after parsing.
    if (r.view?.kind === 'wave' && ['liquid','goal','solid','light','shadow','cut','make','grow','recycle','peer','transfer','maintain'].includes(k)) {
      r.note('行波型暂不支持这个动作')
      return
    }
    if (k === 'rule' && c.rule) {
      c.rule.id = 1 + Math.max(0, ...p.rules.map((v) => v.id))
      const ok = install(p.rules, c.rule)
      r.persist()
      r.note(ok ? '本次已启用规则 · ' + c.text : '规则已满，先移除一条。')
      return
    }
    if (k === 'stop') {
      r.halt(c.text.includes('暂停'))
      return
    }
    if (k === 'undo') {
      r.undo()
      return
    }
    if (k === 'restore') {
      const rest = this.queue
      r.reset(false)
      this.queue = rest
      r.note('已恢复自然形态')
      return
    }
    if (k === 'hold') {
      r.halt(true)
      return
    }
    if (k === 'freeze' || k === 'rewind') {
      this.action(k)
      return
    }
    if (k === 'resume') {
      r.resume()
      r.note('继续')
      return
    }
    if (k === 'save') {
      this.lab.saveTake(
        c.text
          .replace(
            /^(请|帮我)?(保存|记住|记下来)(这个|现在的|当前|刚才的|这个样子|动作|姿势|姿态|命名为|叫做|叫|为)*/,
            '',
          )
          .replace(/^[:：]/, '')
          .slice(0, 28),
      )
      return
    }
    if (k === 'record' || k === 'finish') {
      if ((k === 'record') !== r.composer.recording) this.action('record')
      return
    }
    if (k === 'again') return this.repeat(c, keepRotation)
    if (k === 'take') return this.playTake(c, keepRotation)
    if (k === 'faster' || k === 'slower') {
      this.adjustTempo(k === 'faster' ? 1.45 : 0.67)
      return
    }
    if (k === 'reverse') {
      this.reverse()
      return
    }
    if (k === 'lock') {
      if (!r.lastIds.length) {
        r.note('先指定需要活动的关节。')
        return
      }
      b.only = new Set(r.lastIds)
      r.note('已锁定其余关节')
      return
    }
    return this.performMotion(c, keepRotation)
  }
  private articulate(c: Command, ids: number[]): Completion | undefined {
    const { rig, profile } = this.r
    const open = c.verb === 'open'
    const remaining = 1 - c.amount
    const adjust = (current: number, full = 1) => (open ? full * c.amount : current * remaining)
    if (c.organ === 'filament') rig.filament = adjust(rig.filament)
    else if (c.organ === 'core') rig.core = adjust(rig.core)
    else if (c.organ === 'spine') {
      rig.unlockSpine()
      rig.bend = adjust(rig.bend, 0.71)
      rig.twist = adjust(rig.twist, 0.58)
    } else {
      // A partial fold closes each hinge proportionally, including uneven learned poses.
      const fold = c.relative ? -c.amount : c.amount === 1 ? -0.14 : adjust
      const target = open ? c.amount * (c.organ === 'gill' ? 1.21 : 1.04) : fold
      rig.set(ids, target, c.relative, c.order, c.over)
      if (c.organ === 'all') {
        rig.filament = adjust(rig.filament)
        rig.core = adjust(rig.core, 0.78)
      }
      if (c.side === 'both' && c.organ === 'shell') {
        rig.core = open ? Math.max(rig.core, 0.38 * c.amount) : adjust(rig.core)
        rig.zoom = 1 - adjust(1 - rig.zoom, 0.21)
        // Release the underplates just after their corresponding outer hinge.
        for (const j of rig.joints) {
          if (j.organ !== 'gill' || rig.weight[j.id]) continue
          rig.target[j.id] = adjust(rig.target[j.id], 0.31)
          rig.delay[j.id] = 0.22 + j.t * 0.23
        }
      }
    }
    if (this.r.learning !== false) evolve(profile.traits, open ? 'open' : 'fold', c.amount * 0.44)
    this.r.persist()
    if (ids.length && !c.duration) return { kind: 'hinges', ids, remaining: c.over ? c.over + 1 : 4 / c.rate }
  }
  private performMotion(c: Command, keepRotation: boolean): Completion | undefined {
    const r = this.r,
      b = r.rig,
      p = r.profile,
      k = c.verb
    let hit = r.lastJoint
    if (c.side === 'here' && ['open', 'fold', 'wave', 'stretch', 'mimic'].includes(k)) {
      const part = r.pointed()
      if (!part) {
        r.note('请先把光标移到它的表面。')
        return
      }
      hit = r.lastJoint = part.id
      c.organ = part.organ
    }
    if (c.side === 'next' && !hit) {
      r.note('先轻触一个位置。')
      return
    }
    const selected = b.select(c, hit),
      ids = selected.map((j) => j.id)
    if (c.correct) {
      const previous = r.composer.undo()
      if (previous) b.restore(previous, true)
    }
    if (
      !c.parallel &&
      !['goal', 'light', 'shadow', 'solid', 'cut', 'make', 'grow', 'recycle', 'peer'].includes(k)
    ) {
      if (r.cancelGoal) r.cancelGoal()
      else r.planner.stop(r.world)
      r.projection.active = false
    }
    r.wake(!c.parallel && !['look', 'come', 'away', 'watch', 'light', 'cut', 'liquid'].includes(k))
    if (!['solid', 'goal', 'make', 'grow', 'recycle', 'peer'].includes(k)) r.edits?.pose(b)
    r.composer.push(b.snapshot())
    r.lastIds = ids
    if (b.only && ids.length && !ids.some((id) => b.only?.has(id))) b.only = undefined
    if (c.duration) {
      this.temporary = {
        pose: b.snapshot(),
        remaining: c.duration,
        keepRotation: keepRotation || b.spinRate !== undefined,
      }
    }
    if (r.view?.kind === 'wave' && ['look', 'come', 'away', 'watch', 'sleep', 'awake'].includes(k))
      this.lastCommand = c
    if (['open', 'fold', 'form', 'stretch', 'wave', 'spin', 'turn', 'mimic'].includes(k)) {
      this.lastCommand = c
      if (isRotation(c)) return this.rotate(c)
      r.speed = c.rate
    }
    r.note('已接收 · ' + c.text + (b.spinRate === undefined ? '' : ' · 转速 × ' + b.spinRate.toFixed(2)))
    if (k === 'open' || k === 'fold') return this.articulate(c, ids)
    if (k === 'form' && c.form) {
      b.shape(c.form)
      return
    }
    if (k === 'sleep' || k === 'awake') {
      b.shape(k === 'sleep' ? '休眠' : '原生')
      return
    }
    if (k === 'turn') {
      b.yaw += Math.PI
      b.tilt = 0.24
      return
    }
    if (k === 'wave') {
      if (c.organ === 'core') b.flux = 1.2
      else if (c.organ === 'filament') b.filament = 1
      else if (c.organ === 'spine') {
        b.unlockSpine()
        b.bend = 0.9
      } else ids.forEach((id) => b.moving.add(id))
      return
    }
    if (k === 'look') {
      b.roll += c.side === 'left' ? 0.65 : c.side === 'right' ? -0.65 : 0
      b.tilt = /上/.test(c.text) ? 0.59 : /下/.test(c.text) ? -0.59 : b.tilt
      return
    }
    if (k === 'stretch') {
      if (c.organ === 'filament') b.filament = c.amount
      else {
        b.unlockSpine()
        b.bend = 0.86 * c.amount
        b.twist = 1.67 * c.amount
      }
      return
    }
    if (k === 'come' || k === 'away') {
      b.zoom = limit(b.zoom + (k === 'come' ? 0.16 : -0.18), 0.4, 1.32)
      b.lift = k === 'come' ? 0.12 : 0
      return
    }
    if (k === 'watch') {
      b.tracking = true
      b.filament = 0.92
      return
    }
    if (k === 'mimic') {
      r.organ = c.organ
      if (c.variant) {
        p.variant = c.variant
        r.persist()
      }
      r.imitate()
      return
    }
    if (k === 'liquid') {
      b.core = 1
      b.flux = 0.95
      if (/分/.test(c.text)) r.createDrop(r.cursor)
      return
    }
    if (k === 'goal' && c.goal) {
      r.startGoal(c.goal)
      return
    }
    if (k === 'solid') {
      r.solid(
        /环/.test(c.text) ? 'ring' : /轨/.test(c.text) ? 'rail' : /膜/.test(c.text) ? 'membrane' : 'wire',
      )
      return
    }
    if (k === 'shadow') {
      r.projection.active = true
      r.projection.fixed = /别动|不动/.test(c.text)
      r.world.state.shadowGoal = /圆/.test(c.text) ? circle() : r.lastPath
      return
    }
    if (k === 'grow') {
      this.action(
        'grow',
        Math.max(
          0,
          organs.findIndex((a) => c.text.includes(a)),
        ),
      )
      return
    }
    if (k === 'transfer') {
      if (!r.peer) this.action('peer')
      this.action('pair', 3)
      return
    }
    if (k === 'maintain') r.startEvent('修复')
    else if (k === 'cut' || k === 'light') r.setTool(k)
    else if (k === 'peer' || k === 'make' || k === 'recycle') this.action(k)
  }
  action(key: LabAction, i = 0) {
    if (this.r.view?.kind === 'wave' && ['ball','demo','toggle','event','peer','make'].includes(key)) return
    this.lab.action(key, i)
  }
}
