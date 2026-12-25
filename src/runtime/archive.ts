import type { Trace } from '../genesis/imprint'
import { foundation, type Adaptation } from '../genesis/morphology'
import { limit } from './types'
export const meanings = [
  '接力',
  '靠近',
  '轨迹',
  '外甲',
  '液滴',
  '邀请',
  '纤维',
  '薄膜',
  '轨道',
  '屏障',
  '流场',
  '展开',
  '收拢',
  '旋转',
] as const
export type Meaning = (typeof meanings)[number]
export type Concept = { word: string; meaning: Meaning; confidence: number; sample?: number }
export type Cue = {
  key: number
  kind: 'contact' | 'offer' | 'stroke'
  count: number
  strength: number
  last: number
}
export const tendencies = ['gentle', 'balance', 'imitation', 'initiative', 'signal'] as const
export type Tendency = (typeof tendencies)[number]
export type Character = Record<Tendency, number>
const events = ['试探', '保留', '回退', '协作', '独立承接'] as const
export type Mind = {
  milestones: { at: number; event: (typeof events)[number] }[]
  unfinished?: { goal: '重访' | '邀请'; at: number }
  traces: Trace[]
  words: Concept[]
  cues: Cue[]
  structure: Adaptation
  character: Character
  evidence: number
  visits: number
  success: number
  misses: number
  duet: number
  seed: number
}
export const origin = (): Mind => ({
  milestones: [],
  traces: [],
  words: [],
  cues: [],
  structure: foundation(),
  character: { gentle: 0.5, balance: 0.5, imitation: 0.5, initiative: 0.5, signal: 0.5 },
  evidence: 0,
  visits: 0,
  success: 0,
  misses: 0,
  duet: 0,
  seed: 42041,
})
export function experience(m: Mind, kind: Tendency, value: number) {
  const k = Math.min(0.024, 0.012 + m.evidence * 0.0003)
  m.character[kind] = limit(m.character[kind] + k * (limit(value) - m.character[kind]))
  m.evidence = Math.min(1e7, m.evidence + 1)
}
function valid(v: unknown): asserts v {
  if (!v) throw Error('个体档案无效')
}
function num(v: number, lo = 0, hi = 1) {
  valid(Number.isFinite(v) && v >= lo && v <= hi)
  return v
}
function count(v: number, hi = 1e7) {
  valid(Number.isInteger(v))
  return num(v, 0, hi)
}
export function validateMind(m: Mind): Mind {
  valid(
    m &&
      Array.isArray(m.traces) &&
      m.traces.length <= 48 &&
      Array.isArray(m.words) &&
      m.words.length <= 96 &&
      Array.isArray(m.cues) &&
      m.cues.length <= 64,
  )
  const a = origin()
  for (const key of ['evidence', 'visits', 'success', 'misses', 'duet'] as const) a[key] = count(m[key])
  a.seed = count(m.seed, 4294967295)
  if (m.milestones !== undefined) {
    valid(Array.isArray(m.milestones) && m.milestones.length <= 24)
    a.milestones = m.milestones.map(({ at, event }) => {
      valid(events.includes(event))
      return { event, at: count(at, 9e15) }
    })
  }
  if (m.unfinished !== undefined) {
    valid(m.unfinished.goal === '邀请' || m.unfinished.goal === '重访')
    a.unfinished = { goal: m.unfinished.goal, at: count(m.unfinished.at, 9e15) }
  }
  for (const k of tendencies) a.character[k] = num(m.character[k])
  for (const k of ['span', 'tendon', 'reach'] as const) a.structure[k] = num(m.structure[k])
  const traceIds = new Set<number>()
  a.traces = m.traces.map(({ id, path, confidence, hits, last }) => {
    const key = count(id ?? last, 9e15)
    valid(!traceIds.has(key))
    traceIds.add(key)
    valid(Array.isArray(path) && path.length === 32)
    return {
      id: key,
      path: path.map((p) => ({ x: num(p.x, -16, 16), y: num(p.y, -16, 16) })),
      confidence: num(confidence),
      hits: count(hits, 1000),
      last: num(last, 0, 9e15),
    }
  })
  const used = new Set<string>()
  a.words = m.words.map(({ word, meaning, confidence, sample }) => {
    valid(
      typeof word === 'string' &&
        word.trim() &&
        word.length <= 24 &&
        !used.has(word) &&
        meanings.includes(meaning),
    )
    used.add(word)
    valid(meaning !== '轨迹' || (sample !== undefined && traceIds.has(sample)))
    return {
      word,
      meaning,
      confidence: num(confidence),
      ...(sample === undefined ? {} : { sample: count(sample, 9e15) }),
    }
  })
  a.cues = m.cues.map((c) => {
    valid(['contact', 'offer', 'stroke'].includes(c.kind))
    return {
      key: count(c.key, 4294967295),
      kind: c.kind,
      count: count(c.count, 1000),
      strength: num(c.strength),
      last: num(c.last, 0, 9e15),
    }
  })
  return a
}
