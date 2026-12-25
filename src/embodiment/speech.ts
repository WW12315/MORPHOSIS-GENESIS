import { joinMotion, motionPrefix } from './language'

const errors: Record<string, string> = {
  'not-allowed': '未获语言识别许可，请检查麦克风权限。',
  'service-not-allowed': '浏览器未允许使用转写服务，可改用文字指令。',
  'audio-capture': '无法采集声音，请检查麦克风设备。',
  'language-not-supported': '当前转写服务不支持中文，请输入文字。',
  network: '语音识别网络连接失败，可重试或输入文字。',
  aborted: '语音转写已中断，可重新开启。',
}
type EventResults = {
  resultIndex: number
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }>
}
type Recognizer = {
  continuous: boolean
  lang: string
  interimResults: boolean
  start(): void
  abort(): void
  onstart: () => void
  onresult: (e: EventResults) => void
  onend: () => void
  onerror: (e: { error: string }) => void
}
type VoiceBrowser = Window & {
  SpeechRecognition?: new () => Recognizer
  webkitSpeechRecognition?: new () => Recognizer
}
export class Speech {
  private recognition?: Recognizer
  private epoch = 0
  private timer = 0
  private fragment = ''
  private fragmentTimer = 0
  private attempts = 0
  active = false
  private command: (t: string) => void
  private report: (active: boolean, status: string) => void
  private learned: () => readonly string[]
  constructor(
    command: (t: string) => void,
    report: (active: boolean, status: string) => void,
    learned: () => readonly string[] = () => [],
  ) {
    this.command = command
    this.report = report
    this.learned = learned
  }
  private clearFragment() {
    clearTimeout(this.fragmentTimer)
    this.fragment = ''
  }
  private joinFragment(text: string) {
    const previous = this.fragment
    this.clearFragment()
    const prefix = (previous && motionPrefix(previous + text)) || motionPrefix(text)
    if (!prefix) return previous ? joinMotion(previous, text, this.learned()) : text
    // Hold a known incomplete modifier only. Never buffer an arbitrary sentence or a stop.
    this.fragment = prefix
    this.fragmentTimer = setTimeout(() => this.clearFragment(), 1600)
    this.report(true, '已识别 · ' + this.fragment + '（缺少动作）')
  }
  get provider() {
    const w = window as VoiceBrowser
    return w.SpeechRecognition ?? w.webkitSpeechRecognition
  }
  start() {
    this.stop()
    const ctor = this.provider
    if (!ctor || !window.isSecureContext) {
      this.report(false, '当前环境无法转写，可用文字指令或本地聆听。')
      return
    }
    const epoch = ++this.epoch
    this.active = true
    this.attempts = 0
    const listen = () => {
      if (epoch !== this.epoch || document.hidden) return
      try {
        const v = (this.recognition = new ctor())
        v.lang = 'zh-CN'
        v.continuous = true
        v.interimResults = true
        const committed = new Set<number>()
        const current = () => epoch === this.epoch && this.recognition === v
        v.onstart = () => {
          if (current()) this.report(true, '正在听中文指令 · 试试“慢慢旋转”')
        }
        v.onresult = (e) => {
          if (!current() || document.hidden) return
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const row = e.results[i],
              t = row[0].transcript.trim()
            if (!t || committed.has(i)) continue
            this.attempts = 0
            if (!row.isFinal) {
              this.report(true, '识别中 · ' + t)
              continue
            }
            committed.add(i)
            const phrase = this.joinFragment(t)
            if (!phrase) continue
            this.report(true, '已转写 · ' + phrase)
            this.command(phrase)
            if (!current()) return
          }
        }
        v.onerror = (e) => {
          if (!current()) return
          if (e.error === 'no-speech') {
            this.clearFragment()
            this.report(true, '未检测到语音 · 请再说一次')
            return
          }
          this.stop(errors[e.error] ?? '语音转写失败（' + e.error + '），请输入文字。')
        }
        v.onend = () => {
          if (!current()) return
          this.recognition = undefined
          this.clearFragment()
          if (++this.attempts > 2 || document.hidden) {
            this.stop('语言识别已结束')
            return
          }
          this.timer = window.setTimeout(listen, 360)
        }
        this.report(true, '正在连接中文语音识别…')
        v.start()
      } catch {
        this.stop('无法开启语音，请用文字输入。')
      }
    }
    listen()
  }
  stop(reason = '语言识别已关闭') {
    ++this.epoch
    clearTimeout(this.timer)
    this.clearFragment()
    const was = this.active
    this.active = false
    try {
      this.recognition?.abort()
    } catch {
      /* Already disconnected. */
    }
    this.recognition = undefined
    if (was) this.report(false, reason)
  }
}
