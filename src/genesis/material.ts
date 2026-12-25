import { type Growth, type Organism, sprout } from './growth'
import type { Drawing } from '../runtime/types'
export const capacity = 100
export function available(parts: Growth[], gift = false) {
  return capacity - parts.reduce((n, p) => n + p.cost, 0) - (gift ? 12 : 0)
}
export function buildOrgan(parts: Growth[], kind: Organism, root: number, gift: boolean, draw?: Drawing) {
  const item = sprout(kind, root, draw)
  if (!item.cost || parts.length >= 8 || item.cost > available(parts, gift)) return false
  parts.push(item)
  return true
}
export function recycle(parts: Growth[]) {
  const item = [...parts].reverse().find((p) => p.rate >= 0)
  if (item) {
    item.age = Math.min(3.4, item.age)
    item.rate = -1
  }
  return !!item
}
