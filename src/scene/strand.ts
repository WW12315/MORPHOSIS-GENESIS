import { Vector3 } from 'three'

// Inertial centreline with two kinematic ends. The rest arc is a guide, not
// the rendered path: the interior retains its velocity when the animal turns.
export class Strand {
  readonly points: Vector3[]
  private previous: Vector3[]
  private rest: Vector3[]
  private delta = new Vector3()
  private distance = new Vector3()
  private ready = false
  private count: number
  constructor(count: number) {
    this.count = count
    const grid = () => Array.from({ length: count + 1 }, () => new Vector3())
    this.points = grid()
    this.previous = grid()
    this.rest = grid()
  }
  reset() {
    this.ready = false
  }
  update(from: Vector3, to: Vector3, dt: number, time: number, side = 1) {
    const n = this.count,
      points = this.points,
      prev = this.previous,
      rest = this.rest
    const length = from.distanceTo(to),
      d = this.distance.subVectors(to, from)
    const reset =
      !this.ready ||
      length < 0.025 ||
      !Number.isFinite(dt) ||
      dt > 0.18 ||
      points[n].distanceTo(to) > 1.2 ||
      points[0].distanceTo(from) > 1.2
    const arc = Math.min(1.1, length * 0.27)
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        w = Math.sin(u * Math.PI),
        a = arc * w
      const guide = rest[i].copy(from).addScaledVector(d, u)
      guide.x += a * (0.64 - u) * 1.18 * side
      guide.y += a * (0.54 * Math.sin(time * 1.25 - 3.9 * u) - 0.18) * side
      guide.z += a * (0.56 + 0.38 * u)
      if (reset) {
        points[i].copy(guide)
        prev[i].copy(guide)
      }
    }
    this.ready = true
    points[0].copy(from)
    points[n].copy(to)
    if (reset || dt <= 0) return
    const sub = Math.ceil(dt * 120),
      h = dt / sub,
      friction = Math.exp(-13 * h)
    for (let s = 0; s < sub; s++) {
      for (let i = 1; i < n; i++) {
        const p = points[i]
        this.delta.subVectors(p, prev[i]).multiplyScalar(friction)
        prev[i].copy(p)
        p.add(this.delta).lerp(rest[i], Math.min(0.15, h * h * 240))
      }
      // Alternate the solve direction; never displace a locked root or tip.
      for (let pass = 0; pass < 4; pass++)
        for (let k = 0; k < n; k++) {
          const i = pass % 2 ? k : n - 1 - k,
            a = points[i],
            b = points[i + 1]
          this.delta.subVectors(b, a)
          const len = this.delta.length(),
            target = rest[i].distanceTo(rest[i + 1])
          if (len < 1e-7) continue
          this.delta.multiplyScalar((1 - target / len) * (i === 0 || i + 1 === n ? 0.88 : 0.44))
          if (i > 0) a.add(this.delta)
          if (i + 1 < n) b.sub(this.delta)
        }
      for (let i = 1; i < n; i++) {
        const p = points[i],
          u = i / n
        this.delta.addVectors(points[i - 1], points[i + 1]).multiplyScalar(0.5)
        p.lerp(this.delta, 0.36)
        const max = Math.min(0.34, length * 0.29) * Math.sin(u * Math.PI)
        if (p.distanceToSquared(rest[i]) > max * max) {
          p.sub(rest[i]).setLength(max).add(rest[i])
          prev[i].lerp(p, 0.55)
        }
      }
    }
  }
  tangent(i: number, out: Vector3) {
    out.subVectors(this.points[Math.min(this.count, i + 1)], this.points[Math.max(0, i - 1)])
    return out.lengthSq() < 1e-12 ? out.set(1, 0, 0) : out.normalize()
  }
}
