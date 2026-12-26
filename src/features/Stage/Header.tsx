import './interaction.css'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { useBond, useBridge, useLab, useStage } from '../../app/hooks'

function Wordmark() {
  const bridge = useBridge()
  const eye = useRef<HTMLSpanElement>(null)
  const down = useRef<{ x: number; y: number; id: number } | null>(null)
  function release() {
    eye.current?.style.removeProperty('transition')
    eye.current?.style.removeProperty('transform')
    down.current = null
  }
  useLayoutEffect(() => {
    window.addEventListener('blur', release)
    return () => window.removeEventListener('blur', release)
  }, [])
  return (
    <button id="home" aria-label="MORPHOSIS 视角复位" onClick={() => bridge.commands?.reset()}>
      <svg id="brand" viewBox="0 0 54 32" aria-hidden="true">
        <use href="#brandMark" />
      </svg>
      <span className="word">
        M<span id="eye1">O</span>RPH
        <span
          id="eye2"
          ref={eye}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            down.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
            e.currentTarget.setPointerCapture(e.pointerId)
            e.currentTarget.style.transition = 'none'
          }}
          onPointerMove={(e) => {
            const start = down.current
            if (start?.id === e.pointerId)
              e.currentTarget.style.transform = `translate(${(e.clientX - start.x) * 0.66}px,${(e.clientY - start.y) * 0.66}px) scale(1.85)`
          }}
          onPointerUp={(e) => {
            const start = down.current
            if (start?.id !== e.pointerId) return
            release()
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14)
              bridge.commands?.pullMark(e.clientX, e.clientY)
            else bridge.commands?.reset()
          }}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          O
        </span>
        SIS
      </span>
    </button>
  )
}
const micLabels = { quiet: '感知 开', input: '有输入', heard: '已听到', recognized: '已识别' } as const
const speechLabels = { connecting: '连接中', ready: '语音 开', recognizing: '识别中', transcribed: '已转写' }
type MicMode = 'mic' | 'micVoice'

