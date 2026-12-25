import { zero, type XY } from './types'
import type { MorphosisRuntime } from './director'
import { freshFields } from '../adaptation/fields'
export const operations = [
  'ball',
  'demo',
  'clearWorld',
  'deleteObject',
  'zeroG',
  'flipG',
  'normalG',
  'strongG',
  'clearField',
] as const
export type Operation = (typeof operations)[number]
export const gravityText = ({ x, y }: XY) => {
  const g = Math.hypot(x, y)
  if (g < 0.001) return '失重'
  return (
    '重力 ' +
    (Math.abs(x) > Math.abs(y) ? (x > 0 ? '→' : '←') : y > 0 ? '↑' : '↓') +
    ' ' +
    +(g / 3).toFixed(1) +
    ' g'
  )
}
export function operate(r: MorphosisRuntime, op: Operation) {
  if (r.history.frozen || r.bridge.other) return r.note('请在主窗口恢复时间后编辑')
  r.release()
  const w = r.world,
    s = w.state,
    fields = s.fields,
    edits = r.edits
  if (op === 'ball' || op === 'demo') {
    if (s.drops.length >= 12 || (op === 'demo' && s.curves.length >= 10))
      return r.note('空间已满，请先选中并删除物体')
    if (r.blocksInput) return r.note('请先恢复活动')
    const start = s.counter
    if (op === 'demo')
      w.solid(
        Array.from({ length: 58 }, (_, j) => ({ x: j / 13 - 2.2, y: ((j - 28) / 26) ** 2 - 0.98 })),
        'rail',
      )
    const b =
      op === 'ball'
        ? w.drop({ x: -0.53, y: 1.94 }, { x: 0.62, y: 0.2 })
        : w.drop({ x: -1.5, y: 0.78 }, { x: 0.27, y: 0 })
    if (b) {
      edits.remember('创建', () => {
        for (let id = start + 1; id <= b.id; id++) w.clearObjects(id)
      })
      r.select(b.id)
      r.offer(b.id)
      r.note(op === 'ball' ? '已凝聚液滴 · 拖动后松开投掷' : '已放入轨道与液滴')
    }
  } else if (op === 'clearWorld' || op === 'deleteObject') {
    const single = op === 'deleteObject',
      id = r.objectId
    if (single && (!id || ![...s.curves, ...s.drops].some((b) => b.id === id)))
      return r.note('请先点选要删除的物体')
    if (!s.curves.length && !s.drops.length) return r.note('空间中没有可清除的物体')
    edits.objects(w, single ? '删除' : '清空', single ? [id] : undefined)
    r.cancelGoal()
    w.clearObjects(single ? id : undefined)
    r.lastResult = ''
    r.select(0)
    if (r.peer && ['传递', '共筑'].includes(r.peer.mode)) r.peer.mode = '试探'
    r.note(single ? '物体已删除 · Ctrl + Z 撤销' : '已清空物体 · 重力与磁极已保留')
  } else {
    edits.fields(w, op === 'clearField' ? r.projection : undefined)
    const g = fields.gravity
    if (Math.hypot(g.x, g.y) > 0.001) fields.previous = { ...g }
    if (op === 'clearField') {
      s.fields = freshFields()
      s.shadowGoal = []
      r.projection.active = false
    } else if (op === 'zeroG') fields.gravity = zero()
    else if (op === 'flipG') {
      const q = fields.previous ?? { x: 0, y: -3 }
      fields.gravity = { x: -q.x, y: -q.y }
    } else fields.gravity = { x: 0, y: op === 'strongG' ? -6 : -3 }
    r.gravityChanged()
    r.note((op === 'clearField' ? '力场已重置 · ' : '') + gravityText(s.fields.gravity))
  }
  r.render()
}
