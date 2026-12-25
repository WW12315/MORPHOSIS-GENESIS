import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
// Mirror the two asset imports used by Vite, without constructing a browser or a renderer.
registerHooks({
  resolve(s, c, n) {
    return n(
      s.startsWith('.') && !/\.(?:ts|css|glsl\?raw)$/.test(s) && c.parentURL?.endsWith('.ts')
        ? s + '.ts'
        : s,
      c,
    )
  },
  load(url, c, n) {
    if (url.endsWith('.css') || url.endsWith('.glsl?raw'))
      return {
        format: 'module',
        source: 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8')),
        shortCircuit: true,
      }
    return n(url, c)
  },
})
const { blank, validateProfile, validateGift } = await import('../src/runtime/profile.ts')
const { Rig } = await import('../src/embodiment/rig.ts')
const { specimen } = await import('../src/scene/specimen.ts')
const { joints } = specimen(),
  n = joints.length
const { resample, recognize, teach } = await import('../src/symbiosis/learning.ts')
const { analyze, Phrase, Spectrum } = await import('../src/symbiosis/features.ts')
const draw = (m = 1) =>
  resample(
    Array.from({ length: 24 }, (_, i) => ({ x: i * 10, y: Math.sin(i * 0.36) * m * 82, t: i * 0.1 })),
  )
