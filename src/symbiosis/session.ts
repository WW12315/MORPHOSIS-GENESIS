import type { Voice } from '../audio'
import type { View } from '../types'
import type { Behavior, BehaviorController, Frame, Memory } from '../state'
import { attenuate, clamp, ease, mix, TAU } from '../state'
import { Life } from './life'
import { Hearing } from './hearing'
import { MemoryBank, emptyArchive, forget, validate } from './memory'
import { label, pathAt, recognize, resample, rhythmDistance, sequence, taps, teach, titles } from './learning'
import type { Archive, Cue, Motion, Pair, Point, Word } from './learning'
import { type Panel, type PanelState, type BondAction, actions, button } from './panel'

const seconds = () => performance.now() / 1000
const choose = (kind?: string) =>
  actions(
    ...(['draw', 'open', 'fold', 'turn'] as const).map((k) =>
      button(k, k === 'draw' ? '画线' : titles[k], k === kind ? 'chosen' : ''),
    ),
  )
const next = () => button('teach', '重新开始')
const sourceName = (cue: Cue) => (cue.kind === 'sound' ? '刚才的声音' : `${cue.beats.length} 拍节奏`)
const hint = '先敲一段节奏，停一秒。也可以开启「感知」，说出一个短音。'
const drawHint = '在右边按住鼠标画一笔，松开看它模仿。也可以选下方的动作。'
type Playback = { actions: Motion[]; elapsed: number; strength: number; tempo: number; dream: boolean; nativeStarted?: boolean }
type Hooks = {
  prepare: () => void
  available: () => boolean
  resetIdle: () => void
  perform: (motion: Motion, u: number, amount: number) => boolean
  track: (raw: Point[]) => boolean | undefined
  stroke: (motion: Extract<Motion, { kind: 'draw' }>, raw: Point[]) => void
  acoustic: (level: number, pitch: number) => void
  assigned: (id: number) => boolean
  transcribing: () => boolean
  setSpeech: (active: boolean) => void
  blocked: () => boolean
  learning: () => boolean
  signal: (cue: Cue) => void
  rate: () => number
  extended: (value: unknown) => void
  unbind: (id?: number) => void
}

