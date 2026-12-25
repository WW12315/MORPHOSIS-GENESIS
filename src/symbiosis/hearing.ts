import Analyzer from './recognition.worker?worker&inline'
import type { Cue } from './learning'
import type { Acoustic } from './features'

// The processor only buffers microphone input. It has no audio output and
// sends 36 ms snapshots directly to the analysis worker, not through the UI.
const captureSource = `
registerProcessor('noa-capture', class extends AudioWorkletProcessor {
  ring = new Float32Array(2048)
  pos = 0
  step = Math.round(sampleRate * 0.036)
  left = this.step
  process(inputs) {
    const block = inputs[0][0]
    if (!block) return true
    for (let i = 0; i < block.length; i++) {
      this.ring[this.pos] = block[i]
      this.pos = (this.pos + 1) & 2047
      if (--this.left) continue
      this.left = this.step
      const samples = new Float32Array(2048)
      samples.set(this.ring.subarray(this.pos))
      samples.set(this.ring.subarray(0, this.pos), 2048 - this.pos)
      const time = (currentFrame + i + 1) / sampleRate
      this.port.postMessage({ samples, rate: sampleRate, time }, [samples.buffer])
    }
    return true
  }
})`
async function captureNode(ctx: AudioContext) {
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return
  // A data URL also works for a double-clicked, origin-null standalone HTML file.
  const url = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(captureSource)
  try {
    await ctx.audioWorklet.addModule(url)
    return new AudioWorkletNode(ctx, 'noa-capture', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    })
  } catch {
    // A restrictive site policy may allow an analyser but not an inline module.
    return
  }
}

export class Hearing {
  private serial = 0
  private stream?: MediaStream
  private context?: AudioContext
  private worker?: Worker
  private capture?: AudioWorkletNode
  private timer = 0
  active = false
  starting = false
  constructor(
    private receive: (f: Acoustic, cue?: Cue) => void,
    private state: (error?: string) => void,
  ) {}
  stop(error?: string) {
    ++this.serial
    clearInterval(this.timer)
    if (this.capture) this.capture.onprocessorerror = null
    this.capture = undefined
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = undefined
    this.worker?.terminate()
    this.worker = undefined
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.active = this.starting = false
    this.state(error)
  }
  async toggle() {
    if (this.active || this.starting) {
      this.stop()
      return
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.stop('无法使用麦克风，请用 HTTPS 或本地预览。也可以直接敲击。')
      return
    }
    const ticket = ++this.serial
    this.starting = true
    this.state()
    try {
      const ctx = (this.context = new AudioContext())
      await ctx.resume()
      if (ticket !== this.serial) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      })
      if (ticket !== this.serial || document.hidden) {
        stream.getTracks().forEach((t) => t.stop())
        if (ticket === this.serial) this.stop()
        return
      }
      this.stream = stream
      const worker = (this.worker = new Analyzer())
      const source = ctx.createMediaStreamSource(stream)
      const fail = () => {
        if (ticket === this.serial) this.stop('聆听已中断，可以用敲击代替。')
      }
      stream.getAudioTracks().forEach((t) => (t.onended = fail))
      worker.onerror = fail
      let busy = false
      worker.onmessage = ({ data }) => {
        busy = false
        if (ticket === this.serial) this.receive(data.frame, data.cue)
      }
      const capture = await captureNode(ctx)
      if (ticket !== this.serial) return
      if (document.hidden) return this.stop()
      if (capture) {
        this.capture = capture
        capture.onprocessorerror = fail
        worker.postMessage({ port: capture.port }, [capture.port])
        source.connect(capture)
      } else {
        const node = ctx.createAnalyser()
        node.fftSize = 2048
        node.smoothingTimeConstant = 0.26
        source.connect(node)
        this.timer = window.setInterval(() => {
          if (busy || ticket !== this.serial) return
          const samples = new Float32Array(node.fftSize),
            spectrum = new Float32Array(node.frequencyBinCount)
          node.getFloatTimeDomainData(samples)
          node.getFloatFrequencyData(spectrum)
          busy = true
          worker.postMessage({ samples, spectrum, rate: ctx.sampleRate, time: ctx.currentTime }, [
            samples.buffer,
            spectrum.buffer,
          ])
        }, 36)
      }
      this.active = true
      this.starting = false
      this.state()
    } catch (e) {
      if (ticket === this.serial)
        this.stop(
          e instanceof DOMException && e.name === 'NotAllowedError'
            ? '未获麦克风权限，仍可使用敲击和画线。'
            : '没有可用的声音输入，仍可使用敲击和画线。',
        )
    }
  }
}
