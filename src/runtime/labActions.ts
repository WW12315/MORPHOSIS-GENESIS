import type { LabAction } from '../bridge/workbench'
import type { MorphosisRuntime } from './director'
import { zero } from './types'
import { events } from '../embodiment/events'
import { variants } from '../embodiment/motion'
import { forms } from '../embodiment/forms'
import { commands, parts } from './input'
import { goals } from '../adaptation/goals'
import { operate, operations, type Operation } from './operations'
import { circle } from '../adaptation/projection'
import { available, recycle } from '../genesis/material'
import { meet, modes } from '../genesis/peer'
import { artwork, forge } from '../genesis/creation'
import { download, edition, model, still } from '../genesis/export'
import { visitor, publicRecord } from '../genesis/exchange'
import { blank, validateProfile, validateGift, check } from './profile'
import { newborn } from '../genesis/evolution'
import { validate, emptyArchive } from '../symbiosis/memory'
import type { Archive } from '../symbiosis/learning'
export type ExtendedArchive = { version: 3; base: Archive; experience: ReturnType<typeof blank> }
export function readArchive(value: unknown, n: number): ExtendedArchive {
  const v = value as Omit<ExtendedArchive, 'version'> & { version: number }
  if (v.version === 3 || v.version === 2) {
    check(v.version === 2 || !!v.experience?.mind)
    const base = validate(v.base),
      experience = validateProfile(v.experience, n)
    experience.bindings = experience.bindings.filter((x) => base.words.some((w) => w.id === x.id))
    return { version: 3, base, experience }
  }
  check(v.version === 1)
  return { version: 3, base: validate(v), experience: blank(n) }
}