export class Symbiosis {
  data = emptyArchive()
  life = new Life(this.data.relation)
  readonly panel: Panel
  private ready = false
  private volatile = false
  private bank = new MemoryBank(() => {
    this.volatile = true
    this.tip('浏览器未提供存储，仅在本次会话记忆。')
  })
  private hearing: Hearing
  private voiceRequested = false
  private speechUntil = 0
  private level = 0
  private micFeedback: PanelState['micStatus'] = 'quiet'
  private micUntil = 0
  private spectrum = new Float32Array(8)
  private pulse = 0
  private beats: number[] = []
  private cue?: Cue
  private matched?: Word
  private correction?: number
  private candidate?: Motion
  private scoring = false
  private drawing?: { id: number; points: Point[]; canvas: HTMLCanvasElement; native?: boolean }
  private playback?: Playback
  private trail: { x: number; y: number }[] = []
  private dreamUsed = false
  private recallIndex = 0
  private dreamBeats: number[] = []
  private rehearsed?: Motion
  private waiting?: { word: Word; cue: Cue; until: number }
  private selection?: number[]
  private pair?: Pair
  private importData?: Archive
  private game?: { pattern: number[]; start: number; index: number; answer: boolean; until: number }
  private pendingDelete?: number
  private lastState: Behavior = 'dormant'
  private lastReminder = -100
  private toy?: { x: number; y: number; radius: number }
  private kick = 0
  private attackX = 0
  private attackY = 0
  private initVersion = 0
  private phase = 0
  private reduced = false
  constructor(
    private memory: Memory,
    private audio: Voice,
    private tip: (text: string) => void,
    private hooks: Hooks,
    panel: Panel,
    private signal: AbortSignal,
  ) {
    this.panel = panel
    panel.command = (a, id) => this.command(a, id)
    panel.read = (file) => void this.import(file)
    this.hearing = new Hearing(
      ({ level, bands, pitch }, cue) => {
        if (!this.ready || !this.hooks.available()) return
        this.level = clamp(Math.sqrt(level * 4))
        this.updateMicFeedback(level, cue)
        for (let i = 0; i < 8; i++)
          this.spectrum[i] = clamp(
            (bands[i] - 0.12) * 1.22 + 0.14 * this.level * (1 + Math.cos(i - pitch / 140)),
          )
        this.hooks.acoustic(this.level, pitch)
        if (!cue || this.voiceRequested || this.hooks.transcribing() || !this.hooks.learning()) return
        if (this.game) {
          if (this.game.answer && seconds() - cue.duration - 0.67 >= this.game.start - 0.15)
            this.score(cue.beats)
          return
        }
        if (
          this.drawing ||
          this.candidate ||
          this.selection ||
          this.pair ||
          this.beats.length ||
          (this.cue && !this.scoring)
        )
          return
        if (this.panel.open && this.panel.tab !== 'teach') return
        this.respond(cue)
      },
      (error) => {
        const { active: on, starting: pending } = this.hearing
        this.micFeedback = 'quiet'
        this.micUntil = this.speechUntil = 0
        this.panel.store.setState({
          listening: on,
          pending,
          micStatus: 'quiet',
          speechPhase: on && this.voiceRequested ? 'connecting' : 'off',
        })
        if (!on) {
          this.hooks.acoustic(0, 0)
          this.level = 0
          this.spectrum.fill(0)
          // Revoking the track, cancelling a request and switching modes all end this session.
          if (!pending && this.voiceRequested) {
            this.voiceRequested = false
            if (this.hooks.transcribing()) this.hooks.setSpeech(false)
          }
        }
        if (error) {
          this.tip(error)
          if (this.panel.open) this.panel.status(error)
        } else if (on && this.voiceRequested) this.hooks.setSpeech(true)
        else if (on) this.tip('正在聆听 · 声音只在此设备上分析')
      },
    )
    window.addEventListener(
      'dragover',
      (e) => {
        if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
      },
      { signal },
    )
    window.addEventListener(
      'drop',
      (e) => {
        const file = e.dataTransfer?.files[0]
        if (!file) return
        e.preventDefault()
        if (this.ready && this.hooks.available()) void this.import(file)
      },
      { signal },
    )
    window.addEventListener('blur', () => this.endStroke(), { signal })
    window.addEventListener('pagehide', () => this.interrupt(), { signal })
    signal.addEventListener(
      'abort',
      () => {
        this.interrupt()
        this.panel.command = this.panel.read = undefined
        this.bank.dispose()
      },
      { once: true },
    )
  }
  // Start the storage timer after synchronous model construction and shader compilation.
  restore() {
    void this.bank.open().then((data) => {
      if (this.signal.aborted) {
        this.bank.dispose()
        return
      }
      this.data = data
      this.life.relation = data.relation
      this.ready = true
      if (this.panel.open) this.teaching()
    })
  }
  get imitating() {
    return !!this.drawing || (!!this.playback && !this.playback.dream)
  }
  get busy() {
    return this.panel.open || this.imitating
  }
  get remembered() {
    return this.data.words.length > 0
  }
  get invitation() {
    return this.lastState === 'invite'
  }
  get approaches() {
    return this.life.approaches && !this.busy
  }
  private save() {
    if (this.ready) void this.bank.save(this.data)
  }
  contact(tip: boolean) {
    if (!this.ready) return
    this.life.touch(tip)
    if (tip) this.pulse = 1
    this.save()
  }
  stopPlayback() {
    this.playback = undefined
    this.trail = []
    this.waiting = undefined
    this.dreamBeats = []
  }
  playbackState() {
    return this.playback
  }
  restorePlayback(state: Playback | undefined) {
    this.playback = state
    this.trail = []
    this.waiting = undefined
    this.dreamBeats = []
  }
  copyArchive() {
    return validate(this.data)
  }
  importArchive(a: Archive) {
    this.cancel()
    this.panel.show(false)
    this.data = validate(a)
    this.life = new Life(this.data.relation)
    this.save()
  }
  private endStroke() {
    const drawing = this.drawing
    this.drawing = undefined
    if (drawing?.native) this.hooks.track([])
    if (drawing?.canvas.hasPointerCapture(drawing.id)) drawing.canvas.releasePointerCapture(drawing.id)
    this.trail = []
  }
  private cancel() {
    this.initVersion++
    this.endStroke()
    this.beats = []
    this.game = undefined
    this.playback = undefined
    this.selection = this.pair = this.waiting = this.importData = undefined
    this.pendingDelete = this.correction = this.candidate = this.matched = this.cue = undefined
    this.scoring = false
    this.dreamBeats = []
    this.rehearsed = undefined
    this.kick = 0
    this.pulse = 0
  }
  interrupt(close = true, preserveListening = false) {
    this.cancel()
    if (!preserveListening || this.voiceRequested) this.hearing.stop()
    if (this.panel.open) {
      if (close) this.panel.show(false)
      else this.teaching()
    }
  }
  private show() {
    if (!this.hooks.available()) return false
    if (this.voiceRequested) this.hearing.stop()
    this.hooks.prepare()
    this.panel.show(true)
    if (!this.ready) {
      this.panel.render('teach', '唤醒记忆', '正在读取此浏览器中的记忆。')
      return false
    }
    return true
  }
  private teaching() {
    this.cancel()
    this.panel.signal(
      '给它一个信号',
      hint,
      undefined,
      '只想看它模仿？在右边画一笔，或在主画面按住 Shift 画线。',
    )
  }
  private library() {
    this.cancel()
    this.panel.memory(this.data, this.volatile)
  }
  private startGame() {
    this.cancel()
    this.panel.rhythm(
      '轮到它教你',
      '先看银丝闪动，再照着敲一遍。开启声音后，还能听见它的节拍。',
      actions(button('challenge', '开始合奏', 'primary')),
      '可以按空格、敲击上方区域，或用麦克风打拍子。',
    )
  }
  syncVoice(phase: PanelState['speechPhase']) {
    // The legacy workbench also owns a recognizer entry point, not the home mic.
    if (!this.voiceRequested) return
    if (phase === 'off') return this.hearing.stop()
    const hold = phase === 'transcribed' ? 1.5 : phase === 'recognizing' ? 3 : 0
    this.speechUntil = hold ? seconds() + hold : 0
    if (this.panel.store.getState().speechPhase !== phase) this.panel.store.setState({ speechPhase: phase })
  }
  private command(action: BondAction, id: number) {
    if (action === 'micOff') {
      const pending = this.hearing.starting
      this.hearing.stop()
      this.tip(pending ? '已取消本次聆听' : '麦克风已关闭')
      return
    }
    if (action === 'mic' || action === 'micVoice') {
      if (!this.hooks.available()) return
      const voice = action === 'micVoice'
      if (voice && (this.panel.open || !this.panel.store.getState().speechSupported)) return
      if (this.hearing.active || this.hearing.starting) {
        const sameMode = this.voiceRequested === voice
        this.hearing.stop()
        if (sameMode) return
      }
      this.voiceRequested = voice
      if (voice) this.tip('语音交互 · 浏览器可能使用在线识别')
      void this.hearing.toggle()
      return
    }
    if (action === 'show') {
      const invited = this.invitation
      if (!this.show()) return
      if (invited) this.startGame()
      else this.teaching()
      return
    }
    if (action === 'close') {
      this.cancel()
      this.panel.show(false)
      this.hooks.resetIdle()
      return
    }
    if (!this.ready) return
    const w = this.data.words.find((v) => v.id === id)
    switch (action) {
      case 'teach':
        this.teaching()
        break
      case 'memory':
        this.library()
        break
      case 'game':
        this.startGame()
        break
      case 'tap':
        this.tap()
        break
      case 'associate': {
        const motion = this.candidate
        this.teaching()
        this.rehearsed = motion
        this.panel.signal(
          '给轨迹一个信号',
          '刚才的轨迹还在。敲一段节奏或发出短音，把它们连起来。',
          actions(button('teach', '取消')),
        )
        break
      }
      case 'draw':
        this.demonstrate()
        break
      case 'open':
      case 'fold':
      case 'turn':
        this.preview({ kind: action })
        break
      case 'preview':
        if (this.candidate) this.play([this.candidate])
        break
      case 'save':
        this.confirm()
        break
      case 'correct':
        this.correction = this.matched?.id
        this.demonstrate()
        break
      case 'yes':
        if (this.cue && this.matched) {
          const id = this.matched.id
          teach(this.data, this.cue, this.matched.action, id)
          this.life.feedback()
          this.save()
          this.teaching()
          this.panel.status(`信号 ${label(id)} 已加深记忆。`)
        }
        break
      case 'challenge':
        this.challenge()
        break
      case 'replay':
        if (w) {
          this.play([w.action])
          this.panel.status(`正在重演信号 ${label(id)}。`)
        }
        break
      case 'edit':
        if (w) {
          this.cancel()
          this.correction = id
          this.cue = w.samples[0]
          this.demonstrate()
        }
        break
      case 'remove':
        this.pendingDelete = id
        this.panel.render(
          'memory',
          `遗忘信号 ${label(id)}？`,
          '它和相关的组合将一起消失。',
          actions(button('delete', '确认遗忘', 'danger'), button('memory', '取消')),
        )
        break
      case 'delete':
        if (this.pendingDelete) {
          forget(this.data, this.pendingDelete)
          this.hooks.unbind(this.pendingDelete)
          this.save()
          this.library()
        }
        break
      case 'compose':
        this.selection = []
        this.panel.memory(this.data, this.volatile, this.selection)
        break
      case 'select':
        if (w && this.selection) {
          this.selection.push(id)
          if (this.selection.length === 1) this.panel.memory(this.data, this.volatile, this.selection)
          else {
            const [a, b] = this.selection
            this.selection = undefined
            this.pair = { a, b }
            this.panel.render(
              'teach',
              `信号 ${label(a)} → ${label(b)}`,
              '可让它依次回应，或在右边画出一个全新的组合动作。',
              { rows: [...choose().rows, [button('join', '连续回应', 'primary'), button('memory', '取消')]] },
            )
          }
        }
        break
      case 'join':
        this.candidate = undefined
        this.confirm()
        break
      case 'pairplay': {
        const p = this.data.pairs[id]
        if (p) this.play(sequence(this.data, p.a, p.b))
        break
      }
      case 'unpair':
        if (!confirm('解除这组信号关联？')) return
        this.data.pairs.splice(id, 1)
        this.save()
        this.library()
        break
      case 'export':
        this.export()
        break
      case 'accept':
        if (this.importData) this.replace(this.importData)
        break
      case 'clear':
        this.panel.render(
          'memory',
          '清空记忆？',
          '所有关联、组合和相处记录都会消失。建议先导出。',
          actions(button('erase', '确认清空', 'danger'), button('memory', '取消')),
        )
        break
      case 'erase':
        this.replace(emptyArchive())
        break
    }
  }
  private export() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.data)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.download = 'NOA-memory.noa'
    a.href = url
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    this.panel.status('已生成记忆核心。将文件拖到另一台设备的页面即可导入。')
    this.pulse = 1
  }
  private async import(file: File) {
    if (!this.show()) return
    this.library()
    const version = this.initVersion
    try {
      if (file.size > 24000000) throw Error('size')
      const parsed = JSON.parse(await file.text())
      if (this.initVersion !== version || !this.panel.open) return
      if (parsed?.version === 2 || parsed?.version === 3) {
        this.hooks.extended(parsed)
        return
      }
      const imported = validate(parsed)
      this.importData = imported
      this.panel.render(
        'memory',
        '载入这段记忆？',
        `包含 ${imported.words.length} 个信号和 ${imported.pairs.length} 个组合。确认后替换此处的记忆。`,
        actions(button('accept', '载入核心', 'primary'), button('memory', '取消')),
      )
    } catch {
      if (version === this.initVersion) this.panel.status('无法识别这个文件，原有记忆没有变化。')
    }
  }
  private replace(data: Archive) {
    this.hooks.unbind()
    this.data = data
    this.life = new Life(data.relation)
    this.save()
    this.library()
    this.memory.gestures.length = 0
    this.memory.trust = 0
    this.memory.firstContact = false
    this.panel.status(this.volatile ? '仅更新了本次会话，未能写入浏览器。' : '记忆核心已更新。')
  }
  private demonstrate() {
    this.scoring = false
    this.candidate = undefined
    this.playback = undefined
    this.trail = []
    const title = this.correction ? `重新教信号 ${label(this.correction)}` : '它该怎么回应？'
    this.panel.render(
      'teach',
      title,
      drawHint,
      { rows: [...choose('draw').rows, [next()]] },
      this.cue ? `已听到：${sourceName(this.cue)}。还没有保存。` : '组合动作不会改变单独的信号。',
    )
  }
  private preview(motion: Motion, play = true) {
    this.candidate = motion
    if (play) this.play([motion])
    const canSave = !!(this.pair || this.cue)
    this.panel.render(
      'teach',
      canSave ? '是这样吗？' : '我在模仿你。',
      canSave
        ? '满意就让它记住。也可以再画一次，替换刚才的动作。'
        : '这次示范还没有绑定信号。先给我一个信号，就能把它们关联起来。',
      {
        preview: motion,
        rows: [
          ...(canSave ? choose(motion.kind).rows : []),
          [
            canSave ? button('save', '记住', 'primary') : button('associate', '教它记住', 'primary'),
            button('teach', '取消'),
          ],
        ],
      },
    )
  }
  private confirm() {
    if (!this.hooks.learning()) {
      this.panel.status('恢复时间后再教学。')
      return
    }
    let status = ''
    if (this.pair) {
      const { a, b } = this.pair
      const remaining = this.data.pairs.filter((p) => p.a !== a || p.b !== b)
      if (remaining.length >= 64) {
        this.panel.status('组合已满，请先解除一个。')
        return
      }
      this.data.pairs = [...remaining, { a, b, action: this.candidate }]
      status = `连续输入 ${label(a)} 和 ${label(b)}，它会一起回应。`
    } else if (this.cue && this.candidate) {
      const word = teach(this.data, this.cue, this.candidate, this.correction)
      if (!word) {
        this.panel.status('记忆已满或太相似，请换一个信号。')
        return
      }
      status = `本次已学会信号 ${label(word.id)} · ${titles[word.action.kind]}。再来一次，试试看。`
    } else return
    this.life.feedback()
    this.save()
    this.teaching()
    this.pulse = 1
    this.panel.status(this.volatile ? '本次已学会，关闭页面前请导出记忆。' : status)
  }
  key(e: KeyboardEvent) {
    if (e.key === 'Escape' && (this.panel.open || this.drawing || this.playback)) {
      if (this.panel.open) this.command('close', 0)
      else this.cancel()
      return true
    }
    if (this.panel.open && e.key === ' ' && this.panel.hasPad && this.hooks.learning()) {
      if (!e.repeat) this.tap()
      return true
    }
    return false
  }
  private tap() {
    if (this.panel.tab === 'game' && !this.game) {
      this.challenge()
      return
    }
    if (this.game && !this.game.answer) return
    const now = seconds()
    if (this.beats.length && now - this.beats.at(-1)! < 0.09) return
    if (this.beats.length >= 10) return
    if (!this.beats.length) {
      this.cue = undefined
      this.scoring = false
      this.playback = undefined
      this.trail = []
    }
    this.beats.push(now)
    this.flash(this.beats.length, false)
    if (this.game && this.beats.length === this.game.pattern.length) this.score(taps(this.beats).beats)
  }
  private flash(i: number, leader: boolean) {
    this.pulse = 1
    this.panel.pulse(i)
    this.audio.chime(leader ? 622 : 440, leader ? 510 : 310, 0.22, 0.1, leader ? 0.25 : -0.25)
  }
  private updateMicFeedback(level: number, cue?: Cue) {
    const now = seconds()
    if (cue) {
      this.micFeedback = 'heard'
      this.micUntil = now + 1.5
    } else if (level >= 0.004 && (this.micFeedback === 'input' || now >= this.micUntil)) {
      // Keep the indicator steady across the gap before the analyser ends a phrase.
      this.micFeedback = 'input'
      this.micUntil = now + 0.8
    }
  }
  private respond(cue: Cue) {
    const { word, ambiguous } = recognize(cue, this.data.words)
    if (word && cue.kind === 'sound') this.micFeedback = 'recognized'
    this.life.perceive(cue.strength, !!word)
    if (this.rehearsed && !ambiguous) {
      const action = this.rehearsed
      this.rehearsed = undefined
      this.cue = cue
      this.correction = word?.id
      this.preview(action)
      if (word) this.panel.status('这个信号已有动作，确认后将替换旧动作。')
      return
    }
    const previous = this.waiting
    this.waiting = undefined
    if (previous) {
      const combined = word ? sequence(this.data, previous.word.id, word.id) : []
      if (word && combined.length && seconds() <= previous.until + 1.35) {
        this.play(combined, cue)
        const text = `组合 ${label(previous.word.id)} → ${label(word.id)}`
        if (this.panel.open) this.panel.signal(text, '它认出了连续的两个信号。', actions(next()))
        else this.tip(text)
        return
      }
      this.play([previous.word.action], previous.cue)
    }
    if (!word) {
      if (!this.panel.open) {
        if (!ambiguous) this.hooks.signal(cue)
        return
      }
      if (ambiguous) {
        this.panel.signal('再试一次', '它分不清两个相近的信号。放慢一点，或到记忆中改教。')
        return
      }
      this.cue = cue
      this.correction = undefined
      this.matched = undefined
      this.demonstrate()
      return
    }
    if (this.data.pairs.some((p) => p.a === word.id)) {
      this.waiting = { word, cue, until: seconds() + 2.25 }
      if (this.panel.open)
        this.panel.signal(`信号 ${label(word.id)}`, '正在等待第二个信号。停下，它会单独回应。')
      return
    }
    this.reply(word, cue)
  }
  private reply(word: Word, cue: Cue) {
    if (!this.panel.open && this.hooks.assigned(word.id)) return
    this.play([word.action], cue)
    const text = `信号 ${label(word.id)} · ${titles[word.action.kind]}`
    if (this.panel.open) {
      this.cue = cue
      this.matched = word
      this.scoring = true
      this.panel.signal(
        text,
        '它认出了这个信号。是这个意思吗？',
        actions(button('yes', '是的', 'primary'), button('correct', '改教它')),
        '也可以直接敲出下一段节奏。',
      )
    } else this.tip(text)
  }
  private challenge() {
    this.cancel()
    const level = this.life.relation.skill
    const pattern = [0]
    for (let i = 0; i < 2 + Math.floor(level / 2); i++)
      pattern.push(pattern.at(-1)! + (0.42 - 0.014 * level) * (Math.random() < 0.52 ? 1 : 1.43))
    this.game = { pattern, start: seconds() + 0.76, index: 0, answer: false, until: 0 }
    this.panel.rhythm(
      '先看它的节拍',
      `一共 ${pattern.length} 拍。等它停下再回应。`,
      actions(button('challenge', '从头再来')),
    )
  }
  private score(beats: number[]) {
    if (!this.game) return
    const d = rhythmDistance(this.game.pattern, beats),
      skill = this.data.relation.skill
    const ok = d < 0.32 - skill * 0.014
    this.data.relation.skill = clamp(skill + (ok ? 1 : -1), 0, 8)
    if (ok) this.life.feedback()
    this.save()
    this.beats = []
    this.game = undefined
    this.play([{ kind: ok ? 'open' : 'fold' }])
    this.panel.rhythm(
      ok ? '合上了' : '差一点',
      ok ? '它会把下一段变得更有挑战。' : '下一轮它会放慢一点。注意每两拍之间的停顿。',
      actions(button('challenge', '再来一轮', 'primary'), button('teach', '回到教学')),
    )
  }
  pointer(e: PointerEvent, canvas: HTMLCanvasElement) {
    if (!this.hooks.available() || this.hooks.blocked()) {
      if (e.pointerId === this.drawing?.id) {
        this.endStroke()
        return true
      }
      return false
    }
    if (e.type === 'pointerdown' && e.button === 0) {
      if (this.panel.open && this.panel.tab === 'game') {
        this.tap()
        return true
      }
      const showing = this.panel.open && this.panel.tab === 'teach'
      if (showing || (e.shiftKey && !this.panel.open)) {
        if (this.drawing) return true
        if (this.beats.length) {
          const cue = taps(this.beats)
          this.beats = []
          this.respond(cue)
        }
        if (this.scoring) {
          this.correction = this.matched?.id
          this.scoring = false
        }
        this.playback = this.waiting = undefined
        this.drawing = { id: e.pointerId, points: [], canvas }
        canvas.setPointerCapture(e.pointerId)
        this.trail = []
      } else if (this.toy && Math.hypot(e.clientX - this.toy.x, e.clientY - this.toy.y) < this.toy.radius) {
        this.kick = 1
        this.pulse = 1
        this.attackX = clamp(((this.toy.x - e.clientX) / this.toy.radius) * 3, -1, 1)
        this.attackY = e.clientY < this.toy.y ? 1 : -1
        this.audio.strike()
        if (this.hooks.learning()) {
          this.life.feedback()
          this.save()
        }
        return true
      } else if (this.playback) {
        this.playback = undefined
        this.trail = []
      }
    }
    const d = this.drawing
    if (!d || d.id !== e.pointerId) return false
    if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
      this.endStroke()
      return true
    }
    const now = seconds(),
      x = e.clientX,
      y = e.clientY,
      prev = d.points.at(-1)
    if (!prev || Math.hypot(x - prev.x, y - prev.y) > 0.8 || now - prev.t > 0.045) {
      // Long demonstrations retain their first point and their live tip. Thin only
      // the analysis samples; the already emitted grains have their own positions.
      if (d.native && d.points.length >= 960) d.points = d.points.filter((_, i) => i % 2 === 0)
      if (d.points.length < 960) {
        d.points.push({ x, y, t: now })
        d.native = this.hooks.track(d.points)
        if (!d.native) {
          this.trail.push({ x, y })
          if (this.trail.length > 96) this.trail.shift()
        }
      }
    }
    if (e.type === 'pointerup') {
      const motion = resample(d.points)
      this.endStroke()
      this.hooks.resetIdle()
      if (!motion) {
        if (this.panel.open) this.panel.status('画一条稍长的线，慢一点。')
        return true
      }
      if (motion.kind === 'draw') this.hooks.stroke(motion, d.points)
      // A native response already owns this demonstration. Still retain the teaching candidate.
      if (this.panel.open) this.preview(motion, !d.native)
      else if (!d.native) this.play([motion])
    }
    return true
  }
  private play(actions: Motion[], cue?: Cue, dream = false) {
    if (!actions.length) return
    this.trail = []
    this.dreamBeats = dream && cue ? [...cue.beats] : []
    const strength = cue?.strength ?? 0.76
    const tempo = cue ? clamp(1.18 - cue.duration * 0.14 + this.life.arousal * 0.13, 0.73, 1.35) : 1
    this.playback = { actions, elapsed: 0, strength, tempo, dream }
    this.pulse = dream ? 0.28 : 0.96
  }
  update(dt: number, f: Frame, available: boolean, phase: number, nearby: boolean, state: Behavior) {
    this.phase = phase
    this.reduced = f.reduced
    this.lastState = state
    this.toy = undefined
    const now = seconds()
    if (this.hearing.active) {
      if (this.speechUntil && now >= this.speechUntil) this.syncVoice('ready')
      const micStatus = now < this.micUntil ? this.micFeedback : 'quiet'
      if (this.panel.store.getState().micStatus !== micStatus) this.panel.store.setState({ micStatus })
    }
    this.life.update(dt, state, nearby, this.memory.tension, this.level)
    if (this.game) {
      const g = this.game
      if (!g.answer) {
        while (g.index < g.pattern.length && now - g.start >= g.pattern[g.index]) this.flash(++g.index, true)
        if (now - g.start >= g.pattern.at(-1)! + 0.49) {
          g.answer = true
          g.start = now
          g.until = now + g.pattern.at(-1)! + 5
          this.panel.rhythm(
            '轮到你了',
            `按刚才的间隔回应 ${g.pattern.length} 拍。`,
            actions(button('challenge', '再听一遍')),
          )
        }
      } else if (now > g.until) this.score([])
    } else {
      if (this.beats.length && (now - this.beats.at(-1)! > 0.94 || this.beats.length >= 10)) {
        const cue = taps(this.beats)
        this.beats = []
        this.respond(cue)
      }
      if (this.waiting && !this.beats.length && now > this.waiting.until) {
        const { word, cue } = this.waiting
        this.waiting = undefined
        this.reply(word, cue)
      }
    }
    this.pulse *= Math.exp(-dt * 4.7)
    this.kick *= Math.exp(-dt * 2.3)
    f.vitality = this.life.energy
    f.impulse = available ? this.pulse : 0
    f.response = 0
    f.toy = 0
    f.trail = []
    for (let i = 0; i < 8; i++) {
      f.bands[i] = available
        ? attenuate(f.bands[i], this.spectrum[i], this.spectrum[i] > f.bands[i] ? 24 : 8, dt)
        : 0
      f.response = Math.max(f.response, f.bands[i])
    }
    if (!f.reduced) this.panel.animate(dt, f.bands)
    if (this.playback) {
      const current = this.playback.actions[0]
      // Preserve the pace as well as the path, but never turn a flick into a strobe.
      const gestureRate = current.kind === 'draw' ? clamp(1.44 / current.duration, 0.56, 1.18) : 1
      this.playback.elapsed += dt * this.playback.tempo * gestureRate * this.hooks.rate()
      if (this.playback.dream && state !== 'sleep' && state !== 'recall') {
        this.playback.actions = []
        this.playback.elapsed = 3
      }
      while (this.dreamBeats.length && this.dreamBeats[0] <= this.playback.elapsed) {
        this.dreamBeats.shift()
        this.pulse = 0.58
        this.audio.chime(280 + this.pulse * 150, 190, 0.48, 0.042)
      }
      if (this.playback.elapsed > 2.55) {
        this.playback.nativeStarted = false
        this.playback.actions.shift()
        this.trail = []
        this.playback.elapsed = 0
        if (!this.playback.actions.length) {
          if (!this.playback.dream) this.hooks.resetIdle()
          this.playback = undefined
          this.dreamBeats = []
        }
      }
    }
    if (state === 'invite' && !this.panel.open && now - this.lastReminder > 24) {
      this.tip('它在邀请你合奏 · 点击「共生」')
      this.lastReminder = now
    }
    if (!this.panel.open && this.hearing.active && this.level > 0.09 && phase < 2) this.hooks.resetIdle()
  }
  direct(f: Frame, view: View, pose: BehaviorController['pose'], available: boolean, calm: number) {
    if (!available || this.reduced) return
    const phase = this.phase,
      size = view.factor * Math.min(1.12, view.zoom)
    const reach = (x: number, y: number, amount: number) => {
      f.targetX = clamp(x, innerWidth * 0.325, innerWidth * 0.92)
      f.targetY = clamp(y, innerHeight * 0.12, innerHeight * 0.86)
      f.reach = amount
    }
    f.impulse = Math.max(f.impulse, pose.impulse)
    const music = f.impulse * 0.66 + this.level * 0.57
    if (phase === 2) f.scatter = clamp(f.scatter + music * 0.29)
    if (phase < 2) {
      f.open = clamp(f.open + (1 - f.open) * music * 0.73 - (1 - f.vitality) * 0.035, 0, 1.05)
      f.roll += music * 0.088
      if (this.pulse > 0.05 && f.sweep === -1) f.sweep = (1 - this.pulse) * 1.3 - 0.15
    }
    if (phase >= 2) return
    if (pose.dream > 0.24 && !this.dreamUsed && this.remembered && !this.busy && calm > 1) {
      this.dreamUsed = true
      const n = this.data.words.length
      const word = this.data.words[this.recallIndex % n]
      const rhythm = this.data.words[(this.recallIndex + (this.lastState === 'sleep' ? 1 : 0)) % n]
      this.recallIndex++
      this.play([word.action], rhythm.samples.at(-1), true)
    }
    if (pose.dream < 0.05) this.dreamUsed = false
    if (this.game) {
      const g = this.game,
        i = g.answer ? this.beats.length : g.index
      const angle = -1.5 + i * 2.39
      const r = size * (0.34 + 0.45 * this.pulse)
      reach(
        view.cx + Math.cos(angle) * r,
        view.cy + Math.sin(angle) * r,
        ease((seconds() - g.start + 0.76) / 0.56),
      )
      f.toy = 0.35 + 0.42 * this.pulse
      f.roll += Math.sin(angle) * this.pulse * 0.19
      return
    }
    if (this.drawing) {
      if (this.drawing.native) return
      const p = this.drawing.points.at(-1)
      if (p) {
        reach(p.x, p.y, 1)
        f.trail = this.trail
      }
      return
    }
    if (this.playback) {
      const { actions, elapsed, strength, dream } = this.playback,
        m = actions[0]
      const t = elapsed / 2.55,
        a = ease(t / 0.14) * ease((1 - t) / 0.19),
        amount = a * (0.72 + 0.28 * strength) * (dream ? 0.73 : 1)
      const u = clamp((t - 0.115) / 0.68)
      if (m.kind === 'draw') {
        if (view.kind === 'wave') {
          if (!this.playback.nativeStarted && !this.hooks.blocked()) {
            this.playback.nativeStarted = true
            this.hooks.perform(m, u, amount)
          }
          return
        }
        const p = pathAt(m.points, u),
          r = size * (0.89 + 0.25 * strength)
        if (this.hooks.perform(m, u, amount)) reach(view.cx + p.x * r, view.cy + p.y * r, a)
        if (t >= 0.115 && t < 0.96) {
          this.trail.length = 0
          for (let i = 0; i <= Math.floor(u * 63); i++) {
            const v = pathAt(m.points, i / 63)
            this.trail.push({
              x: clamp(view.cx + v.x * r, innerWidth * 0.325, innerWidth * 0.92),
              y: clamp(view.cy + v.y * r, innerHeight * 0.12, innerHeight * 0.86),
            })
          }
          f.trail = this.trail
        }
      } else if (m.kind === 'open') {
        this.hooks.perform(m, u, amount)
      } else if (m.kind === 'fold') {
        this.hooks.perform(m, u, amount)
      } else {
        f.yaw += TAU * ease(u)
        f.roll += 0.48 * amount
        f.open += 0.28 * (1 - f.open) * amount
      }
      f.sweep = -0.18 + 1.36 * u
      return
    }
    if (pose.toy > 0.002) {
      f.toy = pose.toy
      const bounce = Math.sin(Math.PI * this.kick)
      reach(
        view.cx + size * (pose.probeX + this.attackX * bounce),
        view.cy + size * (pose.probeY + this.attackY * bounce * 0.88),
        pose.toy,
      )
      if (pose.toy > 0.55) this.toy = { x: f.targetX, y: f.targetY, radius: Math.max(32, view.factor * 0.28) }
    }
  }
}
