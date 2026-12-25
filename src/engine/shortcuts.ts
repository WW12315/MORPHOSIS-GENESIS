import type { ExperienceBridge } from '../bridge/experience'
import type { MorphosisRuntime } from '../runtime/director'
import type { Symbiosis } from '../symbiosis/session'

export function bindShortcuts(
  bridge: ExperienceBridge,
  runtime: MorphosisRuntime,
  bond: Symbiosis,
  zoom: (delta: number) => void,
  center: () => void,
  signal: AbortSignal,
) {
  window.addEventListener(
    'keydown',
    (e) => {
      const { ready, dialog, clean, disassembled } = bridge.stage.getState()
      const actions = bridge.commands
      if (!actions || !ready || dialog || e.isComposing) return
      if (labShortcut(e, runtime, bridge)) {
        e.preventDefault()
        return
      }
      if (
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return
      if (e.target instanceof HTMLInputElement) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (!runtime.blocksInput && bond.key(e)) {
        e.preventDefault()
        return
      }
      const active = document.activeElement
      if (
        (e.key === ' ' || e.key === 'Enter') &&
        active instanceof HTMLButtonElement &&
        active.matches(':focus-visible')
      )
        return
      if (e.repeat && !['ArrowUp', 'ArrowDown'].includes(e.key)) return
      switch (e.key.toLowerCase()) {
        case 'escape':
          runtime.observation.reset()
          if (clean) actions.clean(false)
          else if (disassembled) actions.inspect(false)
          else {
            center()
            actions.rotate(false)
          }
          break
        case 'arrowup':
          zoom(0.105)
          break
        case 'arrowdown':
          zoom(-0.105)
          break
        case 'f':
          actions.fullscreen()
          break
        case 'm':
          actions.sound()
          break
        case 'h':
          actions.clean(!clean)
          break
        case 'r':
          actions.reset()
          break
        default:
          return
      }
      e.preventDefault()
    },
    { signal },
  )
}

function labShortcut(e: KeyboardEvent, runtime: MorphosisRuntime, bridge: ExperienceBridge) {
  if (!runtime.ui.store.getState().available || e.isComposing) return false
  if (
    (e.target instanceof HTMLInputElement && e.target.type === 'text') ||
    e.target instanceof HTMLTextAreaElement
  ) {
    if (e.key === 'Escape') {
      e.target.blur()
      return true
    }
    return false
  }
  if (
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable || e.target.closest('select,input,textarea'))
  )
    return false
  if (runtime.bond.panel.open || e.altKey || e.repeat) return false
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() !== 'z' || e.shiftKey) return false
    runtime.guide.action('undo')
    return true
  }
  if (e.key === 'Escape' && runtime.ui.store.getState().dock) {
    runtime.ui.store.setState({ dock: false })
    return true
  }
  if (runtime.bridge.other && ['t', 'Backspace'].includes(e.key)) {
    if (e.key === 'Backspace') runtime.bridge.relay('撤销')
    return true
  }
  if (e.key === '/' || (e.key === 'Enter' && e.target === document.body)) {
    if (runtime.hooks.clean()) return false
    if (bridge.stage.getState().disassembled) bridge.commands?.inspect(false)
    if (runtime.ui.open || runtime.ui.store.getState().quick) runtime.ui.focus()
    else runtime.ui.store.setState({ quick: true, dock: false })
    return true
  }
  if (e.key === 'Escape') {
    if (runtime.ui.store.getState().quick) {
      if (!runtime.blocksInput && runtime.bond.key(e)) return true
      runtime.ui.store.setState({ quick: false })
      return true
    }
    if (runtime.observation.focus) {
      runtime.observation.reset()
      return true
    }
    if (runtime.history.frozen) {
      runtime.resume()
      return true
    }
    if (runtime.ui.open) {
      runtime.show(false)
      return true
    }
    if (runtime.speech.active) {
      runtime.speech.stop()
      return true
    }
  }
  if (e.key.toLowerCase() === 't') {
    runtime.guide.action('freeze')
    return true
  }
  if (e.key === 'Backspace') {
    runtime.undo()
    return true
  }
  return false
}