// Both a spoken instruction and its equivalent control enter this same dispatcher.
// Keep file reads, gesture-bound operations and history jumps out of the parser.
export class LabActions {
  private reading = ''
  private nameCounter = 0
  private r: MorphosisRuntime
  constructor(runtime: MorphosisRuntime) {
    this.r = runtime
  }
  saveTake(name = '') {
    const r = this.r,
      t = r.composer.finish() ?? { name: '', frames: [r.rig.snapshot()], period: 0.1 },
      p = r.profile
    if (p.takes.length >= 10) {
      r.note('动作记忆已满，请先移除一项。')
      return
    }
    const prefix =
      name || (t.frames.length === 1 ? '姿态 ' : '动作 ') + String(p.takes.length + 1).padStart(2, '0')
    t.name = prefix
    while (p.takes.some((v) => v.name === t.name)) t.name = prefix.slice(0, 24) + ' · ' + ++this.nameCounter
    p.takes.push(t)
    r.persist()
    r.note('动作已加入当前会话 · ' + t.name)
    r.render()
  }
  make() {
    const r = this.r,
      p = r.profile
    if (available(p.growth) < 12) {
      r.note('材料不足，请先回收一个器官。')
      return
    }
    const beats = r.bond.data.words.at(-1)?.samples.at(-1)?.beats ?? r.beats
    const g = (r.gift = forge(p.drawings.at(-1), beats, p.traits))
    p.gifts = p.gifts.filter((x) => x.code !== g.code)
    p.gifts.push(structuredClone(g))
    if (p.gifts.length > 9) p.gifts.shift()
    r.persist()
    r.note('凝成作品 · ' + String(g.code).padStart(6, '0'))
    r.render()
  }
  action(key: LabAction, i = 0) {
    const r = this.r,
      ui = r.ui,
      p = r.profile,
      b = r.rig,
      w = r.world,
      s = w.state
    if (key === 'close' || key === 'toggle') {
      r.show(key !== 'close' && !ui.open)
      return
    }
    if (key === 'page') {
      r.setTool('hand')
      return
    }
    if (key === 'voice') {
      if (r.speech.active) r.speech.stop()
      else ui.toggleConsent()
      return
    }
    if (key === 'say') {
      r.guide.say(commands[i])
      return
    }
    if (key === 'viewMode') {
      r.bridge.mode = r.bridge.mode === '背面' ? '剖视' : r.bridge.mode === '剖视' ? '同步' : '背面'
      r.note('当前观察 · ' + r.bridge.mode)
      return
    }
    if (r.bridge.other) {
      if (key === 'form') r.bridge.relay(forms[i] + '形态')
      else if (key === 'stop' || key === 'undo') r.bridge.relay(key === 'stop' ? '停' : '撤销')
      else r.note('请在主窗口编辑，或用下方的文字指令。')
      return
    }
    if (operations.includes(key as Operation)) return operate(r, key as Operation)
    if (key === 'imprint') {
      ui.store.setState((s) => ({ imprint: !s.imprint }))
      return
    }
    if (key === 'continue') {
      r.resume()
      r.note('继续活动')
      return
    }
    if (key === 'freeze' || key === 'rewind' || key === 'scrub') {
      if (key === 'freeze' && r.history.frozen) {
        r.resume()
        r.render()
        return
      }
      if (!r.history.frozen) {
        r.release()
        r.history.freeze()
      }
      const entry = r.history.seek(
        key === 'scrub' ? i : key === 'rewind' ? r.history.position - 37 : r.history.position,
      )
      if (entry) r.load(entry)
      if (key === 'scrub') {
        ui.timeline({
          frozen: r.history.frozen,
          limit: Math.max(0, r.history.frames.length - 1),
          pos: r.history.position,
        })
      } else r.render()
      r.note('时间冻结 · 拖动可观察，按 T 继续')
      return
    }
    if (key === 'ghost') {
      r.history.ghosts = !r.history.ghosts
      r.render()
      return
    }
    if (key === 'stop') {
      r.halt()
      return
    }
    if (key === 'undo') {
      r.undo()
      return
    }
    if (key === 'form') {
      r.guide.say(forms[i] + '形态')
      return
    }
    if (key === 'tool') {
      r.setTool(ui.tool(i))
      return
    }
    if (key === 'unpin') {
      b.constrained.clear()
      b.only = undefined
      r.note('关节已全部解锁')
      r.render()
      return
    }
    if (key === 'window') {
      r.bridge.open()
      r.render()
      return
    }
    if (key === 'disconnect') {
      r.bridge.close()
      r.render()
      return
    }
    if (key === 'record') {
      if (r.composer.recording) this.saveTake()
      else {
        if (p.takes.length >= 10) {
          r.note('动作记忆已满，请先移除一项。')
          return
        }
        r.wake(false)
        r.composer.record('', b.snapshot())
        r.note('录制中 · 最长 12 秒，再点一次保存。')
      }
      r.render()
      return
    }
    if (key === 'save') {
      this.saveTake()
      return
    }
    if (key === 'export' && r.gift) {
      const g = r.gift,
        stem = 'NOA-' + g.code
      try {
        if (i === 0) still(g)
        if (i === 1) download(stem + '.obj', model(g), 'text/plain')
        if (i === 2) download(stem + '.html', edition(g), 'text/html')
        if (i === 3) download(stem + '.object', JSON.stringify(artwork(g)))
      } catch {
        r.note('暂时无法生成文件。')
      }
      return
    }
    if (key === 'backup') {
      try {
        download(
          'NOA-Genesis.noa',
          JSON.stringify({
            version: 3,
            base: r.bond.copyArchive(),
            experience: validateProfile(p, b.joints.length),
          }),
        )
      } catch {
        r.note('档案尚未就绪，请稍后重试。')
      }
      return
    }
    if (key === 'share' || key === 'shareDraw') {
      download('NOA-Visitor.guest', JSON.stringify(publicRecord(p, key === 'shareDraw')))
      return
    }
    if (['load', 'importGift', 'readGuest'].includes(key)) {
      this.reading = key
      ui.pickFile?.()
      return
    }
    if (key === 'forgetName' || key === 'forgetPatterns') {
      const item = p.mind.words[i]
      if (key === 'forgetName' && !item) return
      if (
        !confirm(
          key === 'forgetName'
            ? '忘记「' + item.word + '」的关联？'
            : '清除未命名的轨迹和陌生信号关联？已命名的轨迹与显式教学会保留。',
        )
      )
        return
      if (key === 'forgetName') p.mind.words.splice(i, 1)
      else {
        p.mind.traces = p.mind.traces.filter((t) => p.mind.words.some((w) => w.sample === t.id))
        p.mind.cues = []
        r.imprint.clear()
        p.mind.unfinished = undefined
      }
      r.clearConversation()
      r.persist()
      r.render()
      r.note('已更新本次会话的关联')
      return
    }
    if (key === 'restoreBody') {
      if (!confirm('恢复原生身体，清除生长组织、结构变化和磨损？保留教学、命名与共同经历。')) return
      r.reset(false)
      p.growth = []
      p.wear.fill(0)
      p.mind.structure = { span: 0, reach: 0, tendon: 0 }
      r.morphology.reset()
      r.persist()
      r.render()
      r.note('已恢复身体，保留了经历')
      return
    }
    if (key === 'freshLife') {
      if (!confirm('创建新个体将替换此处的所有成长、关系、教学、命名与作品。请先导出完整档案。继续吗？'))
        return
      r.reset()
      r.profile = blank(b.joints.length)
      r.bond.importArchive(emptyArchive())
      r.persist()
      r.render()
      r.note('新个体已开始活动')
      return
    }
    if (key === 'newborn') {
      if (confirm('清除成长、命名、姿态、作品和规则？已有关系与声音信号记忆会保留。')) {
        r.reset()
        r.profile = blank(b.joints.length)
        r.persist()
        r.render()
      }
      return
    }
    r.wake(false)
    switch (key) {
      case 'organ':
        r.organ = parts[i]
        if (p.drawings.length) r.imitate()
        break
      case 'variant':
        p.variant = variants[i]
        if (p.drawings.length) r.imitate()
        break
      case 'imitate':
        r.imitate()
        break
      case 'seal':
      case 'ring':
      case 'solidRail':
        r.solid(key === 'ring' ? 'ring' : key === 'seal' ? 'wire' : 'rail')
        break
      case 'freezePose':
        r.hold = !r.hold
        r.note(r.hold ? '拖动后会保留关节位置。' : '已恢复弹性。')
        break
      case 'take':
        if (p.takes[i]) {
          r.wake()
          r.composer.push(b.snapshot())
          r.composer.play(p.takes[i])
          r.note('回放 · ' + p.takes[i].name)
        }
        break
      case 'deleteTake':
        if (!p.takes[i] || !confirm('删除动作「' + p.takes[i].name + '」及其绑定？')) return
        p.bindings = p.bindings.filter((v) => v.take !== p.takes[i]?.name)
        p.takes.splice(i, 1)
        break
      case 'bind': {
        const t = p.takes.at(-1),
          exists = p.bindings.some((a) => a.id === i)
        p.bindings = p.bindings.filter((a) => a.id !== i)
        if (t && !exists) p.bindings.push({ id: i, take: t.name })
        break
      }
      case 'event':
        r.startEvent(events[i])
        break
      case 'circle':
        r.edits.fields(r.world, r.projection)
        r.projection.active = true
        s.shadowGoal = circle()
        r.projection.fixed = false
        break
      case 'goal':
        r.startGoal(goals[i])
        break
      case 'stopGoal':
        r.cancelGoal()
        r.note('目标已取消')
        b.filament = 0
        b.tilt = 0
        break
      case 'rule': {
        const rule = p.rules[i]
        rule.enabled = !rule.enabled
        if (rule.enabled)
          for (const other of p.rules)
            if (
              other !== rule &&
              other.src === rule.src &&
              other.organ === rule.organ &&
              other.side === rule.side
            )
              other.enabled = false
        break
      }
      case 'removeRule':
        if (confirm('移除这条教学规则？')) p.rules.splice(i, 1)
        break
      case 'grow':
        r.grow(i)
        break
      case 'recycle':
        if (!recycle(p.growth)) r.note('没有可回收的器官')
        break
      case 'repair':
        r.startEvent('修复')
        break
      case 'chamber':
        r.story.opened = !r.story.opened
        break
      case 'peer':
        r.planner.stop(w)
        r.peer = r.peer
          ? undefined
          : meet({ name: 'ECHO', traits: { ...newborn(), openness: 0.74, rhythm: 0.75 } }, b)
        break
      case 'pair':
        if (r.peer) {
          r.planner.stop(w)
          r.peer.mode = modes[i]
          r.peer.age = 0
        }
        break
      case 'make':
        this.make()
        break
      case 'put':
        r.gift = undefined
        break
      case 'piece':
        if (available(p.growth) >= 12) r.gift = structuredClone(p.gifts[i])
        else r.note('请先回收材料。')
        break
    }
    r.persist()
    r.render()
  }
  restoreArchive(value: unknown) {
    const r = this.r,
      a = readArchive(value, r.rig.joints.length)
    if (!confirm('载入这份档案并替换当前记忆和成长记录？建议先备份。')) return
    r.reset()
    r.bond.importArchive(a.base)
    r.profile = a.experience
    r.profile.bindings = r.profile.bindings.filter((x) => a.base.words.some((w) => w.id === x.id))
    r.persist()
    r.render()
    r.note('已载入本次会话 · 请保留原档案')
  }
  async read(file: File) {
    const r = this.r,
      mode = this.reading,
      n = r.rig.joints.length
    try {
      check(file.size < 24000000)
      const value = JSON.parse(await file.text())
      const archiveDock = mode === 'load' && r.ui.store.getState().dock && r.ui.store.getState().dockTab === 4
      if ((!r.ui.open && !archiveDock) || mode !== this.reading) return
      if (mode === 'readGuest') {
        r.peer = meet(visitor(value, n), r.rig)
        r.note('访客已到达 · ' + r.peer.record.name)
      } else if (mode === 'importGift') {
        const g = validateGift(value)
        check(available(r.profile.growth) >= 12)
        r.gift = g
        r.profile.gifts = r.profile.gifts.filter((x) => x.code !== g.code)
        r.profile.gifts.push(structuredClone(g))
        if (r.profile.gifts.length > 9) r.profile.gifts.shift()
      } else {
        this.restoreArchive(value)
        return
      }
      r.persist()
      r.render()
    } catch {
      r.note('文件无法识别、材料不足或数据超出限制，原档案未替换。')
    }
  }
}
