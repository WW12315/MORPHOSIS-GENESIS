import gsap from 'gsap'
import { MorphosisRuntime } from '../runtime/director'
import { Studio } from '../scene/studio'
import { BehaviorController, Memory, Spring, initialFrame, clamp, attenuate } from '../state'
import { Voice } from '../audio'
import { Symbiosis } from '../symbiosis/session'
import { PhotoStudy } from '../study'

import { createDisplay, createStill, FrameBudget, type Mount } from './display'
import { bindShortcuts } from './shortcuts'
import { mainAngles, notes } from './chapters'
import type { StageEffects } from '../bridge/experience'

export function mountEngine(host: Mount, effects: StageEffects) {
  const { bridge, signal: lifetime } = host
  const { stage } = bridge
  let canvas = host.canvas
  let studio!: Studio | PhotoStudy
  const budget = new FrameBudget()
  const boot = { pulse: 0 }
  let raf = 0
  let runtime: MorphosisRuntime
  const f = initialFrame(),
    audio = new Voice(),
    memory = new Memory(),
    behavior = new BehaviorController()
  const pitch = new Spring(),
    yaw = new Spring(),
    zoom = new Spring(1),
    panX = new Spring(),
    panY = new Spring()
  const fingers = new Spring(),
    side = new Spring()
  f.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  stage.setState({ reduced: f.reduced, boot: '正在建立感知系统' })
  const phase = 0
  let clean = false, auto = false, fallback = false, inside = false
  let time = 0,
    lastTouch = -80,
    lastHover = -10,
    aimX = -1000,
    aimY = -1000,
    hoverYaw = 0,
    hoverPitch = 0,
    contactX = 0,
    contactY = 0,
    lastTime = performance.now(),
    speed = 0,
    stillSince = 0,
    delay = 0
  const drag = {
    id: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    mode: '',
    didMove: false,
    lastTime: 0,
    vx: 0,
    vy: 0,
  }

  const playing = () => !stage.getState().dialog
  function tip(message: string) {
    if (lifetime.aborted) return
    stage.setState({ message })
    clearTimeout(delay)
    delay = window.setTimeout(() => stage.setState({ message: '' }), 2200)
  }
  function stageLabel() {
    stage.setState({ phase, note: fallback ? '' : notes[phase] })
  }
  // Hand the current viewing angle to manual orbit.
  function takeView() {
    const p = behavior.pose
    yaw.x += p.yaw
    yaw.goal += p.yaw
    pitch.x += p.pitch
    pitch.goal = clamp(pitch.goal + p.pitch, -1.53, 1.53)
    p.yaw = p.pitch = 0
  }
  function interrupt(instant = false) {
    stillSince = time
    behavior.reset(instant)
  }
  function center() {
    interrupt()
    yaw.goal = mainAngles[phase][0]
    pitch.goal = mainAngles[phase][1]
    zoom.goal = 1
    panX.goal = panY.goal = 0
  }
  function rotate(active: boolean) {
    if (active) bond.interrupt()
    if (active && !auto) takeView()
    if (auto !== active) interrupt()
    auto = active
    stage.setState({ auto })
  }
  function toggleClean(on: boolean) {
    if (on) {
      runtime.ui.store.setState({ quick: false, dock: false })
      if (runtime.ui.open) runtime.show(false)
      bond.interrupt()
    }
    clean = on
    stage.setState({ clean })
    if (on) {
      runtime.observation.reset()
      setInspect()
      rotate(false)
      center()
    }
  }
  // Keep the bridge contract for older panels; this continuous skin has no parts to split.
  function setInspect() { stage.setState({ disassembled: false, part: -1 }) }
  function cancelEcho() {
    stage.setState({ echo: false })
    effects.resetEye()
  }
  function change(index: number) {
    if (index === 0) center()
  }
  function forward() { center() }
  function backward() { center() }
  function hit(x: number, y: number, save = true, sensed = false) {
    lastTouch = time
    contactX = x
    contactY = y
    if (save) {
      memory.touch(x / innerWidth, y / innerHeight, time)
      if (!sensed && !fallback && runtime.learning) bond.contact(false)
    }
    audio.strike((x / innerWidth) * 2 - 1)
  }
  let mouse: { x: number; y: number; buttons: number } | undefined
  let nextCursorCheck = 0
  function updateCursor(now: number) {
    if (!mouse) return
    let cursor = 'default'
    if (drag.id >= 0 || runtime.touch.id >= 0) {
      cursor = 'grabbing'
    } else if (!mouse.buttons && studio instanceof Studio && !canvas.classList.contains('teaching')) {
      // A stationary pointer can still enter or leave the moving silhouette.
      if (now < nextCursorCheck) return
      nextCursorCheck = now + 100
      if (studio.pickPart(mouse.x, mouse.y)) cursor = 'grab'
    }
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor
  }

  let pointerScope: AbortController | undefined
  lifetime.addEventListener('abort', () => pointerScope?.abort(), { once: true })
  function wirePointer() {
    pointerScope?.abort()
    pointerScope = new AbortController()
    const {signal: pointerSignal} = pointerScope
    const target = canvas
    function listen<K extends keyof HTMLElementEventMap>(
      type: K,
      fn: (event: HTMLElementEventMap[K]) => void,
      options: AddEventListenerOptions = {},
    ) {
      target.addEventListener(type, fn, { ...options, signal: pointerSignal })
    }
    // Track before drawing or view controls consume the event, without changing the gaze target.
    const trackCursor = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mouse = { x: e.clientX, y: e.clientY, buttons: e.buttons }
      nextCursorCheck = 0
    }
    const clearCursor = () => {
      mouse = undefined
      target.style.removeProperty('cursor')
    }
    for (const type of ['pointerenter', 'pointermove', 'pointerdown', 'pointerup'] as const)
      listen(type, trackCursor)
    listen('pointerleave', clearCursor)
    listen('pointercancel', clearCursor)
    window.addEventListener('blur', clearCursor, { signal: pointerSignal })
    pointerSignal.addEventListener('abort', clearCursor, { once: true })

    listen('contextmenu', (e) => e.preventDefault())
    listen('pointerdown', (e) => {
      if (drag.id !== -1 || e.button > 2 || !playing()) return
      if (bond.pointer(e, canvas) || runtime.pointer(e, canvas)) return
      stillSince = time
      inside = true
      aimX = e.clientX
      aimY = e.clientY
      const mode = fallback || e.button === 1 ? 'pan' : 'orbit'
      Object.assign(drag, {
        id: e.pointerId,
        mode,
        startX: aimX,
        startY: aimY,
        lastX: aimX,
        lastY: aimY,
        didMove: false,
        lastTime: time,
        vx: 0,
        vy: 0,
      })
      canvas.setPointerCapture(e.pointerId)
      takeView()
      rotate(false)
      fingers.goal = e.button === 0 ? 1 : 0
    })
    listen('pointermove', (e) => {
      if (!playing() || bond.pointer(e, canvas) || runtime.pointer(e, canvas)) return
      const x = e.clientX,
        y = e.clientY,
        // A new stroke starts now, not at the beginning of the preceding rest.
        dt = clamp(time - lastHover, 0.008, 0.05)
      const dist = Math.hypot(x - aimX, y - aimY)
      speed = inside ? clamp(dist / (dt * 1100), 0, 2) : 0
      inside = true
      aimX = x
      aimY = y
      lastHover = time
      if (dist > 1.1) stillSince = time
      memory.move(x, y, speed, time)
      if (drag.id !== e.pointerId) return
      const dx = x - drag.lastX,
        dy = y - drag.lastY
      drag.lastX = x
      drag.lastY = y
      if (!drag.didMove && Math.hypot(x - drag.startX, y - drag.startY) > 4) {
        drag.didMove = true
        interrupt()
      }
      if (drag.mode === 'orbit') {
        const amount = 5.24 / innerHeight
        yaw.goal += dx * amount
        pitch.goal = clamp(pitch.goal + dy * amount, -1.53, 1.53)
        const dt = Math.max(0.008, time - drag.lastTime)
        drag.vx = clamp((dx * amount) / dt, -5, 5)
        drag.vy = clamp((dy * amount) / dt, -4, 4)
        drag.lastTime = time
      } else if (drag.mode === 'pan') {
        panX.goal = clamp(panX.goal + dx, -innerWidth * 0.39, innerWidth * 0.23)
        panY.goal = clamp(panY.goal + dy, -innerHeight * 0.42, innerHeight * 0.42)
      }
    })
    listen('pointerup', (e) => {
      if (bond.pointer(e, canvas) || runtime.pointer(e, canvas) || e.pointerId !== drag.id) return
      if (drag.didMove && drag.mode === 'orbit' && time - drag.lastTime < 0.09 && !f.reduced) {
        yaw.goal += drag.vx * 0.085
        pitch.goal = clamp(pitch.goal + drag.vy * 0.068, -1.53, 1.53)
      }
      cancelDrag()
    })
    listen('pointerleave', () => {
      if (drag.id === -1) {
        runtime.leave()
        inside = false
        stillSince = time
      }
    })
    const lost = (e: PointerEvent) => {
      if (!bond.pointer(e, canvas) && !runtime.pointer(e, canvas)) cancelDrag()
    }
    listen('pointercancel', lost)
    listen('lostpointercapture', lost)
    listen('dblclick', (e) => {
      if (bond.busy || e.shiftKey) return
      if (runtime.double(e)) return
      center()
      rotate(false)
    })
    listen(
      'wheel',
      (e) => {
        if (!playing() || e.ctrlKey) return
        e.preventDefault()
        takeView()
        interrupt()
        zoom.goal = clamp(zoom.goal * Math.exp(-0.0011 * clamp(e.deltaY, -360, 360)), 0.52, 2.36)
      },
      { passive: false },
    )
  }
  function near(x: number, y: number) {
    return Math.hypot(x - studio.cx, y - studio.cy) < 2.66 * studio.zoom * studio.factor
  }
  function cancelDrag() {
    if (drag.id >= 0) stillSince = time
    if (drag.id >= 0 && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    drag.id = -1
    drag.mode = ''
    fingers.goal = 0
  }
  function reset() {
    runtime?.ui.store.setState({ quick: false, dock: false })
    runtime?.clearConversation()
    runtime?.suspend()
    runtime?.resetView()
    hoverYaw = hoverPitch = 0
    if (runtime?.ui.open) runtime.show(false)
    bond.interrupt()
    cancelEcho()
    cancelDrag()
    rotate(false)
    setInspect()
    toggleClean(false)
    effects.resetLogo()
    for (const s of [pitch, yaw, panX, panY, side, fingers]) s.set(0)
    zoom.set(1)
    interrupt(true)
    memory.tension = 0
    memory.gestures.length = 0
    memory.trust = 0
    memory.firstContact = false
    lastTouch = -100
    inside = false
    Object.assign(f, initialFrame(), { reduced: stage.getState().reduced })
    f.time = 0
    stageLabel()
    audio.shift(0)
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toggleClean(!clean)
      tip('当前窗口不支持全屏，已切换观景模式')
    }
  }
  async function toggleSound() {
    try {
      const on = await audio.toggle()
      stage.setState({ sound: on })
    } catch {
      tip('当前环境无法启用音频')
    }
  }
  function capture() {
    runtime.suspend()
    bond.interrupt()
    try {
      studio.draw({ ...f, dt: 0 })
      const url = canvas.toDataURL('image/png')
      if (url.length < 40) throw Error('Empty frame')
      stage.setState({ image: url, dialog: 'snapshot' })
      if (!f.reduced) effects.flash()
      audio.chime(3320, 230, 0.14, 0.17, 0, 0, true)
    } catch {
      tip('画面尚未就绪，请再试一次')
    }
  }
  function openMenu() {
    runtime.ui.store.setState({ quick: false })
    runtime.suspend()
    bond.interrupt()
    stage.setState({ dialog: 'settings' })
    cancelDrag()
  }

  function bind() {
    wirePointer()
    bridge.commands = {
      reset,
      forward,
      backward,
      change,
      fullscreen,
      capture,
      rotate,
      inspect: setInspect,
      sound: toggleSound,
      clean: toggleClean,
      menu: openMenu,
      pullMark(x, y) {
        hit(x, y, false)
        if (!fallback && !runtime.blocksInput) runtime.guide.say('展开')
      },
      closeDialog() {
        lastTime = performance.now()
        stage.setState({ dialog: undefined, image: undefined })
      },
      separate: setInspect,
      quality(resolution) {
        if (fallback) return
        stage.setState({ resolution })
        budget.select(resolution)
        studio.resize(resolution < 0 ? 1 : resolution)
      },
      reduce(reduced) {
        stage.setState({ reduced })
        f.reduced = reduced
        interrupt(reduced)
        if (reduced) {
          rotate(false)
        }
      },
    }
    bindShortcuts(
      bridge,
      runtime,
      bond,
      (delta) => {
        takeView()
        interrupt()
        zoom.goal = clamp(zoom.goal + delta, 0.52, 2.36)
      },
      center,
      lifetime,
    )
    const options = { signal: lifetime }
    document.addEventListener(
      'fullscreenchange',
      () => stage.setState({ fullscreen: !!document.fullscreenElement }),
      options,
    )
    window.addEventListener(
      'blur',
      () => {
        inside = false
        cancelDrag()
      },
      options,
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        void audio.pause(document.hidden).catch(() => {})
        lastTime = performance.now()
        cancelDrag()
        if (document.hidden) {
          runtime.suspend()
          bond.interrupt()
          gsap.globalTimeline.pause()
        } else gsap.globalTimeline.resume()
      },
      options,
    )
    window.addEventListener(
      'resize',
      () => {
        studio.resize()
      },
      options,
    )
  }
  function frame(dt: number) {
    f.display = phase
    time += dt
    f.dt = dt
    const calm = time - stillSince
    const viewHeld = drag.id >= 0 || runtime.touch.id >= 0
    const hovering = inside && !viewHeld && near(aimX, aimY)
    const available = !fallback && !f.reduced && !auto && drag.id < 0
    bond.update(
      runtime.blocksInput ? 0 : dt,
      f,
      available,
      phase,
      hovering,
      runtime.motive === '休憩' ? 'sleep' : runtime.motive === '探索' ? 'stretch' : 'observe',
    )
    const enabled = available && !bond.busy && !runtime.ownsBody
    const dx = inside ? clamp((aimX - studio.cx) / (2.5 * studio.factor), -1, 1) : 0
    const dy = inside ? clamp((aimY - studio.cy) / (2.5 * studio.factor), -1, 1) : 0
    // Leave the title and controls outside the proximity field.
    const inField =
      aimX > 0.35 * innerWidth &&
      aimX < 0.92 * innerWidth &&
      aimY > 0.1 * innerHeight &&
      aimY < 0.86 * innerHeight
    const pose = behavior.update(dt, {
      idleTime: calm,
      life: bond.life,
      remembered: bond.remembered,
      enabled: false, // Agency owns motive selection; the legacy controller only supplies resting posture.
      phase,
      memory,
      lookX: dx,
      lookY: dy,
      hasTarget: inside && (hovering || clean || inField),
    })
    if (stage.getState().behavior !== behavior.state) stage.setState({ behavior: behavior.state })
    f.driftWeight = f.reduced ? 0 : pose.driftWeight
    f.time += dt * f.driftWeight
    f.roll = pose.roll
    if (auto && !runtime.history.frozen) yaw.goal += 0.32 * dt
    if (inside && time - lastHover > 0.075) speed = attenuate(speed, 0, 14, dt)
    memory.settle(dt)
    f.speed = memory.tension
    const receptive = enabled
    const responseSpeed = f.speed > 0.5 ? 44 : 12
    f.reflex = receptive ? attenuate(f.reflex, hovering ? 1 - 1.8 * f.speed : 0, responseSpeed, dt) : 0
    f.sweep = receptive ? pose.sweep : -1
    f.trust = bond.life.trust
    const open = f.trust * 0.054 - f.speed * 0.079
    f.open = clamp(open + pose.open, 0, 1.05)
    f.split = 0
    f.pressure = fingers.update(dt, 18, 0.73)
    f.beat = Math.max(0, time - lastTouch)
    f.flare = f.beat < 1.8 ? Math.exp(-f.beat * 2.38) : 0
    f.contact = attenuate(f.contact, memory.firstContact ? 0.82 : 0, 3.4, dt)
    f.wake = attenuate(f.wake, (hovering ? 0.22 : 0) + f.pressure * 0.55, 7, dt)
    f.x = f.beat < 0.33 && drag.id < 0 ? contactX : inside ? aimX : -1400
    f.y = f.beat < 0.33 && drag.id < 0 ? contactY : inside ? aimY : -1400
    f.reach = 0
    const mx = hovering ? clamp((aimX - studio.cx) / innerWidth, -0.45, 0.45) : 0
    const my = hovering ? clamp((aimY - studio.cy) / innerHeight, -0.45, 0.45) : 0
    hoverYaw = f.reduced ? 0 : attenuate(hoverYaw, f.wake * mx * 0.525, 12, dt)
    hoverPitch = f.reduced ? 0 : attenuate(hoverPitch, f.wake * my * 0.58, 12, dt)
    f.yaw = yaw.update(dt, drag.id < 0 ? 8 : 21) + hoverYaw + pose.yaw
    f.pitch = pitch.update(dt, drag.id < 0 ? 8 : 21) + hoverPitch + pose.pitch
    f.zoom = zoom.update(dt, 14)
    side.goal = clean ? 1 : 0
    // Same center and scale for the real-time body, the still and all input coordinates.
    const portrait = innerWidth <= 860 && innerHeight >= 530 && innerWidth <= innerHeight
    const centered = side.update(dt, 7)
    f.panX = panX.update(dt) - (portrait ? 1 : centered) * innerWidth * .115
    f.panY = panY.update(dt)
    if (portrait) {
      f.zoom *= Math.min(innerWidth * .405, innerHeight * .255) / (innerWidth * .247)
      f.panY += innerHeight * (.065 - .04 * centered)
    } else if (!clean) {
      f.zoom *= 0.95
      f.panY += innerHeight * 0.023
    }
    bond.direct(f, studio, pose, available, calm)
    runtime.update(dt, f, phase, calm, available, viewHeld)
    if (boot.pulse && enabled && !f.reduced) {
      f.open += boot.pulse * 0.09
      f.flare = Math.max(f.flare, boot.pulse * 0.42)
    }
    if (audio.active) audio.update(inside ? speed : 0, (aimX / innerWidth) * 2 - 1, f.pressure)
  }

  function switchToStudy() {
    if (fallback || lifetime.aborted) return
    fallback = true
    cancelDrag()
    runtime?.disable()
    bond.interrupt()
    if (studio instanceof Studio) studio.dispose()
    studio = createStill(host, () => {
      if (!stage.getState().ready) bridge.fail('静帧加载失败，请重新唤醒。')
      else tip('此静帧未能加载，请重新加载页面。')
    })
    if (runtime) runtime.view = studio
    canvas = studio.canvas
    auto = false
    stageLabel()
    tip('3D 加速不可用，已切换到静帧浏览')
    if (runtime) wirePointer()
  }
  function run(now: number) {
    if (lifetime.aborted) return
    const elapsed = (now - lastTime) * 0.001
    if (!document.hidden && playing() && elapsed > (f.reduced && !auto && drag.id < 0 ? 0.032 : 0.002)) {
      lastTime = now
      if (!f.reduced && studio instanceof Studio) budget.sample(studio, elapsed)
      frame(clamp(elapsed, 0.001, 0.074))
      try {
        studio.draw(f)
      } catch (error) {
        if (fallback) throw error
        console.warn('3D unavailable:', error)
        switchToStudy()
      }
      updateCursor(now)
      if (!stage.getState().ready && (studio instanceof Studio || studio.hasFrame)) {
        stage.setState({ ready: true })
        if (!fallback && !f.reduced)
          gsap.to(boot, { pulse: 1, duration: 0.57, repeat: 1, yoyo: true, ease: 'sine.inOut' })
      }
    }
    raf = requestAnimationFrame(run)
  }
  const available = () => !fallback && playing() && !document.hidden
  function resetIdle() {
    stillSince = time
  }
  function prepareInteraction() {
    cancelDrag()
    cancelEcho()
    rotate(false)
    if (clean) toggleClean(false)
    interrupt()
  }

  const bond = new Symbiosis(
    memory,
    audio,
    tip,
    {
      available,
      resetIdle,
      perform: (motion, u, amount) => runtime.perform(motion, u, amount),
      stroke: (motion, raw) => runtime.stroke(motion, raw),
      track: (raw) => runtime.track(raw),
      acoustic: (level, pitch) => runtime?.acoustic(level, pitch),
      assigned: (id) => runtime.assigned(id),
      transcribing: () => !!runtime?.speech.active,
      setSpeech: (active) => {
        if (active) runtime.speech.start()
        else runtime.speech.stop()
      },
      blocked: () => runtime?.blocksInput ?? false,
      learning: () => runtime?.learning ?? false,
      signal: (cue) => runtime.dialogue.sound(cue, runtime),
      rate: () => runtime?.playbackRate ?? 1,
      extended: (value) => runtime.guide.lab.restoreArchive(value),
      unbind: (id) => runtime.forgetBindings(id),
      prepare() {
        runtime?.suspend()
        if (runtime?.ui.open) runtime.show(false)
        prepareInteraction()
      },
    },
    bridge.bond,
    lifetime,
  )

  lifetime.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf)
      clearTimeout(delay)
      cancelDrag()
      gsap.killTweensOf(boot)
      if (document.hidden) gsap.globalTimeline.resume()
      if (studio instanceof Studio) studio.dispose()
      void audio.context?.close().catch(() => {})
      bridge.commands = undefined
      if (import.meta.env.DEV) Reflect.deleteProperty(window, 'noaStudy')
    },
    { once: true },
  )
  const gl = createDisplay(host, f, switchToStudy)
  if (gl) {
    studio = gl
    stage.setState({ boot: '正在恢复本地记忆' })
  } else switchToStudy()
  runtime = new MorphosisRuntime(
    studio,
    bond,
    audio,
    {
      tip,
      available,
      resetIdle,
      clean: () => clean,
      camera: center,
      feedback: (x, y) => hit(x, y, true, true),
      stopOrbit: () => rotate(false),
      prepare: prepareInteraction,
    },
    bridge.lab,
    lifetime,
  )
  stage.setState({ witness: runtime.bridge.other })
  if (import.meta.env.DEV) {
    Object.defineProperty(window, 'noaStudy', {
      value: {
        runtime,
        get studio() {
          return studio
        },
        bond,
        f,
      },
      configurable: true,
    })
  }
  if (!runtime.bridge.other && !fallback) bond.restore()
  bind()
  stageLabel()
  lastTime = performance.now()
  raf = requestAnimationFrame(run)
}
