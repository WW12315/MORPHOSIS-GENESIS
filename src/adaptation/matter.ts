import { type XY, dist, limit, lerp } from '../runtime/types'
export const structures = ['wire', 'rail', 'membrane', 'field', 'barrier', 'ring'] as const
export type Kind = (typeof structures)[number]
export type Node = XY & { vx: number; vy: number; rx: number; ry: number; fixed: boolean }
export type Structure = { id: number; kind: Kind; nodes: Node[]; length: number[]; closed: boolean }
export function closest(p: XY, a: XY, b: XY) {
  const x = b.x - a.x,
    y = b.y - a.y,
    t = limit(((p.x - a.x) * x + (p.y - a.y) * y) / Math.max(1e-8, x * x + y * y))
  return { x: a.x + t * x, y: a.y + t * y, t }
}
export function build(id: number, path: XY[], kind: Kind): Structure | undefined {
  const ps = path.filter((p) => Number.isFinite(p.x + p.y))
  if (ps.length < 2) return
  const arc = [0]
  for (let i = 1; i < ps.length; i++) arc.push(arc[i - 1] + dist(ps[i - 1], ps[i]))
  const length = arc.at(-1)!
  if (length < 0.12) return
  const closed =
    kind === 'ring' ||
    kind === 'membrane' ||
    (kind === 'wire' && dist(ps[0], ps.at(-1)!) < Math.min(0.38, length * 0.18))
  if (closed && dist(ps[0], ps.at(-1)!) > 0.001) {
    arc.push(length + dist(ps[0], ps.at(-1)!))
    ps.push(ps[0])
  }
  const n = limit(Math.ceil(arc.at(-1)! / 0.095), closed ? 16 : 5, 72),
    nodes: Node[] = []
  for (let i = 0, j = 1; i < (closed ? n : n + 1); i++) {
    const d = (i / n) * arc.at(-1)!
    while (j < ps.length - 1 && arc[j] < d) j++
    const u = (d - arc[j - 1]) / Math.max(1e-8, arc[j] - arc[j - 1]),
      x = lerp(ps[j - 1].x, ps[j].x, u),
      y = lerp(ps[j - 1].y, ps[j].y, u)
    nodes.push({ x, y, rx: x, ry: y, vx: 0, vy: 0, fixed: !closed && (i === 0 || i === n) })
  }
  return {
    id,
    kind,
    nodes,
    closed,
    length: Array.from({ length: n }, (_, i) => dist(nodes[i], nodes[(i + 1) % nodes.length])),
  }
}
export function flex(obj: Structure, h: number, hold?: Node) {
  const v = obj.nodes,
    rigid = obj.kind === 'barrier' || obj.kind === 'rail'
  for (const p of v) {
    if (p.fixed || p === hold) continue
    const spring = rigid ? 120 : obj.closed ? 43 : 24
    p.vx = (p.vx + (p.rx - p.x) * spring * h) * 0.948
    p.vy = (p.vy + (p.ry - p.y) * spring * h) * 0.948
    p.x += p.vx * h
    p.y += p.vy * h
  }
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < obj.length.length; i++) {
      const a = v[i],
        b = v[(i + 1) % v.length],
        d = dist(a, b) || 0.00001,
        k = ((d - obj.length[i]) / d) * (rigid ? 0.46 : 0.29)
      const x = (b.x - a.x) * k,
        y = (b.y - a.y) * k
      if (a !== hold && !a.fixed) {
        a.x += x
        a.y += y
      }
      if (b !== hold && !b.fixed) {
        b.x -= x
        b.y -= y
      }
    }
}
