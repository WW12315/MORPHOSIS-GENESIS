import { Studio } from '../scene/studio'
import { PhotoStudy } from '../study'
import type { ExperienceBridge } from '../bridge/experience'
import type { Frame } from '../state'

// A 2D context cannot be acquired on a WebGL canvas. Only React replaces the
// canvas (by key); the engine gets its new ref synchronously before drawing.
export type Mount = {
  bridge: ExperienceBridge
  canvas: HTMLCanvasElement
  fallbackCanvas: () => HTMLCanvasElement
  signal: AbortSignal
}
export function createDisplay(host: Mount, frame: Frame, onLost: () => void) {
  const { canvas, signal, bridge } = host
  bridge.stage.setState({ boot: '正在唤醒行波' })
  let studio: Studio | undefined
  try {
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
    if (!context) throw Error('WebGL2 not available')
    studio = new Studio(canvas)
    bridge.stage.setState({ boot: '正在初始化材质' })
    studio.draw(frame)
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault()
        onLost()
      },
      { signal, once: true },
    )
    return studio
  } catch (error) {
    studio?.dispose()
    console.warn('3D unavailable:', error)
    return undefined
  }
}
export function createStill(host: Mount, onError: () => void) {
  host.bridge.stage.setState({ boot: '正在准备静帧', resolution: -1, auto: false })
  return new PhotoStudy(host.fallbackCanvas(), onError)
}

export class FrameBudget {
  private resolution = -1
  private low = 0
  private steady = 0
  private validFrames = 0
  private accumDt = 0
  select(value: number) {
    this.resolution = value
    this.low = this.steady = this.validFrames = this.accumDt = 0
  }
  sample(studio: Studio, dt: number) {
    if (this.resolution !== -1 || dt > 0.42 || dt < 0.003) return
    this.validFrames++
    this.accumDt += dt
    if (this.accumDt < 1.4) return
    const fps = this.validFrames / this.accumDt
    this.accumDt = this.validFrames = 0
    this.low = fps < 32 ? this.low + 1 : 0
    this.steady = fps > 56 ? this.steady + 1 : 0
    if (this.low >= 2 && studio.quality > 0) {
      studio.resize(0)
      this.low = 0
    }
    if (this.steady >= 11 && studio.quality === 0) {
      studio.resize(1)
      this.steady = 0
    }
  }
}