const stimulus = {
  time: 1,
  speed: 1,
  level: 0,
  pitch: 0,
  breeze: { x: 0, y: 0 },
  reduced: false,
  bias: 0,
  wear: [],
  locked: false,
}
const { Guide, readArchive } = await import('../src/embodiment/guide.ts')
const { Composer } = await import('../src/embodiment/composer.ts')
const { Speech } = await import('../src/embodiment/speech.ts')
const { emptyArchive } = await import('../src/symbiosis/memory.ts')
const { Timeline } = await import('../src/adaptation/history.ts')
const { Planner } = await import('../src/adaptation/goals.ts')
const { World } = await import('../src/adaptation/world.ts')
const { evaluateRules } = await import('../src/adaptation/rules.ts')
test('old archives remain loadable, extended round trips and invalid documents are rejected atomically', () => {
  const old = emptyArchive()
  old.relation.trust = 0.62
  const v = readArchive(old, n)
  assert.deepEqual(v.base, old)
  assert.equal(v.experience.wear.length, n + 1)
  v.experience.drawings.push(draw())
  const encoded = JSON.stringify(v)
  const loaded = readArchive(JSON.parse(encoded), n)
  assert.deepEqual(loaded, v)
  assert.throws(() => readArchive({ ...v, experience: { ...v.experience, wear: [] } }, n))
  assert.deepEqual(old, v.base)
})
function runtime() {
  const rig = new Rig(joints)
  const r = {
    rig,
    profile: blank(n),
    world: new World(),
    planner: new Planner(),
    projection: { active: false },
    composer: new Composer(),
    speed: 1,
    bridge: { relay: () => false },
    render() {},
    persist() {},
    notices: [],
    note(text) {
      this.notices.push(text)
    },
    wake(stopPlayback = true) {
      this.pause = false
      if (stopPlayback) this.composer.stop()
    },
    undo() {
      const p = this.composer.undo()
      if (p) rig.restore(p, true)
    },
    halt(hold = false) {
      this.pause = true
      if (!hold) this.guide.cancel()
    },
    resume() {
      this.pause = false
    },
    lastIds: [],
  }
  r.guide = new Guide(r)
  return r
}
test('command correction, opposite side, locking, stopping, resuming and undo control actual hinges', () => {
  const r = runtime(),
    b = r.rig,
    s = (t) => r.guide.say(t),
    run = (n) => {
      for (let i = 0; i < n; i++) b.advance(1 / 60, { ...stimulus, locked: !!r.pause })
    }
  s('展开左边的外骨骼')
  run(80)
  const left = r.lastIds
  assert.ok(left.every((i) => b.angles[i] > 0.95))
  s('不对，是另一边')
  run(90)
  assert.ok(left.every((i) => b.angles[i] < 0.07))
  assert.ok(r.lastIds.every((i) => b.angles[i] > 0.95))
  s('撤销')
  assert.equal(Math.max(...b.angles), 0)
  s('让左边鳃片摆动，不要动其他地方')
  r.guide.tick(1.5)
  assert.ok(b.only.size > 1)
  run(20)
  const a = b.snapshot()
  s('保持')
  run(40)
  assert.deepEqual(a, b.snapshot())
  s('继续')
  run(50)
  assert.notDeepEqual(a, b.snapshot())
  s('停止')
  assert.equal(r.pause, true)
})
test('a timed action restores its pre-action pose; rule teaching scales sound continuously', () => {
  const r = runtime()
  r.guide.say('打开左边三秒')
  assert.ok(Math.max(...r.rig.target) > 0.9)
  r.guide.tick(3.1)
  assert.equal(Math.max(...r.rig.target), 0)
  r.guide.say('声音越大转得越快')
  const v = evaluateRules(r.profile.rules, { level: 0.71 })[0]
  assert.equal(v.r.output, 'spin')
  assert.equal(v.value, 0.71)
})
test('historical motor samples resume the same motion trajectory, including velocity and held direction', () => {
  const t = new Timeline(),
    a = new Rig(joints),
    b = new Rig(joints)
  a.shape('共振')
  a.direction = -1
  a.spin = 1.33
  a.moving.add(3)
  for (let i = 0; i < 25; i++) a.advance(1 / 60, stimulus)
  t.record(0.12, () => ({ pose: a.snapshot(), controls: a.dynamics(), drive: a.drive }))
  const s = t.freeze()
  a.advance(0.05, stimulus)
  b.restore(s.pose, true)
  b.reanimate(s.controls)
  b.drive.set(s.drive)
  b.advance(0.05, stimulus)
  assert.deepEqual(a.snapshot(), b.snapshot())
  assert.deepEqual(a.velocities, b.velocities)
  assert.deepEqual(a.drive, b.drive)
})
test('worker spectrum matches a 2048-sample Blackman analyser including silence and decay', () => {
  const fft = new Spectrum()
  const buffer = new Float32Array(2048)
  assert.ok(fft.read(buffer).every((v) => v === -Infinity))
  // A single unit sample at the middle of the window has the same gain in every bin.
  buffer[1024] = 1
  const bins = fft.read(buffer)
  assert.ok(bins.every((v) => Math.abs(v - 20 * Math.log10(0.74 / 2048)) < 0.0001))
  const silence = new Float32Array(2048)
  assert.ok(fft.read(silence).every((v) => Math.abs(v - 20 * Math.log10((0.74 * 0.26) / 2048)) < 0.0001))
  const steady = new Float32Array(2048).fill(0.5)
  const spectrum = new Spectrum().read(steady)
  for (const [i, gain] of [0.42, 0.25, 0.04].entries())
    assert.ok(Math.abs(spectrum[i] - 20 * Math.log10(0.74 * gain * 0.5)) < 0.0001)
  assert.ok(spectrum[10] < -120)
  assert.equal(analyze(silence, new Spectrum().read(silence), 44100, 0).level, 0)
})
test('a delayed sample on a rising sound is not a second beat; a real break still is', () => {
  const phrase = (frames, hz = 320) => {
    const p = new Phrase()
    const feed = ([time, level]) =>
      p.sample({
        time,
        level,
        pitch: level ? hz : 0,
        bands: [0, 0, 0.9, 0.8, 0, 0, 0, 0],
      })
    for (const f of frames) feed(f)
    return feed([1.2, 0])
  }
  // Partial attack followed by a 230 ms gap in the browser's analyser polling.
  const delayed = phrase([
    [0, 0.08],
    [0.23, 0.325],
    [0.27, 0.32],
    [0.31, 0.325],
    [0.44, 0.29],
  ])
  const regular = phrase(
    Array.from({ length: 12 }, (_, i) => [i * 0.036, 0.32]),
    317,
  )
  const separated = phrase([
    [0, 0.29],
    [0.05, 0.29],
    [0.16, 0],
    [0.23, 0.32],
    [0.44, 0.29],
  ])
  const accented = phrase([
    [0, 0.29],
    [0.05, 0.29],
    [0.16, 0.05],
    [0.23, 0.32],
    [0.44, 0.29],
  ])
  assert.deepEqual(delayed.beats, [0])
  assert.deepEqual(separated.beats, [0, 0.23])
  assert.deepEqual(accented.beats, [0, 0.23])
  const data = emptyArchive()
  teach(data, delayed, { kind: 'turn' })
  const { base } = readArchive(JSON.parse(JSON.stringify(data)), n)
  assert.equal(recognize(regular, base.words).word.action.kind, 'turn')
  assert.equal(recognize(separated, base.words).word, null)
})
test('speech is opt-in; provisional results never fire, finals deduplicate, late callbacks are inert', () => {
  let recognizer
  const logs = [],
    cmd = []
  globalThis.window = { isSecureContext: true }
  globalThis.document = { hidden: false }
  const s = new Speech(
    (t) => cmd.push(t),
    (a, t) => logs.push([a, t]),
  )
  s.start()
  assert.equal(s.active, false)
  window.SpeechRecognition = class {
    start() {
      recognizer = this
    }
    abort() {
      this.cancelled = true
    }
  }
  s.start()
  assert.equal(s.active, true)
  const fire = (t, done) =>
    recognizer.onresult({ resultIndex: 0, results: [{ isFinal: done, 0: { transcript: t } }] })
  fire('合上', false)
  fire('展开', true)
  fire('展开', true)
  assert.deepEqual(cmd, ['展开'])
  s.stop()
  assert.ok(recognizer.cancelled)
  fire('迟到', true)
  assert.equal(cmd.length, 1)
  s.start()
  recognizer.onerror({ error: 'not-allowed' })
  assert.equal(s.active, false)
  assert.match(logs.at(-1)[1], /许可/)
  delete globalThis.window
  delete globalThis.document
})
function runMotor(r, frames = 120, fps = 60) {
  const dt = 1 / fps
  for (let i = 0; i < frames; i++) {
    if (!r.pause) r.guide.tick(dt)
    if (!r.pause) r.composer.apply(dt, r.rig, r.speed)
    r.rig.advance(dt, { ...stimulus, speed: r.speed, locked: !!r.pause })
  }
}
test('finite rotations reach the same visible relative angle at 30/60/120 Hz, without drift', () => {
  for (const fps of [30, 60, 120]) {
    const r = runtime()
    r.rig.roll = r.rig.rotate = 0.71
    r.guide.say('用三秒顺时针旋转180度')
    assert.match(r.notices.at(-1), /180°/)
    runMotor(r, fps, fps)
    assert.ok(r.rig.rotate < 0.71 && r.rig.rotate > 0.71 - Math.PI / 2)
    runMotor(r, fps * 2, fps)
    assert.ok(Math.abs(r.rig.rotate - (0.71 - Math.PI)) < 1e-7)
    assert.equal(r.rig.spin, 0)
    assert.equal(r.rig.spinRate, undefined)
    const end = r.rig.rotate
    runMotor(r, fps * 4, fps)
    assert.equal(r.rig.rotate, end)
    assert.match(r.notices.at(-1), /已完成.*180°/)
    r.guide.say('逆时针快速转两圈半')
    runMotor(r, fps * 9, fps)
    assert.ok(Math.abs(r.rig.rotate - end - Math.PI * 5) < 1e-7)
  }
})
test('pause, speed corrections and motor restore keep a pending rotation and its successor intact', () => {
  const r = runtime()
  r.guide.say('先顺时针旋转半圈再展开到七成')
  runMotor(r, 78)
  assert.equal(Math.max(...r.rig.target), 0)
  r.guide.say('暂停')
  const held = r.rig.rotate
  runMotor(r)
  assert.equal(r.rig.rotate, held)
  r.guide.say('继续')
  r.guide.say('再慢一点')
  const snapshot = structuredClone([r.rig.snapshot(), r.rig.dynamics(), r.guide.snapshot()])
  runMotor(r, 60)
  assert.equal(Math.max(...r.rig.target), 0)
  r.rig.restore(snapshot[0], true)
  r.rig.reanimate(snapshot[1])
  r.guide.restore(snapshot[2])
  runMotor(r, 240)
  assert.ok(Math.abs(r.rig.rotate + Math.PI) < 1e-7)
  assert.ok(Math.abs(Math.max(...r.rig.angles) - 1.04 * 0.7) < 0.001)
})
test('timed hinge travel, explicit delays and immediate interruption use different completion conditions', () => {
  const r = runtime()
  r.guide.say('先用两秒展开外骨骼再逆时针转90度')
  runMotor(r, 60)
  assert.ok(Math.abs(Math.max(...r.rig.angles) - 0.52) < 0.01)
  assert.equal(r.rig.spin, 0)
  runMotor(r, 180)
  assert.ok(Math.abs(r.rig.rotate - Math.PI / 2) < 1e-6)
  assert.ok(Math.max(...r.rig.angles) > 1)
  r.guide.say('转三圈，一秒后停下')
  runMotor(r, 65)
  assert.equal(r.pause, true)
  assert.ok(r.rig.rotate < Math.PI * 2)
})
function learnBloom(r) {
  const closed = r.rig.snapshot()
  const open = { ...closed, rotation: 0.37, core: 0.82, angles: closed.angles.map(() => 0.6) }
  r.profile.takes.push({ name: '开花', frames: [closed, open], period: 1 })
}
test('a learned take has its own speed, repeat count, direction and resumable playhead', () => {
  const r = runtime()
  learnBloom(r)
  r.guide.say('慢慢开花两次')
  runMotor(r, 60)
  assert.ok(Math.abs(r.rig.angles[1] - 0.6 * 0.43) < 1e-5)
  const playhead = r.composer.position()
  runMotor(r, 100)
  assert.equal(r.composer.playing, true)
  assert.ok(r.rig.angles[1] < 0.2)
  r.composer.seek(playhead, r.profile.takes)
  runMotor(r, 100)
  assert.ok(r.rig.angles[1] < 0.2)
  runMotor(r, 160)
  assert.equal(r.composer.playing, false)
  r.guide.say('倒放开花')
  runMotor(r, 65)
  assert.equal(r.rig.angles[1], 0)
  r.guide.say('重复三次')
  runMotor(r, 132)
  assert.equal(r.composer.playing, true)
  runMotor(r, 60)
  assert.equal(r.composer.playing, false)
})
test('parallel playback never resets body rotation, in either order or after its motor has finished', () => {
  for (const text of ['一边顺时针转90度一边慢慢开花', '慢慢开花，同时顺时针转90度']) {
    const r = runtime()
    learnBloom(r)
    r.guide.say(text)
    runMotor(r, 45)
    assert.ok(r.rig.rotate < 0 && r.rig.angles[1] > 0.1, text)
    runMotor(r, 110)
    assert.ok(Math.abs(r.rig.rotate + Math.PI / 2) < 1e-6, text)
    assert.ok(Math.abs(r.rig.angles[1] - 0.6) < 1e-6)
  }
})
test('a sequence waits for both motors; an obstructed joint cancels rather than skipping ahead', () => {
  for (const text of ['一边用两秒开花一边转45度，然后收起', '一边开花一边用两秒转45度，然后收起']) {
    const r = runtime()
    learnBloom(r)
    r.guide.say(text)
    runMotor(r, 90)
    assert.ok(r.guide.busy, text)
    assert.ok(Math.max(...r.rig.angles) > 0.4)
    runMotor(r, 110)
    assert.ok(!r.guide.busy && Math.max(...r.lastIds.map((i) => r.rig.angles[i])) < 0.01)
    assert.ok(Math.abs(r.rig.rotate - Math.PI / 4) < 1e-6)
  }
  const r = runtime()
  r.guide.say('先用一秒展开再旋转')
  r.rig.constrained.set(r.lastIds[0], 0)
  runMotor(r, 240)
  assert.equal(r.rig.spin, 0)
  assert.equal(r.guide.busy, false)
  assert.match(r.notices.at(-1), /约束/)
})
test('restoring a temporary shell pose neither cancels a parallel turn nor starts its successor early', () => {
  const r = runtime()
  r.guide.say('一边展开一秒一边用三秒顺时针转半圈，然后展开到七成')
  runMotor(r, 110)
  assert.ok(r.rig.turning)
  assert.equal(Math.max(...r.rig.target), 0)
  runMotor(r, 150)
  assert.ok(Math.abs(r.rig.rotate + Math.PI) < 1e-6)
  assert.ok(Math.abs(Math.max(...r.rig.angles) - 0.728) < 0.01)
})
test('partial closures, playback corrections and one-frame poses remain bounded', () => {
  const r = runtime()
  r.guide.say('展开再合上一半')
  runMotor(r, 180)
  assert.ok(Math.abs(Math.max(...r.rig.angles) - 0.52) < 0.01)
  r.rig.shape('原生')
  runMotor(r, 90)
  learnBloom(r)
  r.guide.say('开花')
  runMotor(r, 21)
  r.guide.say('快一点')
  assert.equal(r.speed, 1)
  assert.equal(r.composer.position().rate, 1.45)
  r.guide.say('反过来')
  runMotor(r, 20)
  assert.equal(r.composer.playing, false)
  assert.ok(Math.abs(r.rig.angles[1]) < 0.001)
  const frame = r.rig.snapshot()
  r.composer.play({ name: '姿态', frames: [frame], period: 0.1 }, { repeat: 10, reverse: true })
  assert.equal(r.composer.tick(1, () => frame, 1), frame)
  assert.equal(r.composer.playing, false)
})
test('continuous rotation and shell movement keep independent tempos in either order', () => {
  const reference = runtime()
  reference.guide.say('慢慢旋转')
  runMotor(reference)
  assert.ok(Math.abs(reference.rig.roll - 2 * 1.3 * 0.43) < 1e-6)
  for (const text of ['一边慢慢旋转，一边快速展开外骨骼', '快速展开，同时慢慢转']) {
    const r = runtime()
    r.guide.say(text)
    assert.equal(r.speed, 1.85)
    runMotor(r)
    assert.ok(Math.max(...r.rig.angles) > 0.98)
    assert.ok(Math.abs(r.rig.rotate - reference.rig.rotate) < 1e-6, text)
  }
  const r = runtime()
  r.guide.say('先展开再慢慢旋转')
  assert.equal(r.rig.spin, 0)
  runMotor(r, 90)
  assert.ok(Math.max(...r.rig.angles) > 0.98 && r.rig.rotate > 0)
})
test('explicit spin direction overrides reversal; follow-ups change the spin without speeding up the shell', () => {
  const r = runtime(),
    b = r.rig
  r.guide.say('快速展开')
  r.guide.say('顺时针慢慢转')
  runMotor(r, 60)
  assert.ok(b.rotate < 0)
  r.guide.say('再慢一点')
  assert.ok(b.spinRate < 0.43 && b.spinRate >= 0.28)
  assert.equal(r.speed, 1.85)
  const rate = b.spinRate
  r.guide.say('反过来')
  const before = b.roll
  runMotor(r, 60)
  assert.ok(b.roll > before)
  assert.equal(b.spinRate, rate)
  r.guide.say('逆时针慢慢旋转')
  const next = b.roll
  runMotor(r, 60)
  assert.ok(b.roll > next)
  r.guide.say('停止')
  const held = b.rotate
  runMotor(r, 20)
  assert.equal(b.rotate, held)
  r.guide.say('继续')
  runMotor(r, 30)
  assert.ok(b.rotate > held)
  const pose = b.snapshot(),
    controls = b.dynamics()
  b.shape('原生')
  assert.equal(b.spinRate, undefined)
  b.reanimate(controls)
  assert.equal(b.spinRate, 0.43)
  b.restore(pose, true)
  assert.equal(b.spinRate, undefined)
})
test('speed and direction corrections preserve a scheduled stop, even when requested separately', () => {
  for (const commands of [['慢慢转，三秒后停下'], ['慢慢转', '三秒后停下']]) {
    const r = runtime()
    commands.forEach((text) => r.guide.say(text))
    runMotor(r, 60)
    assert.ok(r.rig.rotate > 0)
    r.guide.say('再快一点')
    r.guide.say('反过来')
    runMotor(r, 115)
    assert.ok(!r.pause && r.rig.rotate < 0)
    runMotor(r, 10)
    assert.equal(r.pause, true)
    const held = r.rig.rotate
    runMotor(r, 60)
    assert.equal(r.rig.rotate, held)
  }
})
test('split final transcripts join only short modifiers; stop, expiry and restart clear the pending word', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let rec
  const r = runtime(),
    inputs = [],
    messages = []
  globalThis.window = {
    isSecureContext: true,
    setTimeout,
    SpeechRecognition: class {
      start() {
        rec = this
      }
      abort() {}
    },
  }
  globalThis.document = { hidden: false }
  const s = new Speech(
    (text) => {
      inputs.push(text)
      r.guide.say(text)
    },
    (_, text) => messages.push(text),
    () => r.guide.takeNames,
  )
  t.after(() => {
    s.stop()
    delete globalThis.window
    delete globalThis.document
  })
  function session() {
    s.start()
    const results = []
    return (transcript, isFinal = true, resultIndex = results.length) => {
      results[resultIndex] = { isFinal, 0: { transcript } }
      rec.onresult({ resultIndex, results })
    }
  }
  let send = session()
  send('慢慢旋转', false)
  assert.match(messages.at(-1), /识别中/)
  send('慢慢。', true, 0)
  assert.equal(inputs.length, 0)
  send('旋转')
  send('旋转', true, 1)
  assert.deepEqual(inputs, ['慢慢旋转'])
  runMotor(r, 60)
  assert.ok(Math.abs(r.rig.roll - 1.3 * 0.43) < 1e-6)
  send('缓缓')
  send('停下')
  assert.equal(inputs.at(-1), '停下')
  assert.equal(r.pause, true)
  send('别')
  send('慢慢')
  send('旋转')
  assert.equal(r.pause, true)
  send('慢慢旋转')
  assert.equal(r.pause, false)
  assert.equal(r.rig.spinRate, 0.43)
  send('快速')
  t.mock.timers.tick(2500)
  send('旋转')
  assert.equal(inputs.at(-1), '旋转')
  send('慢慢')
  s.stop()
  send = session()
  send('展开')
  assert.equal(inputs.at(-1), '展开')
  send('慢慢')
  send('记住这个动作')
  assert.equal(inputs.at(-1), '记住这个动作')
  send('顺时针')
  const old = rec
  old.onend()
  t.mock.timers.tick(400)
  assert.notEqual(rec, old)
  const finals = (...words) => ({
    resultIndex: 0,
    results: words.map((transcript) => ({ isFinal: true, 0: { transcript } })),
  })
  const count = inputs.length
  old.onresult(finals('停下'))
  old.onerror({ error: 'network' })
  assert.equal(inputs.length, count)
  assert.equal(s.active, true)
  rec.onresult(finals('慢慢', '转'))
  assert.equal(inputs.at(-1), '慢慢转')
  s.start()
  const batch = finals('别', '慢慢，旋转。', '顺时针', '慢慢', '转')
  rec.onresult(batch)
  rec.onresult(batch)
  assert.deepEqual(inputs.slice(count + 1), ['别慢慢，旋转。', '顺时针慢慢转'])
  assert.ok(r.rig.spin < 0 && r.rig.spinRate === 0.43)
  const before = r.rig.roll
  runMotor(r, 60)
  assert.ok(Math.abs(r.rig.roll - before + 1.3 * 0.43) < 1e-6)
  s.start()
  rec.onresult(finals('快速'))
  rec.onerror({ error: 'no-speech' })
  rec.onresult(finals('快速', '旋转'))
  assert.equal(inputs.at(-1), '旋转')
  learnBloom(r)
  s.start()
  rec.onresult(finals('不要', '开花两次', '慢慢', '开花两次'))
  assert.deepEqual(inputs.slice(-2), ['不要开花两次', '慢慢开花两次'])
  assert.equal(r.composer.position().rate, 0.43)
  rec.onerror({ error: 'network' })
  assert.match(messages.at(-1), /网络/)
  assert.equal(s.active, false)
})
test('simultaneous and delayed language actions share one timeline without losing negation', () => {
  const r = runtime()
  r.guide.say('一边展开左边的外骨骼，一边旋转，三秒后收回左边')
  assert.ok(r.rig.spin > 1)
  assert.ok(Math.max(...r.rig.target) > 0.95)
  r.guide.tick(2.8)
  assert.ok(Math.max(...r.rig.target) > 0.95)
  r.guide.tick(0.3)
  assert.equal(Math.max(...r.rig.target), 0)
  const cmds = r.guide.language.parse('打开外骨骼。然后不要收回。')
  assert.deepEqual(
    cmds.map((x) => x.verb),
    ['open'],
  )
  assert.equal(r.guide.language.parse('把这个凝结成作品')[0].verb, 'make')
})
