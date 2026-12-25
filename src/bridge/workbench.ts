import { createStore } from 'zustand/vanilla'
import type { ExperienceRecord } from '../runtime/profile'
import { tools } from '../runtime/input'
import type { Tool } from '../runtime/types'

export type LabAction =
  | 'toggle'
  | 'close'
  | 'page'
  | 'voice'
  | 'stop'
  | 'undo'
  | 'say'
  | 'tool'
  | 'form'
  | 'unpin'
  | 'organ'
  | 'variant'
  | 'imitate'
  | 'seal'
  | 'freezePose'
  | 'save'
  | 'record'
  | 'take'
  | 'deleteTake'
  | 'bind'
  | 'event'
  | 'ring'
  | 'solidRail'
  | 'demo'
  | 'ball'
  | 'clearWorld'
  | 'deleteObject'
  | 'strongG'
  | 'normalG'
  | 'imprint'
  | 'continue'
  | 'zeroG'
  | 'flipG'
  | 'circle'
  | 'clearField'
  | 'goal'
  | 'stopGoal'
  | 'rule'
  | 'removeRule'
  | 'scrub'
  | 'freeze'
  | 'rewind'
  | 'ghost'
  | 'viewMode'
  | 'window'
  | 'disconnect'
  | 'grow'
  | 'recycle'
  | 'repair'
  | 'chamber'
  | 'peer'
  | 'readGuest'
  | 'pair'
  | 'share'
  | 'shareDraw'
  | 'make'
  | 'put'
  | 'export'
  | 'piece'
  | 'importGift'
  | 'backup'
  | 'load'
  | 'newborn'
  | 'forgetName'
  | 'forgetPatterns'
  | 'freshLife'
  | 'restoreBody'

type Timeline = { frozen: boolean; limit: number; pos: number }
type PanelValues = {
  tool: Tool
  pins: number
  form: string
  variant: string
  organ: string
  ghosts: boolean
  peer?: string
  gift?: number
  recording: boolean
  hold: boolean
  linked: boolean
  shadow: boolean
  door: boolean
  words: number[]
  other: boolean
}

// Profiles are mutable and can contain thousands of joint samples. Only publish
// the labels/counts that a user can see, never a reference into the simulation.
export function summarize(profile: ExperienceRecord) {
  return {
    takes: profile.takes.map(({ name, frames, period }) => ({
      name,
      duration: frames.length === 1 ? '姿态' : `${(period * frames.length).toFixed(1)}s`,
    })),
    bindings: profile.bindings.map((b) => b.id),
    rules: profile.rules.map(({ name, enabled }) => ({ name, enabled })),
    gifts: profile.gifts.map((s) => s.code),
    drawings: profile.drawings.length,
    traits: { ...profile.traits },
  }
}
export type Controls = PanelValues & ReturnType<typeof summarize>
export type LabState = {
  open: boolean
  available: boolean
  tool: Tool
  voice: boolean
  consent: boolean
  quick: boolean
  dockTab: number
  dock: boolean
  imprint: boolean
  selected: number
  gravity: string
  thought?: { text: string; x: number; y: number; serial: number }
  activity: string
  evidence: string
  insights: {
    names: { word: string; meaning: string }[]
    moments: string[]
    structure: string
    habits: string
    cues: number
    signals: number
    traces: number
    objects: number
  }
  hint: string
  focusRequest: number
  section: number
  page: number
  status: string
  meter: string
  overArt: boolean
  controls?: Controls
  timeline: Timeline
}

type LabCommands = {
  action: (key: LabAction, index?: number) => void
  say: (text: string) => void
  read: (file: File) => void
  startSpeech: () => void
}

export class Workbench {
  readonly store = createStore<LabState>(() => ({
    open: false,
    available: true,
    tool: 'orbit',
    voice: false,
    consent: false,
    quick: false,
    dock: false,
    dockTab: 0,
    imprint: true,
    selected: 0,
    gravity: '重力 ↓ 1 g',
    activity: '感知',
    evidence: '',
    insights: {
      names: [],
      moments: [],
      structure: '',
      habits: '',
      cues: 0,
      signals: 0,
      traces: 0,
      objects: 0,
    },
    hint: '轻触回应 · 拖动旋转 · Shift + 拖动示范轨迹',
    focusRequest: 0,
    section: 0,
    page: 0,
    status: '按 / 快速输入，Esc 收起。',
    meter: '',
    overArt: false,
    timeline: { frozen: false, limit: 0, pos: 0 },
  }))
  commands?: LabCommands
  pickFile?: () => void
  get open() {
    return this.store.getState().open
  }
  show(open: boolean) {
    this.store.setState({ open, consent: false })
  }
  navigate(section: number, page: number) {
    this.store.setState({ section, page })
    this.commands?.action('page')
  }
  focus() {
    this.store.setState((s) => ({ focusRequest: s.focusRequest + 1 }))
  }
  message(status: string) {
    this.store.setState({ status })
  }
  voice(voice: boolean) {
    this.store.setState({ voice, consent: false })
  }
  toggleConsent() {
    if (this.open) this.store.setState((s) => ({ consent: !s.consent }))
  }
  confirmConsent(accepted: boolean) {
    const { consent, open } = this.store.getState()
    if (!consent || !open) return
    this.store.setState({ consent: false })
    if (accepted) this.commands?.startSpeech()
  }
  tool(index: number) {
    return tools[index]
  }
  timeline(timeline: Timeline) {
    const prev = this.store.getState().timeline
    if (prev.frozen !== timeline.frozen || prev.limit !== timeline.limit || prev.pos !== timeline.pos)
      this.store.setState({ timeline })
  }
  meter(meter: string, overArt: boolean) {
    const prev = this.store.getState()
    if (meter !== prev.meter || overArt !== prev.overArt) this.store.setState({ meter, overArt })
  }
  render({ profile, frozen, pos, limit, ...values }: PanelValues & Timeline & { profile: ExperienceRecord }) {
    if (!this.open) return
    this.store.setState({ controls: { ...values, ...summarize(profile) }, timeline: { frozen, pos, limit } })
  }
}
