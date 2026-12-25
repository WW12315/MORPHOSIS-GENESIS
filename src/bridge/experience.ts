import { createStore } from 'zustand/vanilla'
import { Workbench } from './workbench'
import { Panel } from '../symbiosis/panel'

export type StageState = {
  ready: boolean
  boot: string
  failed: boolean
  phase: number
  behavior: string
  fallback: boolean
  clean: boolean
  echo: boolean
  auto: boolean
  disassembled: boolean
  part: number
  separation: number
  note: string
  message: string
  reduced: boolean
  resolution: number
  sound: boolean
  fullscreen: boolean
  dialog?: 'settings' | 'snapshot'
  image?: string
  witness: boolean
}
export type StageCommands = {
  reset(): void
  change(phase: number): void
  forward(): void
  backward(): void
  pullMark(x: number, y: number): void
  sound(): void
  fullscreen(): void
  menu(): void
  closeDialog(): void
  capture(): void
  rotate(active: boolean): void
  inspect(active: boolean, part?: number): void
  separate(percent: number): void
  clean(on: boolean): void
  quality(value: number): void
  reduce(on: boolean): void
}

// Each mount owns its own ports. No module-global engine, GL context or DOM lookup.
export class ExperienceBridge {
  readonly lab = new Workbench()
  readonly bond = new Panel()
  readonly stage = createStore<StageState>(() => ({
    ready: false,
    boot: '正在唤醒 NØA',
    failed: false,
    phase: 0,
    behavior: 'dormant',
    fallback: false,
    clean: false,
    echo: false,
    auto: false,
    disassembled: false,
    part: -1,
    separation: 80,
    note: '',
    message: '',
    reduced: false,
    resolution: -1,
    sound: false,
    fullscreen: false,
    witness: false,
  }))
  commands?: StageCommands
  // Fast Refresh can restart effects without replacing the React provider.
  reset() {
    this.stage.setState(this.stage.getInitialState(), true)
    this.lab.store.setState(this.lab.store.getInitialState(), true)
    this.bond.store.setState(this.bond.store.getInitialState(), true)
  }
  fail = (boot: string) => this.stage.setState({ failed: true, boot })
}

export type StageEffects = {
  resetEye(): void
  resetLogo(): void
  flash(): void
  pulse(dx: number, dy: number): void
  change(
    transition: boolean,
    duration: number,
    letters: boolean,
    ending: boolean,
    studio: import('../types').View,
  ): void
}
