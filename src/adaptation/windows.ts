import { type Snapshot } from './history'
import { limit, type XY } from '../runtime/types'
export type WindowFrame = {
  state: Snapshot
  camera: { yaw: number; pitch: number }
  ratio: number
  mouse: XY
}
type Bounds = { x: number; y: number; w: number; h: number; pixel: number }
type Packet =
  | { type: 'state'; frame: WindowFrame; box: Bounds }
  | { type: 'pointer'; p: XY; box: Bounds }
  | { type: 'closed' }
  | { type: 'intent'; text: string }
  | { type: 'ready'; box: Bounds }
function windowRect() {
  return {
    x: window.screenX + (outerWidth - innerWidth) * 0.5,
    y: window.screenY + (outerHeight - innerHeight),
    w: innerWidth,
    h: innerHeight,
    pixel: devicePixelRatio,
  }
}
export class WindowBridge {
  other = location.hash.startsWith('#noa-witness-') && !!window.opener
  private child?: Window
  private channel?: BroadcastChannel | MessagePort
  private last = 0
  private seen = 0
  private box?: Bounds
  private moved = -Infinity
  pointer?: XY
  incoming?: WindowFrame
  mode: '背面' | '剖视' | '同步' = '背面'
  private receive: (s: string) => void
  private notify: (s: string) => void
  constructor(receive: (s: string) => void, notify: (s: string) => void, signal?: AbortSignal) {
    this.receive = receive
    this.notify = notify
    if (this.other) {
      this.child = window.opener
      this.bind(location.hash.slice(1))
      // file: documents have opaque origins. Only a single port handshake crosses the
      // opener boundary. Scene data subsequently travels on the private port.
      if (location.protocol === 'file:') {
        const { port1, port2 } = new MessageChannel()
        this.channel = port1
        port1.onmessage = (e) => this.read(e.data)
        this.child!.postMessage({ key: this.key, connect: true }, '*', [port2])
      }
      this.send({ type: 'ready', box: windowRect() })
    }
    window.addEventListener(
      'message',
      (e) => {
        if (!this.child || e.source !== this.child || !this.key || e.data?.key !== this.key) return
        if (location.protocol === 'file:') {
          if (
            this.other ||
            this.channel ||
            !e.data.connect ||
            !e.ports[0] ||
            !['null', location.origin].includes(e.origin)
          )
            return
          this.channel = e.ports[0]
          this.channel.onmessage = (event) => this.read(event.data)
        } else if (e.origin === location.origin) this.read(e.data.value)
      },
      { signal },
    )
    window.addEventListener('pagehide', () => this.close(), { signal })
    signal?.addEventListener('abort', () => this.close(), { once: true })
  }
  private key = ''
  private bind(key: string) {
    this.key = key
    if (typeof BroadcastChannel !== 'undefined' && location.protocol !== 'file:') {
      try {
        this.channel = new BroadcastChannel(key)
        this.channel.onmessage = (e) => this.read(e.data)
      } catch {
        this.channel = undefined
      }
    }
  }
  get linked() {
    return !!this.child && !this.child.closed
  }
  open() {
    if (this.other) return
    if (this.linked) {
      this.child!.focus()
      return
    }
    this.close()
    const key = 'noa-witness-' + crypto.getRandomValues(new Uint32Array(2)).join('-')
    const url = new URL(location.href)
    url.hash = key
    const w = window.open(url.href, key, 'popup,width=760,height=660')
    if (!w) {
      this.notify('请允许打开辅助观察窗。')
      return
    }
    this.child = w
    this.bind(key)
    this.seen = performance.now()
    this.notify('观察窗已打开 · 将两个窗口靠近')
  }
  private send(p: Packet) {
    if (!this.linked) return
    if (this.channel) this.channel.postMessage(p)
    else if (location.protocol !== 'file:')
      this.child!.postMessage({ key: this.key, value: p }, location.origin)
  }
  private read(p: Packet) {
    if (!p || !this.child) return
    this.seen = performance.now()
    if (p.type === 'closed') {
      this.close(false)
      this.notify('连接已收回')
      return
    }
    if (p.type === 'state' && this.other) {
      this.incoming = p.frame
      this.box = p.box
    }
    if ((p.type === 'pointer' || p.type === 'ready') && !this.other) this.box = p.box
    if (p.type === 'pointer' && (!this.pointer || this.pointer.x !== p.p.x || this.pointer.y !== p.p.y)) {
      if (this.pointer) this.moved = this.seen
      this.pointer = p.p
    }
    if (p.type === 'intent' && !this.other && typeof p.text === 'string') this.receive(p.text.slice(0, 180))
  }
  remote() {
    return performance.now() - this.moved < 1200 ? this.pointer : undefined
  }
  relay(text: string) {
    if (!this.other) return false
    if (!this.linked) {
      this.notify('主窗口已断开')
      return true
    }
    this.send({ type: 'intent', text })
    return true
  }
  tick(p: XY, frame: () => WindowFrame) {
    if (!this.child) return
    if (this.child.closed) {
      this.close(false)
      this.notify('观察窗口已断开')
      return
    }
    const now = performance.now()
    if (now - this.last < 65) return
    this.last = now
    if (this.other) this.send({ type: 'pointer', p, box: windowRect() })
    else this.send({ type: 'state', frame: frame(), box: windowRect() })
  }
  link(cx: number, cy: number, factor: number) {
    if (!this.box || performance.now() - this.seen > 3400) return
    const a = windowRect(),
      b = this.box
    const x = b.x + b.w * 0.52 - a.x - cx,
      y = cy - (b.y + b.h * 0.5 - a.y)
    return { x: limit(x / factor, -10, 10), y: limit(y / factor, -7, 7) }
  }
  close(tell = true) {
    if (tell) this.send({ type: 'closed' })
    this.channel?.close()
    this.channel = undefined
    this.child = undefined
    this.box = undefined
    this.incoming = undefined
    this.pointer = undefined
    this.moved = -Infinity
  }
}
