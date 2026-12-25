import { limit, type Organ, type Side } from '../runtime/types'
export const sources = [
  'near',
  'away',
  'level',
  'pitch',
  'speed',
  'tap',
  'left',
  'right',
  'speech',
  'idle',
  'distance',
] as const
export const outputs = [
  'open',
  'fold',
  'spin',
  'height',
  'pulse',
  'reverse',
  'follow',
  'play',
  'stop',
  'wave',
] as const
export type Rule = {
  id: number
  src: (typeof sources)[number]
  output: (typeof outputs)[number]
  organ: Organ
  side: Side
  enabled: boolean
  name: string
  rate: number
}
export type Sensors = {
  distance: number
  level: number
  pitch: number
  speed: number
  taps: number
  x: number
  idle: number
}
export function teachRule(text: string, organ: Organ, side: Side, id: number): Rule | undefined {
  const s = text.replace(/[\s，,。]/g, '')
  if (!/当|如果|只要|每逢|越|一旦|的时候|就/.test(s) || /不要|禁止|别|不许/.test(s)) return
  const src: Rule['src'] | undefined = /敲|拍/.test(s)
    ? 'tap'
    : /音高|音调|声音越高/.test(s)
      ? 'pitch'
      : /声音|音量/.test(s)
        ? 'level'
        : /说话/.test(s)
          ? 'speech'
          : /速度|鼠标越快/.test(s)
            ? 'speed'
            : /静止|不动/.test(s)
              ? 'idle'
              : /距离|越近|越远/.test(s)
                ? 'distance'
                : /靠近|接近/.test(s)
                  ? 'near'
                  : /远离|离开/.test(s)
                    ? 'away'
                    : /在左/.test(s)
                      ? 'left'
                      : /在右/.test(s)
                        ? 'right'
                        : undefined
  const action = s.split(/就|则/).at(-1)!
  const output: Rule['output'] | undefined = /停/.test(action)
    ? 'stop'
    : /换.*方向|反向|反转/.test(s)
      ? 'reverse'
      : /转/.test(s)
        ? 'spin'
        : /闭|合拢|收起/.test(s)
          ? 'fold'
          : /展开|打开|张开/.test(s)
            ? 'open'
            : /高度|升|悬浮/.test(s)
              ? 'height'
              : /脉|跳/.test(s)
                ? 'pulse'
                : /看过来|追|跟/.test(s)
                  ? 'follow'
                  : /玩/.test(s)
                    ? 'play'
                    : /动|波浪|震/.test(s)
                      ? 'wave'
                      : undefined
  if (!src || !output) return
  return {
    id,
    src,
    output,
    organ,
    side,
    enabled: true,
    name: text.slice(0, 70),
    rate: /越慢|越小|越低|越远/.test(s) ? -1 : 1,
  }
}
export function install(rules: Rule[], rule: Rule) {
  if (rules.length >= 20) return false
  for (const r of rules)
    if (r.src === rule.src && r.organ === rule.organ && r.side === rule.side) r.enabled = false
  rules.push(rule)
  return true
}
export function evaluateRules(rules: Rule[], s: Sensors) {
  const signals = {
    near: +(s.distance < 1.15),
    away: +(s.distance > 2.62),
    level: s.level,
    pitch: limit(s.pitch / 600),
    speed: limit(s.speed),
    tap: +(s.taps >= 3),
    left: +(s.x < 0),
    right: +(s.x > 0),
    speech: +(s.level > 0.1),
    idle: +(s.idle > 5),
    distance: limit(1 - s.distance / 3),
  }
  const active = new Set<string>(),
    out: { r: Rule; value: number }[] = []
  for (let i = rules.length - 1; i >= 0; i--) {
    const r = rules[i],
      v = signals[r.src],
      key = r.organ + r.side
    if (!r.enabled || active.has(key) || v <= 0) continue
    active.add(key)
    out.push({ r, value: r.rate < 0 ? 1 - v : v })
  }
  return out
}
