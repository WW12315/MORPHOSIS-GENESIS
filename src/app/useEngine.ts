import { useEffect, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { mountEngine } from '../engine/mountEngine'
import { stageEffects } from '../features/Stage/effects'
import { useBridge } from './hooks'

// Scheduled after commit: React's StrictMode probe is cancelled before it can
// create a renderer, start a second animation loop or open the memory banks.
export function useEngine(root: RefObject<HTMLElement | null>) {
  const bridge = useBridge()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const fail = (event: Event) => bridge.fail((event as CustomEvent<string>).detail)
    window.addEventListener('noa:load-error', fail, { signal })
    const frame = requestAnimationFrame(() => {
      if (signal.aborted) return
      if (bridge.stage.getState().ready || bridge.stage.getState().failed) flushSync(() => bridge.reset())
      if (getComputedStyle(document.documentElement).getPropertyValue('--noa-styled').trim() !== '1') {
        bridge.fail('界面样式加载失败')
        return
      }
      try {
        mountEngine(
          {
            bridge,
            signal,
            canvas: canvas.current!,
            fallbackCanvas() {
              flushSync(() => bridge.stage.setState({ fallback: true }))
              return canvas.current!
            },
          },
          stageEffects(root.current!, signal),
        )
      } catch (error) {
        controller.abort()
        bridge.fail('初始化未完成，请重新加载。')
        console.error(error)
      }
    })
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
    }
  }, [bridge, root])
  return canvas
}