function PerceptionControl() {
  const { bond } = useBridge()
  const pending = useBond((s) => s.pending)
  const listening = useBond((s) => s.listening)
  const micStatus = useBond((s) => s.micStatus)
  const phase = useBond((s) => s.speechPhase)
  const supported = useBond((s) => s.speechSupported)
  const teaching = useBond((s) => s.open)
  const labOpen = useLab((s) => s.open)
  const [mode, setMode] = useState<MicMode>()
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const active = pending || listening
  const voice = mode === 'micVoice'
  const unavailable = !supported
    ? '当前浏览器或页面不支持语音识别，可改用声音感知。'
    : teaching || labOpen ? '请先退出当前面板，再开启语音交互。' : ''
  const chooseFirst = !mode || (voice && !!unavailable)
  const liveLabel = phase === 'off' ? micLabels[micStatus] : speechLabels[phase]
  const label = pending ? '等待授权' : listening ? liveLabel : voice ? '语音 关' : '感知 关'
  const start = chooseFirst ? '选择感知模式'
    : voice ? '开启语音交互 · 可能使用在线识别' : '开启声音感知 · 仅本地分析'
  const action = pending ? '取消本次聆听' : listening ? '关闭麦克风' : start

  useLayoutEffect(() => {
    if (!opener) return
    const close = () => setOpener(null)
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) close()
    }
    const selected = menu.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled')
    const first = selected ?? menu.current?.querySelector('button')
    first?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('visibilitychange', close)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('visibilitychange', close)
    }
  }, [opener])

  function dismiss() {
    setOpener(null)
    opener?.focus({ preventScroll: true })
  }
  function chooseMode(next: MicMode) {
    dismiss()
    if (active && mode === next) return
    setMode(next)
    bond.command?.(next, 0)
  }
  return (
    <div
      className="perception"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') e.stopPropagation()
        if (!opener) return
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          dismiss()
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const choices = menu.current?.querySelectorAll<HTMLButtonElement>('button:enabled')
          choices?.[e.key === 'ArrowDown' ? choices.length - 1 : 0]?.focus()
        }
      }}
    >
      <button
        id="listen"
        aria-pressed={listening}
        aria-label={action}
        aria-describedby="listenLabel"
        aria-expanded={!active && chooseFirst ? !!opener : undefined}
        aria-controls={!active && chooseFirst ? 'perceptionModes' : undefined}
        data-tip={opener ? undefined : action}
        data-input={listening && micStatus !== 'quiet'}
        onClick={(e) => {
          if (active) {
            setOpener(null)
            bond.command?.('micOff', 0)
          } else if (chooseFirst) setOpener(opener ? null : e.currentTarget)
          else chooseMode(mode)
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="8.5" y="2" width="7" height="12" rx="3.5" />
          <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" />
        </svg>
        <span id="listenLabel" aria-live="polite">{label}</span>
      </button>
      <button
        className="perception-toggle"
        aria-label="切换感知模式"
        aria-expanded={!!opener}
        aria-controls="perceptionModes"
        onClick={(e) => setOpener(opener ? null : e.currentTarget)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
      </button>
      <div id="perceptionModes" ref={menu} role="group" aria-label="感知模式" hidden={!opener}>
        <button aria-pressed={mode === 'mic'} onClick={() => chooseMode('mic')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-9v14m5-17v20m5-15v10m4-8v6" /></svg>
          <span>声音感知<small>感受音量与节奏，仅在本地分析。</small></span>
        </button>
        <button aria-pressed={voice} disabled={!!unavailable} onClick={() => chooseMode('micVoice')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.7-5A9 9 0 1 1 21 11Z" />
            <path d="M8 10v2m4-4v6m4-4v2" />
          </svg>
          <span>
            语音交互
            <small>{unavailable || '用中文指挥 NØA，试试「慢慢旋转」。'}</small>
            {!unavailable && <small>浏览器可能将语音发送至在线识别服务。点击同意并开启。</small>}
          </span>
        </button>
      </div>
    </div>
  )
}

function InteractionMenu() {
  const bridge = useBridge()
  const { lab, bond, stage } = bridge
  const labOpen = useLab((s) => s.open)
  const bondOpen = useBond((s) => s.open)
  const dock = useLab((s) => s.dock)
  const unavailable = useLab((s) => !s.available)
  const witness = useStage((s) => s.witness)
  return (
    <>
      <button
        id="bond"
        hidden={unavailable || witness}
        aria-controls="genesisDock"
        aria-expanded={dock || bondOpen || labOpen}
        data-tip="教它动作 · 合奏 · 记忆"
        onClick={() => {
          if (stage.getState().disassembled) bridge.commands?.inspect(false)
          if (labOpen) lab.commands?.action('close')
          if (bondOpen) bond.command?.('close', 0)
          lab.store.setState({ dock: !dock, quick: false })
        }}
      >
        <svg viewBox="0 0 26 26" aria-hidden="true">
          <ellipse cx="13" cy="13" rx="5.5" ry="11" transform="rotate(45 13 13)" />
          <ellipse cx="13" cy="13" rx="5.5" ry="11" transform="rotate(-45 13 13)" />
          <circle cx="13" cy="13" r="1.5" fill="currentColor" />
        </svg>
        共生
      </button>
      {!unavailable && !witness && <PerceptionControl />}
    </>
  )
}
export const Header = memo(function Header() {
  const bridge = useBridge()
  const sound = useStage((s) => s.sound)
  const full = useStage((s) => s.fullscreen)
  const label = full ? '退出全屏' : '全屏'
  return (
    <header>
      <Wordmark />
      <nav className="top" aria-label="体验选项">
        <InteractionMenu />
        <button
          id="sound"
          aria-pressed={sound}
          aria-label={sound ? '关闭声音' : '开启声音'}
          data-tip="声音 · M"
          onClick={() => bridge.commands?.sound()}
        >
          <span className="levels">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span id="soundLabel">声音 {sound ? '开' : '关'}</span>
        </button>
        <i className="divider" />
        <button
          id="full"
          className="icon"
          aria-label={label}
          data-tip={`${label} · F`}
          onClick={() => bridge.commands?.fullscreen()}
        >
          <svg>
            <use href={full ? '#contract' : '#expand'} />
          </svg>
        </button>
        <button
          id="menu"
          className="icon"
          aria-label="打开菜单"
          aria-haspopup="dialog"
          onClick={() => bridge.commands?.menu()}
        >
          <svg viewBox="0 0 28 22">
            <path d="M1 7h26M1 15h26" />
          </svg>
        </button>
      </nav>
    </header>
  )
})
