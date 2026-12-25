import type { MorphosisRuntime } from '../runtime/director'
import { parts, targets } from '../runtime/input'
import { available } from '../genesis/material'

// Push a snapshot when a control changes. The throttled meter never builds
// this model, or any copies of the runtime's joint arrays or motion history.
export function publishControls(runtime: MorphosisRuntime) {
  if (!runtime.ui.open) return
  const h = runtime.history
  runtime.ui.render({
    profile: runtime.profile,
    tool: runtime.tool,
    pins: runtime.rig.constrained.size,
    form: runtime.rig.form,
    variant: runtime.profile.variant,
    organ: targets[parts.indexOf(runtime.organ)],
    frozen: h.frozen,
    ghosts: h.ghosts,
    limit: Math.max(0, h.frames.length - 1),
    pos: h.position,
    peer: runtime.peer?.mode,
    gift: runtime.gift?.code,
    recording: runtime.composer.recording,
    hold: runtime.hold,
    linked: runtime.bridge.linked,
    shadow: runtime.projection.active,
    door: runtime.story.opened,
    words: runtime.bond.data.words.map((w) => w.id),
    other: runtime.bridge.other,
  })
}

export function publishMeter(runtime: MorphosisRuntime, zoom: number) {
  if (!runtime.ui.open) return
  const h = runtime.history,
    r = runtime.rig,
    m = runtime.planner.task
  let msg = `${runtime.profile.growth.length} 个附肢　 /　材料 ${available(runtime.profile.growth, !!runtime.gift)}%`
  if (runtime.lastJoint)
    msg =
      `J${String(runtime.lastJoint).padStart(3, '0')}　${((r.angles[runtime.lastJoint] * 180) / Math.PI).toFixed(1)}°　 /　` +
      msg
  if (m)
    msg =
      m.kind +
      ' · ' +
      m.status +
      (m.limb
        ? '　/　' + m.limb + ' ' + (m.id || '')
        : m.kind === '穿环' && m.status === '重试'
          ? '　请先画一个宽环'
          : '')
  if (runtime.peer?.mode === '传递')
    msg = '交接　 /　' + (runtime.peer.transfers ?? 0) + ' 次 · 抓住水银可以打断'
  if (runtime.composer.recording) msg = '●　正在录制身体动作'
  if (runtime.projection.active && runtime.world.state.shadowGoal.length)
    msg = '影子偏差　 /　' + runtime.projection.error.toFixed(3)
  if (runtime.events.name) msg = runtime.events.name + '　 /　' + runtime.events.elapsed.toFixed(1) + ' s'
  if (h.frozen) msg = '冻结　 /　−' + ((h.frames.at(-1)?.t ?? 0) - (h.current?.t ?? 0)).toFixed(2) + ' s'
  if (runtime.bridge.other) msg = '观察窗　 /　' + runtime.bridge.mode
  runtime.ui.meter(msg, runtime.observation.zoom > 1.12 || Math.abs(runtime.rig.pan) > 0.7 || zoom > 1.1)
  if (runtime.ui.store.getState().section === 1 && runtime.ui.store.getState().page === 3)
    runtime.ui.timeline({ limit: Math.max(0, h.frames.length - 1), pos: h.position, frozen: h.frozen })
}
