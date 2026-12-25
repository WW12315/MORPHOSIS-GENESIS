import type { Life } from '../symbiosis/life'
import type { Mind } from './archive'
import type { Ball } from '../adaptation/world'
import { limit, dist, type XY } from './types'

export type Aim = '探索' | '亲近' | '承接' | '重访' | '邀请' | '休憩' | '调整'
export type Skill =
  | '感知'
  | '靠近'
  | '避让'
  | '转向'
  | '舒展'
  | '折叠'
  | '偏转'
  | '协调'
  | '支撑'
  | '借力'
  | '传递'
  | '模仿'
  | '示意'
  | '等待'
  | '凝聚'
export type Intent = {
  id: number
  goal: Aim
  target: number
  age: number
  priority: number
  budget: number
  destination: XY
  skills: Skill[]
  state: '进行' | '暂停'
  attempts: number
}
export type Situation = {
  life: Life
  mind: Mind
  drops: Ball[]
  cursor: XY
  present: boolean
  novelty: number
  rail?: XY
  wind: number
  available: boolean
  reduced: boolean
  seedPath?: XY
  canCreate: boolean
  social: boolean
}
const clip = (p: XY) => ({ x: limit(p.x, -2.3, 2.3), y: limit(p.y, -1.9, 1.9) })
function roll(m: Mind) {
  m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0
  return m.seed / 4294967296
}
// Goals evaluate needs. Independent effectors bid for one channel each, not one authored clip per goal.
export function compose(i: Intent, s: Situation, ball?: Ball) {
  const d = dist(i.destination, { x: 0, y: 0 }),
    c = s.mind.character
  const alarm = s.life.fear + s.wind * 0.15,
    energy = s.life.energy,
    resting = i.goal === '休憩'
  const wantObject = i.goal === '承接' || i.goal === '邀请'
  const skills: Skill[] = ['感知']
  function channel(...options: [Skill, number][]) {
    const best = options.reduce((a, b) => (a[1] >= b[1] ? a : b))
    if (best[1] > 0.15) skills.push(best[0])
  }
  channel(
    ['等待', resting ? 2 : 0.19],
    ['避让', alarm * 1.28],
    ['靠近', d * 0.23 + (i.goal === '亲近' ? 0.55 : 0) + c.gentle * 0.36],
    ['转向', 0.26 + s.novelty * 0.4],
  )
  channel(
    ['折叠', resting ? 1 : 0.1 + alarm],
    ['舒展', energy * 0.46 + (wantObject ? 0.25 : 0)],
    ['偏转', s.wind * 0.25 + (i.goal === '调整' ? 0.7 : 0.1)],
    ['协调', i.goal === '探索' ? 0.7 : c.balance * 0.56],
  )
  if (!resting) {
    channel(
      ['支撑', wantObject && ball?.id ? 0.88 : 0],
      ['借力', wantObject && ball && s.rail && (s.mind.misses > 0 || s.wind > 1) ? 1 : 0],
      ['凝聚', wantObject && !ball && s.canCreate ? 0.92 : 0],
      ['模仿', s.seedPath ? (i.goal === '重访' ? 0.95 : c.imitation * 0.42) : 0],
    )
    if (i.goal === '邀请' && ball) skills.push('传递')
    if (i.goal === '邀请' || (s.social && i.goal === '亲近' && c.signal > 0.5)) skills.push('示意')
  }
  return skills
}
export class Agency {
  intent?: Intent
  private serial = 0
  private previous?: Aim
  private wait = 2.6
  private timer = 0
  private requested = 0
  private ignored = new Set<number>()
  private recent = new Map<Aim, number>()
  private clock = 0
  invitation = false
  revisit = false
  settled() {
    // A completed transfer satisfies both the need to support and to initiate.
    this.recent.set('承接', this.clock)
    this.recent.set('邀请', this.clock)
  }
  reconsider() {
    this.timer = 0
    if (this.intent && this.intent.goal !== '休憩')
      this.intent.budget = Math.min(this.intent.budget, this.intent.age + 1.9)
  }
  pause() {
    if (this.intent) this.intent.state = '暂停'
  }
  cancel(target = 0) {
    if (target > 0) this.ignored.add(target)
    if (this.intent?.target) this.ignored.add(this.intent.target)
    if (this.requested) this.ignored.add(this.requested)
    this.requested = 0
    this.invitation = this.revisit = false
    this.finish(3)
  }
  finish(delay = 0.8) {
    if (this.intent) {
      this.previous = this.intent.goal
      this.recent.set(this.intent.goal, this.clock)
    }
    this.intent = undefined
    this.wait = delay
    this.timer = 0
  }
  offer(id: number, invitation = false) {
    this.ignored.delete(id)
    this.requested = id
    this.invitation = invitation
    this.finish(0.04)
  }
  tick(dt: number, s: Situation) {
    if (!s.available || s.reduced) {
      this.pause()
      return
    }
    this.clock += dt
    if (this.intent && this.intent.state === '暂停') this.timer = 0
    if (this.intent) this.intent.age += dt
    else if ((this.wait -= dt) > 0) return
    if ((this.timer -= dt) > 0) return this.intent
    this.timer = 0.19
    if (
      this.intent &&
      (this.intent.age > this.intent.budget ||
        (this.intent.target && !s.drops.some((b) => b.id === this.intent!.target)))
    )
      this.finish()
    if (!this.intent && this.wait > 0) return
    const { mind: m, life: l } = s,
      c = m.character
    const candidates = s.drops.filter((b) => b.id > 0 && !this.ignored.has(b.id))
    if (this.ignored.size > 24)
      this.ignored = new Set(s.drops.map((b) => b.id).filter((id) => this.ignored.has(id)))
    if (this.requested && !candidates.some((b) => b.id === this.requested)) {
      this.requested = 0
      this.invitation = false
    }
    const focus =
      candidates.find((b) => b.id === this.requested) ??
      candidates.slice().sort((a, b) => Number(a.lost) - Number(b.lost) || b.heat - a.heat || b.id - a.id)[0]
    if (!this.intent) {
      const options: [Aim, number][] = [
        ['探索', l.curiosity + 0.34 + s.novelty * 0.4],
        ['调整', 0.36 + s.wind * 0.35 + l.fear + Math.min(0.36, m.misses * 0.06) + l.fatigue * 0.21],
        ['休憩', l.fatigue * 1.35 + 1 - l.energy],
        ['重访', s.seedPath?.x !== undefined ? c.imitation + 0.64 : -2],
        ['亲近', s.present ? c.gentle * 0.52 + l.trust * 0.7 + l.attention * 0.7 - l.fear : -2],
        [
          '邀请',
          s.canCreate || focus
            ? l.socialDrive * 0.68 +
              c.initiative * 0.68 +
              c.signal * 0.48 +
              (m.duet ? 0.25 : 0) -
              (focus?.origin === 'self' && !s.social ? 0.22 : 0)
            : -2,
        ],
        [
          '承接',
          focus?.id
            ? 1.03 +
              focus.heat * 0.36 +
              c.balance * 0.65 -
              (focus.origin === 'self' ? Math.min(0.46, m.success * 0.039) : 0)
            : -2,
        ],
      ]
      const [goal, priority] = options
        .map(([name, v]): [Aim, number] => {
          const direct =
            (this.revisit && name === '重访' && !!s.seedPath) ||
            (this.requested && name === (this.invitation ? '邀请' : '承接')) ||
            (this.invitation && name === '邀请')
          return [
            name,
            direct
              ? 5
              : v +
                (roll(m) - 0.5) * 0.45 -
                (name === this.previous ? 0.64 : 0) -
                limit(1 - (this.clock - (this.recent.get(name) ?? -100)) / 28) * 0.52,
          ]
        })
        .sort((a, b) => b[1] - a[1])[0]
      const target = goal === '承接' || goal === '邀请' ? (focus?.id ?? 0) : 0
      const destination = clip(
        goal === '重访' && s.seedPath
          ? s.seedPath
          : goal === '亲近'
            ? s.cursor
            : { x: (roll(m) - 0.5) * 4.1, y: (roll(m) - 0.5) * 3.8 },
      )
      this.intent = {
        goal,
        id: ++this.serial,
        target,
        destination,
        age: 0,
        priority,
        budget: goal === '休憩' ? 9 + 6 * l.fatigue : 5 + roll(m) * 4,
        skills: [],
        state: '进行',
        attempts: 0,
      }
      this.requested = 0
      this.invitation = this.revisit = false
    }
    const i = this.intent
    const ball = s.drops.find((b) => b.id === i.target)
    if (ball) i.destination = clip({ x: ball.x + ball.vx * 0.17, y: ball.y + ball.vy * 0.17 })
    if (i.goal === '亲近' && s.present) i.destination = clip(s.cursor)
    const skills = compose(i, s, ball)
    if (skills.join() !== i.skills.join()) i.attempts++
    i.skills = skills
    i.state = '进行'
    return i
  }
}
