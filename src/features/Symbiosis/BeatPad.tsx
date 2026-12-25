import styles from './Symbiosis.module.css'
import { useLayoutEffect, useRef } from 'react'
import { useBond, useBridge } from '../../app/hooks'
import { label } from '../../symbiosis/learning'

const shape = Array.from({ length: 38 }, (_, i) => {
  const x = i / 37
  return {
    band: Math.min(7, Math.floor(x * 8)),
    base: (1 - 0.8 * Math.abs(2 * x - 1)) * (0.45 + 0.55 * Math.cos(x * 31) ** 2),
  }
})
export function BeatPad() {
  const { bond } = useBridge()
  const count = useBond((s) => s.count)
  const strip = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const bars = Array.from(strip.current!.querySelectorAll('i'))
    bond.paint = (beat, n, bands) => {
      bars.forEach((bar, i) => {
        const { band, base } = shape[i]
        const hit = n > 0 && i === Math.min(36, n * 3)
        const height = 3 + base * (10 + 28 * beat) + bands[band] * 34 + (hit ? 12 : 0)
        bar.style.transform = `scaleY(${height / 48})`
        bar.classList.toggle(styles.lit, hit || (beat > 0.6 && i % 3 === 0))
      })
    }
    return () => {
      bond.paint = undefined
    }
  }, [bond])
  return (
    <button id="pad" data-do="tap" aria-label="敲击节奏" onClick={() => bond.command?.('tap', 0)}>
      <span className={styles.waveform} ref={strip} aria-hidden="true">
        {shape.map((_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className={styles.padText}>
        <b>敲击这里</b>
        <span id="beatCount">{count ? `${label(count)}  /  BEAT` : 'SPACE'}</span>
      </span>
    </button>
  )
}
