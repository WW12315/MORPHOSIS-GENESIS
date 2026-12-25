import gsap from 'gsap'
import type { View } from '../../types'

// React owns the nodes. GSAP only writes transient transform/opacity values.
export function stageEffects(root: HTMLElement, signal: AbortSignal) {
  const eye = root.querySelector('#eye1')!
  const logo = root.querySelector('#noa')!
  const word = root.querySelector<HTMLElement>('.word')!
  const flash = root.querySelector('#flash')!
  const cells = Array.from(root.querySelectorAll<HTMLElement>('#trail .cell'))
  signal.addEventListener('abort', () => gsap.killTweensOf([eye, logo, flash, ...cells]), { once: true })
  function lettering(reverse: boolean, studio: View) {
    const box = word.getBoundingClientRect()
    const start = studio.cx,
      end = studio.cy
    for (const [index, s] of cells.entries()) {
      const a = 0.4 + index * 0.68,
        b = { x: box.x + (index * box.width) / 9, y: box.y, rotate: 0, opacity: 0.74, scale: 1 },
        c = {
          x: start + Math.cos(a) * 1.8 * studio.factor,
          y: end + Math.sin(a) * 1.8 * studio.factor,
          rotate: 220 + a * 57,
          opacity: 0,
          scale: 0.24,
        }
      gsap.fromTo(s, reverse ? c : b, {
        ...(reverse ? b : c),
        duration: 0.93,
        delay: index * 0.043,
        ease: 'power2.inOut',
        overwrite: true,
        onComplete: () => {
          s.style.opacity = '0'
        },
      })
    }
  }

  return {
    resetEye() {
      gsap.killTweensOf(eye)
      gsap.set(eye, { clearProps: 'transform' })
    },
    resetLogo() {
      gsap.killTweensOf(logo)
      gsap.set(logo, { clearProps: 'transform' })
    },
    flash() {
      gsap.fromTo(flash, { opacity: 0.6 }, { opacity: 0, duration: 0.27, overwrite: true })
    },
    pulse(dx: number, dy: number) {
      gsap.fromTo(
        eye,
        { x: dx, y: dy, scale: 1.5 },
        { scale: 1.12, x: 0, y: 0, ease: 'power2.out', duration: 0.42, overwrite: true },
      )
    },
    change(transition: boolean, duration: number, letters: boolean, ending: boolean, studio: View) {
      gsap.fromTo(
        logo,
        { scaleX: 1, x: 0 },
        {
          scaleX: transition ? 0.5 : 0.96,
          x: transition ? 21 : 3,
          transformOrigin: 'right center',
          duration: duration * 0.37,
          repeat: 1,
          yoyo: true,
          ease: 'power2.inOut',
          overwrite: true,
        },
      )
      if (letters) lettering(ending, studio)
    },
  }
}
