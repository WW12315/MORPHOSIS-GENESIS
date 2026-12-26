import { createStore } from 'zustand/vanilla'
import type { SpeechPhase } from '../embodiment/speech'
import type { Archive, Motion } from './learning'
import { label, titles } from './learning'

export type Tab = 'teach' | 'game' | 'memory'
export type BondAction =
  | Tab
  | Motion['kind']
  | 'mic'
  | 'micVoice'
  | 'micOff'
  | 'close'
  | 'show'
  | 'tap'
  | 'associate'
  | 'preview'
  | 'save'
  | 'correct'
  | 'yes'
  | 'challenge'
  | 'replay'
  | 'edit'
  | 'remove'
  | 'delete'
  | 'compose'
  | 'select'
  | 'join'
  | 'pairplay'
  | 'unpair'
  | 'export'
  | 'import'
  | 'accept'
  | 'clear'
  | 'erase'
type Choice = { action: BondAction; text: string; tone: 'chosen' | 'primary' | 'danger' | '' }
export const button = (action: BondAction, text: string, tone: Choice['tone'] = ''): Choice => ({
  action,
  text,
  tone,
})
export const actions = (...choices: Choice[]): Content => ({ rows: [choices] })

function library(data: Archive, selecting: boolean) {
  return {
    selecting,
    words: data.words.map(({ id, samples, action }) => ({
      id,
      action,
      caption: `${samples[0].kind === 'sound' ? '声音' : samples[0].beats.length + ' 拍'} · ${titles[action.kind]}`,
    })),
    pairs: data.pairs.map(({ a, b, action }) => ({
      a,
      b,
      caption: action ? titles[action.kind] : '连续回应',
    })),
  }
}
export type Library = ReturnType<typeof library>
type Content = {
  rows: Choice[][]
  pad?: boolean
  preview?: Motion
  library?: Library
}
export type PanelState = {
  open: boolean
  listening: boolean
  pending: boolean
  micStatus: 'quiet' | 'input' | 'heard' | 'recognized'
  speechSupported: boolean
  speechPhase: SpeechPhase
  tab: Tab
  title: string
  description: string
  status: string
  count: number
  content: Content
}

// A session emits view data, not markup. Spectrum values go straight to the
// mounted waveform's paint function; no spectrum is retained by the store.
export class Panel {
  readonly store = createStore<PanelState>(() => ({
    open: false,
    listening: false,
    pending: false,
    micStatus: 'quiet',
    speechSupported: false,
    speechPhase: 'off',
    tab: 'teach',
    title: '',
    description: '',
    status: '',
    count: 0,
    content: { rows: [] },
  }))
  command?: (action: BondAction, id: number) => void
  read?: (file: File) => void
  paint?: (beat: number, count: number, bands: Float32Array) => void
  private waveTime = 0
  private beat = 0
  get open() {
    return this.store.getState().open
  }
  get tab() {
    return this.store.getState().tab
  }
  get hasPad() {
    return !!this.store.getState().content.pad
  }
  show(open: boolean) {
    this.store.setState({ open })
  }
  render(tab: Tab, title: string, description: string, content: Content = { rows: [] }, status = '') {
    this.beat = this.waveTime = 0
    this.store.setState({ tab, title, description, content, status, count: 0 })
  }
  status(status: string) {
    this.store.setState({ status })
  }
  signal(title: string, text: string, choices: Content = { rows: [] }, note = '') {
    this.render('teach', title, text, { ...choices, pad: true }, note)
  }
  rhythm(title: string, text: string, choices: Content, note = '') {
    this.render('game', title, text, { ...choices, pad: true }, note)
  }
  pulse(count: number) {
    this.beat = 1
    this.store.setState({ count })
  }
  animate(dt: number, bands: Float32Array) {
    if (!this.open || !this.paint) return
    this.waveTime += dt
    if (this.waveTime < 0.03) return
    this.beat *= Math.exp(-this.waveTime * 5.6)
    this.waveTime = 0
    this.paint(this.beat, this.store.getState().count, bands)
  }
  memory(data: Archive, volatile: boolean, selecting?: number[]) {
    const title = selecting ? '连接两个信号' : '记忆核心'
    const intro = selecting
      ? selecting.length
        ? `先是信号 ${label(selecting[0])}，再选择第二个。`
        : '按顺序选择两个学会的信号。'
      : data.words.length
        ? '点击图形让它重演。组合可以学会全新的动作。'
        : '这里还没有学会的信号。教它一次，再回来看看。'
    this.render(
      'memory',
      title,
      intro,
      { rows: [], library: library(data, !!selecting) },
      volatile ? '仅本次会话有效，请导出核心。' : '仅保存在当前浏览器，不含原始录音。',
    )
  }
}
