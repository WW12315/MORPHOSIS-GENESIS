import type { Frame } from './state'
import type { View } from './types'

import source from './stills/wave04.webp?url'

export class PhotoStudy implements View {
  cx = 1
  cy = 1
  zoom = 1
  factor = 1
  quality = 0
  ctx: CanvasRenderingContext2D
  private still = new Image()
  private last = ''
  get hasFrame() {
    return this.last !== ''
  }
  constructor(
    public canvas: HTMLCanvasElement,
    onError: () => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
    this.still.onerror = onError
    this.still.src = source
    this.resize()
  }
  resize() {
    const dpr = Math.min(1.5, devicePixelRatio)
    this.canvas.width = innerWidth * dpr
    this.canvas.height = innerHeight * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.last = ''
    this.factor = Math.min(innerHeight, innerWidth / 1.46) / 6.56
  }
  project(t: number) {
    const u = Math.max(0, Math.min(1, t)) * 2 - 1
    return { x: this.cx + this.factor * this.zoom * u * 2.75, y: this.cy }
  }
  draw(f: Frame) {
    const img = this.still
    if (!img || !img.complete || !img.naturalWidth) return
    const state = [f.zoom.toFixed(3), f.panX.toFixed(1), f.panY.toFixed(1)].join(':')
    if (state === this.last) return
    const ctx = this.ctx,
      W = innerWidth,
      H = innerHeight
    this.cx = W * 0.615 + f.panX
    this.cy = H * 0.475 + f.panY
    this.zoom = f.zoom
    const h = Math.min(H, W / 1.798) * f.zoom,
      w = h * img.naturalWidth / img.naturalHeight
    const x = this.cx - w / 2,
      y = this.cy - h * 0.475
    // Extend the edge pixels of the backing paper when letterboxing a wide monitor.
    ctx.fillStyle = '#ecece9'
    ctx.fillRect(0, 0, W, H)
    if (x > 0) ctx.drawImage(img, 0, 0, 1, img.height, 0, y, x + 1, h)
    if (x + w < W) ctx.drawImage(img, img.width - 1, 0, 1, img.height, x + w - 1, y, W - x - w + 1, h)
    ctx.drawImage(img, x, y, w, h)
    if (y > 0.5)
      ctx.drawImage(
        this.canvas,
        0,
        Math.ceil((y * this.canvas.width) / W),
        this.canvas.width,
        1,
        0,
        0,
        W,
        y + 1,
      )
    if (y + h < H - 0.5)
      ctx.drawImage(
        this.canvas,
        0,
        Math.max(0, Math.floor(((y + h) * this.canvas.width) / W) - 1),
        this.canvas.width,
        1,
        0,
        y + h - 1,
        W,
        H - y - h + 1,
      )
    this.last = state
  }
}
