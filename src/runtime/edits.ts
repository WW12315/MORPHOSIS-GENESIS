import type { Rig } from '../embodiment/rig'
import type { World, WorldState } from '../adaptation/world'

// User edits are inverse operations. A gravity edit must not rewind moving particles,
// and restoring an object must not take the clock, relationship or archive with it.
export class Edits {
  private stack: { label: string; revert: () => void }[] = []
  remember(label: string, revert: () => void) {
    this.stack.push({ label, revert })
    if (this.stack.length > 48) this.stack.shift()
  }
  objectsBeforeCreation(w: World, id: number) {
    this.remember('创建', () => w.clearObjects(id))
  }
  pose(rig: Rig) {
    const p = rig.snapshot(),
      pins = new Map(rig.constrained)
    this.remember('姿态', () => {
      rig.restore(p, true)
      rig.constrained.clear()
      pins.forEach((v, k) => rig.constrained.set(k, v))
    })
  }
  fields(w: World, projection?: { active: boolean; fixed: boolean }) {
    const old = structuredClone(w.state.fields)
    const shadow = projection && {
      goal: structuredClone(w.state.shadowGoal),
      active: projection.active,
      fixed: projection.fixed,
    }
    this.remember('力场', () => {
      w.state.fields = old
      if (projection && shadow) {
        w.state.shadowGoal = shadow.goal
        projection.active = shadow.active
        projection.fixed = shadow.fixed
      }
    })
  }
  objects(w: World, label: string, ids?: number[]) {
    const keep = (x: { id: number }) => !ids || ids.includes(x.id)
    const drops = structuredClone(w.state.drops.filter(keep)),
      curves = structuredClone(w.state.curves.filter(keep))
    const restore = <T extends { id: number }>(now: T[], prev: T[], capacity: number) => {
      const keys = new Set(prev.map((x) => x.id))
      const extra = now.filter((x) => !keys.has(x.id))
      return [...prev, ...extra.slice(0, capacity - prev.length)].sort((a, b) => a.id - b.id)
    }
    this.remember(label, () => {
      const s: WorldState = w.state
      s.drops = restore(s.drops, drops, 12)
      s.curves = restore(s.curves, curves, 10)
    })
  }
  undo() {
    const edit = this.stack.pop()
    edit?.revert()
    return edit?.label
  }
  clear() {
    this.stack.length = 0
  }
}
