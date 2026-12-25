// Small resonator bank. No sound device is opened until the sound control is used.
export class Voice {
  active = false
  context?: AudioContext
  master?: GainNode
  private motor?: OscillatorNode
  private bed?: GainNode
  private noise?: AudioBuffer
  private next = 0
  private init() {
    const ctx = (this.context = new AudioContext())
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -18
    limiter.ratio.value = 6
    this.master.connect(limiter)
    limiter.connect(ctx.destination)
    const bed = (this.bed = ctx.createGain())
    bed.gain.value = 0.037
    bed.connect(this.master)
    for (const hz of [46.25, 69.27, 92.85, 138.59, 184.98]) {
      const osc = (this.motor = ctx.createOscillator())
      osc.frequency.value = hz
      osc.connect(bed)
      osc.start()
    }
    const n = (this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.36), ctx.sampleRate))
    const a = n.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
  }
  async toggle() {
    if (!this.context) this.init()
    const c = this.context!
    await c.resume()
    this.active = !this.active
    this.master!.gain.setTargetAtTime(this.active ? 0.58 : 0, c.currentTime, 0.043)
    if (this.active) this.chime(330, 494, 0.45, 0.08)
    return this.active
  }
  async pause(hidden: boolean) {
    if (!this.context) return
    if (hidden) await this.context.suspend()
    else if (this.active) await this.context.resume()
  }
  chime(hz: number, end: number, duration: number, level: number, pan = 0, delay = 0, click = false) {
    if (!this.active || !this.context) return
    const c = this.context,
      t = c.currentTime + delay,
      gain = c.createGain(),
      panner = c.createStereoPanner()
    panner.pan.value = Math.min(1, Math.max(-1, pan))
    panner.connect(this.master!)
    gain.connect(panner)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(level, t + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    if (click) {
      const filter = c.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = 3
      const sample = c.createBufferSource()
      sample.buffer = this.noise!
      sample.connect(filter).connect(gain)
      sample.start(t)
      sample.stop(t + duration)
    } else {
      const osc = c.createOscillator()
      osc.frequency.setValueAtTime(hz, t)
      osc.frequency.exponentialRampToValueAtTime(end, t + duration)
      osc.connect(gain)
      osc.start(t)
      osc.stop(t + duration + 0.02)
    }
  }
  strike(pan = 0) {
    this.chime(114, 48, 0.77, 0.22, pan)
    this.chime(630, 480, 0.47, 0.054, pan, 0.01)
    this.chime(3480, 310, 0.09, 0.21, pan, 0, true)
  }
  shift(index: number) {
    const tone = [110, 138.59, 164.81, 207.65, 82.41][index]
    this.chime(tone * 0.6, tone, 1.56, 0.165)
    this.chime(tone * 2, tone * 2.02, 1.83, 0.065, 0.32, 0.09)
    for (let i = 0; i < 6; i++) this.chime(1200 + i * 390, 300, 0.11, 0.15, 0.15 * i - 0.4, i * 0.058, true)
  }
  update(speed: number, pan: number, pressure: number) {
    if (!this.active || !this.context) return
    const t = this.context.currentTime
    this.motor!.frequency.setTargetAtTime(185 + speed * 68 + pressure * 37, t, 0.12)
    this.bed!.gain.setTargetAtTime(0.027 + 0.008 * Math.sin(t * 0.74) + 0.014 * pressure, t, 0.14)
    if (speed > 0.4 && this.next < t) {
      this.next = t + 0.124
      this.chime(600 + speed * 870, 440, 0.09, 0.082, pan, 0, true)
    }
  }
}
