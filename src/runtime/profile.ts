import { type Drawing, type FormName, type Pose, type Take, spineCount } from '../runtime/types'
import { forms } from '../embodiment/forms'
import { newborn, type Traits } from '../genesis/evolution'
import { artwork, type Sculpture } from '../genesis/creation'
import { type Growth, organs, prices } from '../genesis/growth'
import { available } from '../genesis/material'
import { type Rule, sources, outputs } from '../adaptation/rules'
import { type Variant, variants } from '../embodiment/motion'
import { origin, validateMind, type Mind } from './archive'
export type ExperienceRecord = {
  mind: Mind
  traits: Traits
  wear: number[]
  rules: Rule[]
  growth: Growth[]
  takes: Take[]
  drawings: Drawing[]
  gifts: Sculpture[]
  variant: Variant
  bindings: { id: number; take: string }[]
}
export const blank = (n: number): ExperienceRecord => ({
  traits: newborn(),
  mind: origin(),
  wear: Array(n + 1).fill(0),
  rules: [],
  growth: [],
  takes: [],
  drawings: [],
  gifts: [],
  variant: '忠实',
  bindings: [],
})
export function check(v: unknown): asserts v {
  if (!v) throw Error('档案结构不符合要求')
}
export function num(v: number, a = 0, b = 1) {
  check(Number.isFinite(v) && v >= a && v <= b)
  return v
}
function vec(a: number[], n: number, m = 10) {
  check(Array.isArray(a) && a.length === n)
  return a.map((x) => num(x, -m, m))
}
// Five decimals is finer than one screen pixel even at the maximum camera zoom.
const precision = (n: number) => Math.round(n * 1e5) / 1e5
function list<T>(a: T[], n: number) {
  check(Array.isArray(a) && a.length <= n)
  return a
}
export function name(v: string, n = 36) {
  check(typeof v === 'string' && !!v.trim() && v.length <= n)
  return v.trim()
}
export function traits(a: Traits) {
  return {
    calm: num(a.calm),
    openness: num(a.openness),
    rhythm: num(a.rhythm),
    curiosity: num(a.curiosity),
    visits: num(a.visits, 0, 1e7),
    experience: num(a.experience, 0, 1e7),
  }
}
export function pose(p: Pose, n: number): Pose {
  check(forms.includes(p.form))
  return {
    form: p.form as FormName,
    angles: vec(p.angles, n, 2).map(precision),
    spine: vec(p.spine, spineCount * 4).map(precision),
    yaw: num(p.yaw ?? 0, -1e7, 1e7),
    rotation: num(p.rotation, -1e7, 1e7),
    tilt: num(p.tilt, -10, 10),
    zoom: num(p.zoom, 0.1, 4),
    lift: num(p.lift, -4, 4),
    core: num(p.core),
    filament: num(p.filament),
    bend: num(p.bend, -5, 5),
    twist: num(p.twist, -5, 5),
    shift: num(p.shift, -5, 5),
  }
}
export function drawing(d: Drawing): Drawing {
  check(d.kind === 'draw' && Array.isArray(d.points) && d.points.length === 64)
  check(d.points[0].t === 0 && d.points[63].t === 1)
  let last = -1
  const points = d.points.map((v) => {
    check(v.t > last)
    last = v.t
    return { x: num(v.x, -1.2, 1.2), y: num(v.y, -1.2, 1.2), t: num(v.t) }
  })
  return { kind: 'draw', points, duration: num(d.duration, 0.001, 12) }
}
export function validateGift(v: ReturnType<typeof artwork>): Sculpture {
  check(
    Number.isInteger(v.code) &&
      Number.isInteger(v.petals) &&
      v.format === 'NOA·OBJECT' &&
      v.version === 1 &&
      Array.isArray(v.points) &&
      v.points.length === 160,
  )
  return {
    code: num(v.code, 0, 1e6),
    points: v.points.map((p) => ({ x: num(p.x, -3, 3), y: num(p.y, -3, 3), z: num(p.z, -3, 3) })),
    petals: num(v.petals, 3, 20),
    twist: num(v.twist, 0, 8),
    tempo: num(v.tempo, 0.1, 5),
    age: 0,
    angle: 0,
    x: 0,
    y: 0,
  }
}
export function validateProfile(a: ExperienceRecord, n: number): ExperienceRecord {
  const out = blank(n)
  out.traits = traits(a.traits)
  if (a.mind !== undefined) out.mind = validateMind(a.mind)
  out.wear = vec(a.wear, n + 1, 1).map((x) => num(x))
  check(variants.includes(a.variant))
  out.variant = a.variant
  out.drawings = list(a.drawings, 12).map(drawing)
  out.rules = list(a.rules, 20).map((r) => {
    check(
      Number.isInteger(r.id) &&
        Math.abs(r.rate) === 1 &&
        sources.includes(r.src) &&
        outputs.includes(r.output) &&
        ['shell', 'shield', 'gill', 'vane', 'core', 'body', 'spine', 'all', 'filament'].includes(r.organ) &&
        ['left', 'right', 'both', 'top', 'bottom', 'here', 'next'].includes(r.side) &&
        typeof r.enabled === 'boolean',
    )
    return {
      id: num(r.id, 0, 1e7),
      src: r.src,
      output: r.output,
      organ: r.organ,
      side: r.side,
      enabled: r.enabled,
      name: name(r.name, 70),
      rate: num(r.rate, -1, 1),
    }
  })
  out.growth = list(a.growth, 8).map((g) => {
    const ix = organs.indexOf(g.kind)
    check(
      Math.abs(g.rate) === 1 &&
        (!g.draw || g.draw.length === 14) &&
        ix >= 0 &&
        Number.isInteger(g.root) &&
        g.cost === prices[ix],
    )
    const draw = g.draw
      ? list(g.draw, 14).map((p) => ({ x: num(p.x, -2, 2), y: num(p.y, -2, 2) }))
      : undefined
    return {
      root: num(g.root, 1, n),
      kind: g.kind,
      cost: prices[ix],
      age: num(g.age, 0, 8),
      phase: num(g.phase, 0, 1000),
      angle: num(g.angle, -10, 10),
      extension: num(g.extension, 0, 2),
      rate: num(g.rate, -1, 1),
      draw,
    }
  })
  check(available(out.growth) >= 0)
  out.takes = list(a.takes, 10).map((item) => {
    check(item.frames.length > 0)
    return {
      name: name(item.name),
      frames: list(item.frames, 120).map((p) => pose(p, n)),
      period: num(item.period, 0.04, 5),
    }
  })
  check(new Set(out.takes.map((t) => t.name)).size === out.takes.length)
  check(new Set(out.rules.map((r) => r.id)).size === out.rules.length)
  out.bindings = list(a.bindings, 32)
    .map((b) => ({ id: num(b.id, 1, 1e9), take: name(b.take) }))
    .filter((b) => out.takes.some((t) => t.name === b.take))
  out.gifts = list(a.gifts, 9).map((g) => validateGift(artwork(g)))
  return out
}
export class ProfileStore {
  private timer = 0
  private db?: IDBDatabase
  private epoch = 0
  private ready = false
  private deferred?: ExperienceRecord
  private n: number
  private warn: () => void
  constructor(n: number, warn: () => void) {
    this.n = n
    this.warn = warn
  }
  private disposed = false
  dispose() {
    this.disposed = true
    clearTimeout(this.timer)
    this.db?.close()
  }
  async open(apply: (p: ExperienceRecord) => void) {
    try {
      const req = indexedDB.open('morphosis-genesis', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('profiles')
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        let expired = false
        const timer = setTimeout(() => {
          expired = true
          reject(Error('storage timeout'))
        }, 12000)
        req.onsuccess = () => {
          clearTimeout(timer)
          if (expired) req.result.close()
          else resolve(req.result)
        }
        req.onerror = req.onblocked = () => {
          clearTimeout(timer)
          expired = true
          reject(Error('storage'))
        }
      })
      if (this.disposed) { this.db.close(); return }
      this.db.onversionchange = () => this.db?.close()
      const store = this.db.transaction('profiles').objectStore('profiles')
      const get = store.get('genesis-3'),
        legacy = store.get('main')
      const data = await new Promise<ExperienceRecord | undefined>((resolve, reject) => {
        legacy.onsuccess = () => resolve(get.result ?? legacy.result)
        legacy.onerror = () => reject(Error('read'))
        get.onerror = () => reject(Error('read'))
      })
      if (this.disposed) return
      const p = data ? validateProfile(data, this.n) : blank(this.n)
      // Never replace a stored collection with the empty boot-time profile on first touch.
      if (this.deferred) {
        const early = this.deferred
        if (early.mind.evidence || early.mind.words.length) {
          p.mind.traces.push(
            ...early.mind.traces
              .filter((x) => !p.mind.traces.some((t) => t.id === x.id))
              .slice(0, 48 - p.mind.traces.length),
          )
          p.mind.words.push(
            ...early.mind.words
              .filter(
                (x) =>
                  !p.mind.words.some((y) => x.word === y.word) &&
                  (!x.sample || p.mind.traces.some((t) => t.id === x.sample)),
              )
              .slice(0, 96 - p.mind.words.length),
          )
        }
        p.drawings = [...p.drawings, ...early.drawings].slice(-12)
        p.gifts = [...p.gifts, ...early.gifts].slice(-9)
        for (const g of early.growth)
          if (p.growth.length < 8 && available(p.growth) >= g.cost) p.growth.push(g)
        for (const a of early.takes)
          if (p.takes.length < 10 && !p.takes.some((t) => t.name === a.name)) p.takes.push(a)
        for (const r of early.rules)
          if (p.rules.length < 20) p.rules.push({ ...r, id: 1 + Math.max(0, ...p.rules.map((v) => v.id)) })
        p.wear = p.wear.map((w, i) => Math.max(w, early.wear[i]))
        p.traits.experience += early.traits.experience
      }
      this.ready = true
      this.deferred = undefined
      apply(p)
      this.save(p)
    } catch {
      this.ready = true
      this.db?.close()
      this.db = undefined
      this.warn()
    }
  }
  async commit(value: ExperienceRecord): Promise<boolean> {
    if (!this.ready || !this.db || this.disposed) return false
    try {
      const snapshot = validateProfile(value, this.n)
      const tx = this.db.transaction('profiles', 'readwrite')
      tx.objectStore('profiles').put(snapshot, 'genesis-3')
      return await new Promise<boolean>((resolve) => {
        tx.oncomplete = () => resolve(true)
        tx.onabort = () => {
          this.warn()
          resolve(false)
        }
      })
    } catch {
      this.warn()
      return false
    }
  }
  save(value: ExperienceRecord, now = false) {
    if (this.disposed) return
    if (!this.ready) {
      this.deferred = value
      return
    }
    clearTimeout(this.timer)
    const epoch = ++this.epoch
    const flush = () => {
      if (epoch !== this.epoch) return
      void this.commit(value)
    }
    if (now) flush()
    else this.timer = window.setTimeout(flush, 410)
  }
}
