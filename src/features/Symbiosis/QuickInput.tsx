import { useEffect, useRef } from 'react'
import { useLab, useBridge, useStage } from '../../app/hooks'
import styles from './QuickInput.module.css'
export function QuickInput() {
  const { lab } = useBridge(),
    open = useLab((s) => s.quick),
    focusRequest = useLab((s) => s.focusRequest),
    thought = useLab((s) => s.thought),
    fallback = useStage((s) => s.fallback)
  const input = useRef<HTMLInputElement>(null),
    composing = useRef(false)
  const close = () => lab.store.setState({ quick: false })
  useEffect(() => {
    composing.current = false
    if (!open || fallback) return
    input.current?.focus()
    // While drawing the canvas owns Escape. Return to the same draft on release.
    const resume = (e: PointerEvent) => {
      if (e.button === 0 && e.target instanceof HTMLCanvasElement && e.target.id === 'world')
        input.current?.focus({ preventScroll: true })
    }
    window.addEventListener('pointerup', resume)
    return () => window.removeEventListener('pointerup', resume)
  }, [open, fallback, focusRequest])
  useEffect(() => {
    if (!thought) return
    const id = setTimeout(() => lab.store.setState({ thought: undefined }), 3800)
    return () => clearTimeout(id)
  }, [thought, lab])
  if (fallback) return null
  return (
    <>
      {thought && (
        <div
          key={thought.serial}
          className={styles.thought}
          role="status"
          style={{ left: `clamp(16vw, ${thought.x}px, 81vw)`, top: `clamp(16vh, ${thought.y - 62}px, 74vh)` }}
        >
          {thought.text}
        </div>
      )}
      {open && (
        <form
          className={styles.quick}
          onSubmit={(e) => {
            e.preventDefault()
            const field = input.current
            if (composing.current || !field || !lab.commands) return
            const q = field.value.trim()
            if (q) {
              lab.commands.say(q)
              field.value = ''
            }
            field.focus({ preventScroll: true })
          }}
        >
          <span> / </span>
          <input
            ref={input}
            autoComplete="off"
            aria-label="与 NØA 交流"
            maxLength={180}
            placeholder="你在做什么？"
            onCompositionStart={() => (composing.current = true)}
            onCompositionEnd={() => (composing.current = false)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.nativeEvent.isComposing || composing.current || e.nativeEvent.keyCode === 229) return
              if (e.key === 'Escape') {
                e.preventDefault()
                close()
              }
            }}
          />
          <button aria-label="发送">
            <svg>
              <use href="#arr" />
            </svg>
          </button>
          <button type="button" aria-label="关闭输入" onClick={close}>
            <svg>
              <use href="#exit" />
            </svg>
          </button>
        </form>
      )}
    </>
  )
}
