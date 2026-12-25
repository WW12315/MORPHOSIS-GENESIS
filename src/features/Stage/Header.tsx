import './interaction.css'
import { memo, useLayoutEffect, useRef } from 'react'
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
function InteractionMenu() {
  const bridge = useBridge()
  const { lab, bond, stage } = bridge
  const labOpen = useLab((s) => s.open)
  const bondOpen = useBond((s) => s.open)
  const pending = useBond((s) => s.pending)
  const listening = useBond((s) => s.listening)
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
      <button
        id="listen"
        hidden={unavailable || witness}
        aria-pressed={listening}
        aria-label={pending ? '取消聆听' : listening ? '关闭麦克风' : '开启麦克风'}
        data-tip="本地感知声音 · 不保存录音"
        onClick={() => bond.command?.('mic', 0)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="8.5" y="2" width="7" height="12" rx="3.5" />
          <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" />
        </svg>
        <span id="listenLabel">{pending ? '取消' : listening ? '感知 开' : '感知 关'}</span>
      </button>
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
