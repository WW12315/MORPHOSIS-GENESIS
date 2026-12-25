import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useStage } from '../../app/hooks'

export function BootScreen() {
  const ready = useStage((s) => s.ready)
  const label = useStage((s) => s.boot)
  const failed = useStage((s) => s.failed)
  const reduced = useStage((s) => s.reduced)
  const [done, setDone] = useState(false)
  const screen = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!ready) {
      if (done) setDone(false)
      return
    }
    if (done) return
    window.dispatchEvent(new Event('noa:ready'))
    if (reduced) {
      setDone(true)
      return
    }
    const intro = gsap.timeline({ onComplete: () => setDone(true) })
    intro.to(screen.current, { opacity: 0, duration: 0.32 }).from(
      '#chrome > header, #identity, #chrome > footer',
      {
        opacity: 0,
        y: 5,
        stagger: 0.055,
        duration: 0.48,
        clearProps: 'opacity,transform',
      },
      0,
    )
    return () => {
      intro.kill()
    }
  }, [ready, reduced, done])
  if (done) return null
  return (
    <div id="boot" ref={screen} inert={ready} style={ready ? { pointerEvents: 'none' } : undefined}>
      <svg width="64" height="38" viewBox="0 0 54 32" aria-hidden="true">
        <use href="#brandMark" />
      </svg>
      <strong>MORPHOSIS</strong>
      <span className="boot-signal" aria-hidden="true" />
      <span id="bootStatus" role="status">
        {label}
      </span>
      <a id="bootRetry" href="" hidden={!failed}>
        重新唤醒
      </a>
    </div>
  )
}
