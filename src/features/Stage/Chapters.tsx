import { memo, useLayoutEffect, useRef } from 'react'
import { useBridge, useLab, useStage } from '../../app/hooks'
import gsap from 'gsap'

export const Identity = memo(function Identity() {
  const bridge = useBridge()
  const fallback = useStage((s) => s.fallback)
  const phase = useStage((s) => s.phase)
  const quick = useLab((s) => s.quick)
  const note = fallback ? '静帧浏览 · 拖动平移，滚轮缩放'
    : quick ? 'Enter 发送 · Esc 退出交流' : '按 Enter 或 / 随时交流'
  const section = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (bridge.stage.getState().reduced || !bridge.stage.getState().ready) return
    const tween = gsap.fromTo(
      section.current!.querySelectorAll('#designation, #name, #advance span'),
      { y: 5, opacity: 0.38 },
      {
        y: 0,
        opacity: 1,
        ease: 'power2.out',
        duration: 0.44,
        overwrite: true,
        clearProps: 'transform,opacity',
      },
    )
    return () => {
      tween.kill()
    }
  }, [bridge, phase])
  useLayoutEffect(() => {
    if (!note || bridge.stage.getState().reduced) return
    const tween = gsap.fromTo(
      section.current!.querySelector('#note'),
      { opacity: 0 },
      { opacity: 1, duration: 0.32, overwrite: true },
    )
    return () => {
      tween.kill()
    }
  }, [bridge, note])
  return (
    <section id="identity" ref={section} aria-label="生命体档案">
      <div className="eyebrow">
        <span className="index-bars" />
        <span id="designation">GENESIS &nbsp; / &nbsp; 04.0</span>
      </div>
      <h1>
        <span className="sr">NØA</span>
        <svg viewBox="0 0 394 130" id="noa" aria-hidden="true" fill="currentColor">
          <path d="M3 120V10h23l56 76V10h22v110H82L25 43v77Z" />
          <path
            fillRule="evenodd"
            d="M182 7a58 58 0 1 1-.01 116A58 58 0 0 1 182 7Zm0 21a35.5 37 0 1 0 .01 74A35.5 37 0 0 0 182 28Z"
          />
          <path d="M217 0h13l-83 130h-13Z" />
          <path fillRule="evenodd" d="M246 120 292 10h25l46 110h-25l-9-23h-50l-9 23Zm41-43h34l-17-43Z" />
        </svg>
      </h1>
      <div className="subtitle">
        <span id="name">数字生命实验</span>
        <small>行波型</small>
      </div>
      <div
        className="interaction-note"
        id="note"
        style={phase === 0 ? { position: 'absolute', top: '100%' } : undefined}
      >
        {note}
      </div>
      <button
        className="action"
        id="advance"
        hidden={fallback}
        onClick={() => {
          if (bridge.stage.getState().disassembled) bridge.commands?.inspect(false)
          if (quick) bridge.lab.focus()
          else bridge.lab.store.setState({ quick: true, dock: false })
        }}
      >
        <span>与我交流</span>
        <svg>
          <use href="#arr" />
        </svg>
      </button>
    </section>
  )
})
