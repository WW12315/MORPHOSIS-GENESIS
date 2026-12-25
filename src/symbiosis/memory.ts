import type { Archive, Cue, Motion, Point } from './learning'

export const emptyArchive = (): Archive => ({
  version: 1,
  words: [],
  pairs: [],
  relation: { trust: 0, familiarity: 0, contacts: 0, skill: 0 },
})
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('不是有效的 NØA 记忆')
}
function num(n: unknown, lo = 0, hi = 1) {
  check(typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi)
  return n
}
function count(n: unknown, lo = 0, hi = 1e7) {
  check(Number.isSafeInteger(n))
  return num(n, lo, hi)
}
function motion(m: Motion): Motion {
  check(m && ['draw', 'open', 'fold', 'turn'].includes(m.kind))
  if (m.kind !== 'draw') return { kind: m.kind }
  check(Array.isArray(m.points) && m.points.length === 64)
  const points = m.points.map(({ x, y, t }: Point, i: number) => {
    check(i === 0 ? t === 0 : t > m.points[i - 1].t)
    return { x: num(x, -1.001, 1.001), y: num(y, -1.001, 1.001), t: num(t) }
  })
  check(points[63].t > 0.999)
  return { kind: 'draw', points, duration: num(m.duration ?? 1.5, 0.04, 12) }
}
function cue(c: Cue): Cue {
  check(c && (c.kind === 'tap' || c.kind === 'sound'))
  check(Array.isArray(c.beats) && c.beats.length >= 1 && c.beats.length <= 12 && c.beats[0] === 0)
  const beats = c.beats.map((x, i) => {
    check(!i || x > c.beats[i - 1])
    return num(x, 0, 16)
  })
  check(
    Array.isArray(c.frames) &&
      (c.kind === 'tap' ? c.frames.length === 0 : c.frames.length >= 2 && c.frames.length <= 96),
  )
  const frames = c.frames.map((row) => {
    check(Array.isArray(row) && row.length === 10)
    return row.map((x) => num(x))
  })
  return { kind: c.kind, beats, frames, duration: num(c.duration, 0, 16), strength: num(c.strength) }
}
// Reconstruct a bounded whitelist; imports never merge arbitrary keys into live objects.
export function validate(value: unknown): Archive {
  const data = value as Archive
  check(data && data.version === 1 && Array.isArray(data.words) && Array.isArray(data.pairs))
  check(data.words.length <= 32 && data.pairs.length <= 64 && data.relation)
  const r = data.relation
  const relation = {
    trust: num(r.trust),
    familiarity: num(r.familiarity),
    contacts: count(r.contacts),
    skill: count(r.skill, 0, 8),
  }
  const ids = new Set<number>(),
    keys = new Set<string>()
  const words = data.words.map((w) => {
    const id = count(w.id, 1)
    check(!ids.has(id) && Array.isArray(w.samples) && w.samples.length > 0 && w.samples.length <= 6)
    ids.add(id)
    return { id, hits: count(w.hits), samples: w.samples.map(cue), action: motion(w.action) }
  })
  const pairs = data.pairs.map(({ a, b, action }) => {
    const key = `${a}:${b}`
    check(ids.has(a) && ids.has(b) && !keys.has(key))
    keys.add(key)
    return action ? { a, b, action: motion(action) } : { a, b }
  })
  return { version: 1, relation, words, pairs }
}
export function forget(data: Archive, id: number) {
  data.words = data.words.filter((w) => w.id !== id)
  data.pairs = data.pairs.filter((p) => p.a !== id && p.b !== id)
}
export class MemoryBank {
  private db?: IDBDatabase
  private pending: Promise<void> = Promise.resolve()
  private unavailable: () => void
  constructor(unavailable: () => void) {
    this.unavailable = unavailable
  }
  async open(): Promise<Archive> {
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('morphosis-symbiosis', 1)
        let expired = false
        const timeout = setTimeout(() => {
          expired = true
          reject(Error('storage timeout'))
        }, 12000)
        req.onupgradeneeded = () => req.result.createObjectStore('mind')
        req.onblocked = req.onerror = () => {
          clearTimeout(timeout)
          expired = true
          reject(Error('storage unavailable'))
        }
        req.onsuccess = () => {
          clearTimeout(timeout)
          if (expired) req.result.close()
          else resolve(req.result)
        }
      })
      this.db.onversionchange = () => this.close()
      const record = await new Promise<unknown>((resolve, reject) => {
        const mind = this.db!.transaction('mind').objectStore('mind')
        const get = mind.get('genesis-3'),
          legacy = mind.get('local')
        legacy.onsuccess = () => resolve(get.result ?? legacy.result)
        legacy.onerror = () => reject(legacy.error)
        get.onerror = () => reject(get.error)
      })
      return record === undefined ? emptyArchive() : validate(record)
    } catch (error) {
      console.warn('NØA memory unavailable:', error instanceof Error ? error.name + ': ' + error.message : 'storage unavailable')
      this.close()
      return emptyArchive()
    }
  }
  dispose() {
    void this.pending.then(() => this.db?.close())
  }
  private close() {
    this.db?.close()
    this.db = undefined
    this.unavailable()
  }
  save(value: Archive) {
    if (!this.db) return Promise.resolve(false)
    const snapshot = validate(value)
    this.pending = this.pending
      .then(
        () =>
          new Promise<void>((resolve, reject) => {
            const tx = this.db!.transaction('mind', 'readwrite')
            tx.oncomplete = () => resolve()
            tx.onabort = () => reject(tx.error)
            tx.objectStore('mind').put(snapshot, 'genesis-3')
          }),
      )
      .catch(() => this.close())
    return this.pending.then(() => !!this.db)
  }
}
