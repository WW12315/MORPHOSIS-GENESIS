import type { Relation } from './learning'
export type Intent = 'probe' | 'introspect' | 'stretch' | 'play' | 'sleep' | 'recall' | 'invite' | 'mimic'
const unit = (x: number) => Math.max(0, Math.min(x, 1))
const follow = (x: number, y: number, rate: number, dt: number) =>
  unit(x + (y - x) * (1 - Math.exp(-dt * rate)))

// These drives are never shown as scores. They are integrated in foreground time.
export class Life {
  energy = 0.88
  curiosity = 0.78
  arousal = 0.26
  fear = 0.06
  attention = 0.5
  socialDrive = 0.53
  fatigue = 0.07
  private clock = 0
  private habituation = 0
  private lastLevel = 0
  private used = new Map<string, number>()
  private nextChoice = 0
  relation: Relation
  constructor(relation: Relation) {
    this.relation = relation
  }
  get trust() {
    return this.relation.trust
  }
  get familiarity() {
    return this.relation.familiarity
  }
  get approaches() {
    return this.relation.contacts >= 3 && this.trust >= 0.55 && this.fear < 0.32
  }
  feedback() {
    this.relation.familiarity = unit(this.familiarity + 0.025)
    this.curiosity = unit(this.curiosity + 0.035)
  }
  touch(_tip: boolean) {
    const gentle = 1 - this.fear * 0.48
    this.relation.trust = unit(this.trust + 0.072 * gentle)
    this.relation.familiarity = unit(this.familiarity + 0.036 * gentle)
    this.relation.contacts = Math.min(1e7, this.relation.contacts + 1)
    this.socialDrive *= 0.52
    this.fear *= 0.48
    this.curiosity = unit(this.curiosity + 0.08)
  }
  perceive(level: number, known: boolean) {
    const repeat = Math.abs(this.lastLevel - level) < 0.16
    this.habituation = repeat ? unit(this.habituation + 0.14) : 0.04
    this.lastLevel = level
    const salience = level * (1 - 0.72 * this.habituation)
    this.arousal = unit(this.arousal + salience * 0.38)
    this.attention = unit(this.attention + 0.32 * salience)
    this.fear = unit(this.fear + (known ? -0.12 : salience * 0.25))
    this.curiosity = unit(this.curiosity + (known ? 0.04 : salience * 0.17))
  }
  update(dt: number, state: string, nearby: boolean, tension: number, volume: number) {
    this.clock += dt
    const asleep = state === 'sleep',
      effort = asleep ? 0 : state === 'stretch' || state === 'play' ? 1 : 0.34
    this.energy = unit(this.energy + dt * (asleep ? 0.071 : 0.002 - 0.013 * effort))
    this.fatigue = unit(this.fatigue + dt * (asleep ? -0.082 : 0.003 + 0.006 * effort))
    this.fear = follow(this.fear, tension * (1 - this.trust * 0.54), tension > this.fear ? 3.8 : 0.71, dt)
    this.arousal = follow(
      this.arousal,
      asleep ? 0.02 : 0.13 + volume * 0.53 + 0.46 * this.fear + 0.12 * effort,
      1.6,
      dt,
    )
    this.attention = follow(this.attention, nearby ? 0.9 : volume > 0.09 ? 0.8 : 0.22, 1.8, dt)
    this.socialDrive = unit(this.socialDrive + dt * (asleep ? -0.012 : 0.009))
    this.curiosity = follow(this.curiosity, 0.74 - 0.48 * this.fatigue + 0.14 * this.attention, 0.13, dt)
    this.habituation = unit(this.habituation - dt * 0.035)
  }
  choose(
    input: { phase: number; hasTarget: boolean; remembered: boolean; fresh: boolean },
    last: string,
  ): Intent {
    const canReach = input.phase < 2,
      present = input.hasTarget,
      sleepiness = 0.7 * this.fatigue + 0.5 * (1 - this.energy)
    const scores: [Intent, number][] = [
      ['probe', canReach ? 0.4 + this.curiosity * 0.27 + this.attention * 0.41 - this.fear : 0.17],
      ['introspect', 0.44 + 0.8 * this.fear + 0.16 * (1 - this.attention)],
      ['stretch', 0.31 + 0.43 * this.energy - 0.12 * this.arousal],
      ['sleep', sleepiness * 1.35 + (present ? -0.29 : 0.08)],
      ['play', canReach ? 0.18 + 0.46 * this.curiosity + 0.39 * this.energy - 0.34 * this.fear : -10],
      ['invite', canReach && present ? 0.22 + 0.77 * this.socialDrive + 0.24 * this.trust : -10],
      ['recall', canReach && input.remembered ? 0.79 + 0.22 * this.familiarity : -10],
      ['mimic', input.fresh ? 2 : -10],
    ]
    this.nextChoice++
    let best: Intent = 'introspect',
      max = -Infinity
    for (const [name, score] of scores) {
      const elapsed = this.clock - (this.used.get(name) ?? -100)
      const cooldown = unit(1 - elapsed / 72)
      const repeated = name === last || (name === 'probe' && (last === 'hesitate' || last === 'observe'))
      const utility =
        score - cooldown * 0.95 - (repeated ? 1 : 0) + 0.053 * Math.sin(this.nextChoice * 1.4 + score * 7)
      if (utility > max) {
        best = name
        max = utility
      }
    }
    this.used.set(best, this.clock)
    if (best === 'invite' || best === 'probe') this.socialDrive *= 0.53
    if (best === 'play') this.curiosity *= 0.67
    return best
  }
}
