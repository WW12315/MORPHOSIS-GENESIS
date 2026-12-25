import { type XY, type XYZ, zero, limit, dist, follow } from '../runtime/types'
export type Magnet = XY & { strength: number; range: number }
export type Fields = {
  gravity: XY
  previous?: XY
  wind: XY
  gust: XY
  magnets: Magnet[]
  lamp: XYZ
  vortex: number
}
export const freshFields = (): Fields => ({
  gravity: { x: 0, y: -3 },
  wind: zero(),
  gust: zero(),
  magnets: [],
  lamp: { x: -0.53, y: 0.86, z: 0.57 },
  vortex: 0,
})
export function attract(f: Fields, p: XY, push = false) {
  const old = f.magnets.findIndex((m) => dist(m, p) < 0.21)
  if (old !== -1) {
    f.magnets.splice(old, 1)
    return
  }
  if (f.magnets.length >= 6) f.magnets.shift()
  f.magnets.push({ ...p, strength: push ? -13 : 13, range: 1.7 })
}
export function updateFields(f: Fields, dt: number) {
  f.vortex *= Math.exp(-1.5 * dt)
  f.wind.x = follow(f.wind.x, 0, 3, dt)
  f.wind.y = follow(f.wind.y, 0, 3, dt)
}
export function force(f: Fields, p: XY, metal = 1) {
  const wind = Math.max(0, 1 - dist(p, f.gust) / 3)
  let x = f.gravity.x + wind * (f.wind.x - (p.y - f.gust.y) * f.vortex),
    y = f.gravity.y + wind * (f.wind.y + (p.x - f.gust.x) * f.vortex)
  for (const m of f.magnets) {
    const d = dist(m, p),
      k = (metal * m.strength * limit(1 - d / m.range) ** 2) / Math.max(0.12, d)
    x += (m.x - p.x) * k
    y += (m.y - p.y) * k
  }
  return { x: limit(x, -27, 27), y: limit(y, -27, 27) }
}
