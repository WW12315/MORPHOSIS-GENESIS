import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
// Mirror the two asset imports used by Vite, without constructing a browser or a renderer.
registerHooks({
  resolve(s, c, n) {
    return n(
      s.startsWith('.') && !/\.(?:ts|css|glsl\?raw)$/.test(s) && c.parentURL?.endsWith('.ts') ? s + '.ts' : s,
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
const { origin, experience, validateMind } = await import('../src/runtime/archive.ts')
const { Agency, compose } = await import('../src/runtime/agency.ts')
const { Life } = await import('../src/symbiosis/life.ts')
const { emptyArchive } = await import('../src/symbiosis/memory.ts')
const { Dialogue, cueKey, associate } = await import('../src/symbiosis/dialogue.ts')
const { Imprint, samplePath } = await import('../src/genesis/imprint.ts')
const { Morphology, foundation } = await import('../src/genesis/morphology.ts')
const { World } = await import('../src/adaptation/world.ts')
const { Planner } = await import('../src/adaptation/goals.ts')
const { attract } = await import('../src/adaptation/fields.ts')
const { Episode } = await import('../src/runtime/episode.ts')
const { Edits } = await import('../src/runtime/edits.ts')
const { operate } = await import('../src/runtime/operations.ts')
const { blank } = await import('../src/runtime/profile.ts')
const { readArchive } = await import('../src/runtime/labActions.ts')
const { centerline, rail, restAt } = await import('../src/embodiment/bodyPlan.ts')
const { specimen } = await import('../src/scene/specimen.ts')
const { Kinetics } = await import('../src/scene/kinetics.ts')
const { Rig } = await import('../src/embodiment/rig.ts')
const { MorphosisRuntime } = await import('../src/runtime/director.ts')
const path = Array.from({ length: 33 }, (_, i) => ({ x: i / 16, y: 0.67 * Math.sin(i / 6) }))
const zero = { x: 0, y: 0 }
function env() {
  return {
    life: new Life(emptyArchive().relation),
    mind: origin(),
    drops: [],
    cursor: zero,
    present: false,
    novelty: 0,
    wind: 0,
    available: true,
    reduced: false,
    canCreate: true,
    social: false,
  }
}
function sim(mind) {
  const a = new Agency(),
    s = {
      ...env(),
      mind,
      present: true,
      cursor: { x: 1.8, y: 0.2 },
      seedPath: { x: 1.3, y: -0.8 },
      social: true,
    },
    seq = []
  for (let i = 0; i < 12000; i++) {
    s.wind = i % 610 < 39 ? 2.2 : 0
    s.life.update(0.05, a.intent?.goal === '休憩' ? 'sleep' : 'observe', true, 0, 0)
    const q = a.tick(0.05, s)
    if (q && seq.at(-1)?.id !== q.id) seq.push({ id: q.id, goal: q.goal, skills: q.skills })
  }
  return seq
}
test('600 simulated seconds: seeded decisions are reproducible, experience changes choices', () => {
  const a = origin(),
    b = origin()
  for (let i = 0; i < 100; i++) {
    experience(a, 'imitation', 1)
    experience(b, 'imitation', 0)
  }
  const first = sim(structuredClone(a))
  assert.deepEqual(first, sim(a))
  assert.notDeepEqual(first, sim(b))
  assert(new Set(first.map((t) => t.goal)).size >= 4)
  assert(first.length > 35 && first.length < 130)
})
test('an explicit target wins, pauses without ageing, recomposes and is suppressed on cancellation', () => {
  const a = new Agency(),
    s = env(),
    w = new World()
  w.drop(zero)
  w.drop(zero)
  s.drops = w.state.drops
  a.offer(1)
  const q = a.tick(0.05, s)
  assert.equal(q.target, 1)
  assert.equal(q.goal, '承接')
  assert(q.skills.includes('支撑'))
  s.available = false
  assert.equal(a.tick(3, s), undefined)
  assert.equal(q.age, 0)
  assert.equal(q.state, '暂停')
  s.available = true
  s.wind = 2
  s.rail = { x: 1, y: 1 }
  const z = a.tick(0.2, s)
  assert.equal(z.id, q.id)
  assert(z.skills.includes('借力'))
  assert(z.attempts >= 2)
  a.cancel(2)
  for (let i = 0; i < 500; i++) assert(!a.tick(0.1, s)?.target)
  a.offer(2)
  assert.equal(a.tick(0.05, s).target, 2)
})
test('skill channels are selected from sensation, not just a goal label', () => {
  const s = env(),
    i = { goal: '探索', destination: { x: 1.5, y: 1 } }
  assert(compose(i, s).includes('靠近'))
  s.life.fear = 1
  assert(compose(i, s).includes('避让'))
  assert(compose(i, s).includes('折叠'))
})
test('trace requires evidence, predicts the suffix, loses confidence on a conflicting turn and ages out', () => {
  const f = new Imprint(),
    traces = []
  assert.equal(samplePath([zero, zero]).length, 0)
  for (let n = 0; n < 2; n++) {
    f.predict(path.slice(0, 17), traces, 1200, true)
    assert(!f.frame.prediction.length)
    f.learn(path, traces, n + 1000)
  }
  const key = traces[0].id
  f.predict(path.slice(0, 17), traces, 1600, true)
  assert(f.frame.prediction.length > 8)
  assert(f.frame.attention.x > 1.9)
  const prev = traces[0].confidence
  f.learn(
    path.map((p, i) => (i < 17 ? p : { x: 1 - (i - 16) / 9, y: p.y + 1.6 })),
    traces,
    2200,
  )
  assert(traces[0].confidence < prev)
  assert(!f.frame.attention)
  f.learn(path, traces, 3100)
  assert.equal(traces[0].id, key)
  f.predict(path.slice(0, 17), traces, 1e12, true)
  assert.equal(f.frame.prediction.length, 0)
  for (let i = 0; i < 330; i++) f.pulse(zero, 1)
  assert.equal(f.frame.ripples.length, 24)
  f.tick(2.2)
  assert.equal(f.frame.ripples.length, 0)
})
test('the trace cap never evicts a named demonstration', () => {
  const f = new Imprint(),
    a = []
  f.learn(path, a, 1)
  const ref = a[0]
  for (let i = 2; i <= 48; i++) a.push({ ...ref, id: i, last: i })
  f.learn(
    path.map((p) => ({ x: -p.x, y: p.y })),
    a,
    100,
    new Set([1]),
  )
  assert.equal(a.length, 48)
  assert(a.includes(ref))
  assert.equal(a.at(-1).id, 100)
})
test('body, hand, environment, active levitation and disturbance do not share success credit', () => {
  function sample(load, gravity = 3, attached = true) {
    const b = {
        id: 1,
        load: { body: 0.08, active: 0.04, user: 0, environment: 0, disturbance: 0, ...load },
        vx: 0,
        vy: 0,
        lost: !attached,
      },
      t = { attached }
    const e = new Episode()
    const log = []
    for (let i = 0; i < 500; i++) {
      const r = e.observe(b, t, 0.02, gravity)
      if (r) log.push(r.outcome)
    }
    return log
  }
  assert.deepEqual(sample({}), ['独立承接'])
  assert.deepEqual(sample({ user: 0.2 }), ['协作'])
  assert.deepEqual(sample({ environment: 0.15 }), ['环境辅助'])
  assert.deepEqual(sample({ body: 0 }, 0), ['主动稳定'])
  assert.deepEqual(sample({ disturbance: 0.5 }, 3, false), ['受扰动'])
  assert.deepEqual(sample({}, 3, false), ['掉落'])
})
test('continuous assisted hold is one event; a sustained handover is marked as previously assisted', () => {
  const e = new Episode(),
    b = { id: 2, load: { body: 0.07, active: 0.15, user: 0.6, environment: 0, disturbance: 0 }, vx: 0, vy: 0 }
  const reports = []
  for (let i = 0; i < 600; i++) {
    if (i === 200) b.load.user = 0
    const r = e.observe(b, { attached: true }, 0.02, 3)
    if (r) reports.push([r.outcome, r.helped, i])
  }
  assert.equal(reports.length, 2)
  assert.equal(reports[0][0], '协作')
  assert.equal(reports[1][0], '独立承接')
  assert(reports[1][1] && reports[1][2] > 270)
})
test('trial structure needs comparable unassisted evidence and either sticks or rolls back', () => {
  const good = { outcome: '独立承接', quality: 0.8, effort: 0.1, gravity: 3, helped: false },
    bad = { ...good, outcome: '掉落', quality: 0 }
  for (const success of [true, false]) {
    const morph = new Morphology(),
      a = foundation()
    for (let i = 0; i < 12; i++) morph.consider({ ...bad, helped: true }, a, 90)
    assert(!morph.trial)
    morph.consider(bad, a, 90)
    morph.consider(bad, a, 90)
    assert.equal(morph.consider(good, a, 90), '试探')
    assert.deepEqual(a, foundation())
    const sample = success ? good : bad
    morph.consider(sample, a, 90)
    assert.equal(morph.consider(sample, a, 90), success ? '保留' : '回退')
    assert.equal(
      Object.values(a).some((x) => x > 0),
      success,
    )
  }
})
test('planner uses the actual selected id; no substitute on missing id; capacity rejection is non-destructive', () => {
  const w = new World(),
    a = new Planner()
  for (let i = 0; i < 12; i++) w.drop({ x: i * 0.09, y: 0.2 })
  const before = structuredClone(w.state)
  assert.equal(w.drop(zero), undefined)
  assert.deepEqual(w.state, before)
  for (const id of [1, 2]) {
    assert(a.start('接住', w, zero, id))
    assert.equal(a.task.ball, id)
    a.stop(w)
  }
  assert.equal(a.start('接住', w, zero, 99), false)
  assert.equal(a.task, undefined)
  for (let i = 0; i < 10; i++) assert(w.solid(path, 'rail'))
  assert.equal(w.solid(path, 'rail'), undefined)
  assert.equal(w.state.curves[0].id, 13)
})
function fixture() {
  const mind = origin(),
    world = new World()
  return {
    learning: true,
    world,
    profile: { mind },
    planner: new Planner(),
    clock: 3,
    cursor: zero,
    objectId: 0,
    history: { frozen: false },
    bridge: { other: false },
    edits: new Edits(),
    projection: {},
    ui: { store: { setState() {} } },
    imprint: new Imprint(),
    bond: { life: new Life(emptyArchive().relation) },
    guide: {
      action(k) {
        routed.push(k)
      },
    },
    release() {
      world.release()
    },
    render() {},
    persist() {},
    cancelGoal() {
      this.planner.stop(this.world)
    },
    offer() {},
    note(t) {
      this.status = t
    },
    gravityChanged() {},
    select(n) {
      this.objectId = n
    },
    express(t) {
      this.message = t
    },
    together(t) {
      this.invoked = t
    },
    store: { commit: async () => false },
    attend(k) {
      this.noticed = k
    },
  }
}
const routed = []
test('clear, delete, field and creation edits work independently, including zero to flipped gravity', () => {
  const r = fixture(),
    s = r.world.state
  attract(s.fields, { x: 1, y: 1 })
  operate(r, 'zeroG')
  operate(r, 'flipG')
  assert.equal(s.fields.gravity.y, 3)
  operate(r, 'demo')
  operate(r, 'ball')
  const ids = s.drops.map((v) => v.id)
  operate(r, 'deleteObject')
  assert.equal(s.drops.length, 1)
  r.edits.undo()
  assert.deepEqual(
    s.drops.map((b) => b.id),
    ids,
  )
  operate(r, 'clearWorld')
  assert.equal(s.curves.length + s.drops.length, 0)
  assert.equal(s.fields.magnets.length, 1)
  assert.equal(s.fields.gravity.y, 3)
  r.edits.undo()
  assert.equal(s.drops.length, 2)
  r.edits.undo()
  r.edits.undo()
  assert.equal(s.curves.length + s.drops.length, 0)
  r.edits.undo()
  assert.equal(s.fields.gravity.y, 0)
  r.edits.undo()
  assert.equal(s.fields.gravity.y, -3)
})
test('field reset undo restores projection and shadow goal without moving matter', () => {
  const r = fixture(),
    s = r.world.state
  const b = r.world.drop(zero, zero)
  r.projection = { active: true, fixed: true }
  s.shadowGoal = [{ x: 0.4, y: -0.6 }]
  operate(r, 'clearField')
  assert.equal(r.projection.active, false)
  assert.equal(s.shadowGoal.length, 0)
  b.x = 0.94
  r.edits.undo()
  assert.deepEqual(s.shadowGoal, [{ x: 0.4, y: -0.6 }])
  assert.deepEqual(r.projection, { active: true, fixed: true })
  assert.equal(s.drops[0].x, 0.94)
})
test('spontaneous recall ignores stale or contradicted traces, not just unseen strokes', () => {
  const f = new Imprint(),
    traces = []
  f.learn(path, traces, 1000)
  assert.equal(f.recall(traces, 1100), undefined)
  f.learn(path, traces, 1200)
  assert.equal(f.recall(traces, 1300), traces[0].path)
  assert.equal(f.recall(traces, 1e12), undefined)
  traces[0].confidence = 0.32
  assert.equal(f.recall(traces, 1400), undefined)
})
test('questions and negatives never execute world operations; a named experience resolves by goal, not original id', async () => {
  const d = new Dialogue(),
    r = fixture()
  r.dialogue = d
  for (const s of ['不要翻转重力', '你可以清空物体吗', '现在重力是多少', '请不要失重', '删除它？'])
    assert(d.handle(s, r))
  assert.deepEqual(routed, [])
  d.handle('翻转重力', r)
  assert.deepEqual(routed, ['flipG'])
  d.event(r, 'offer', 17)
  d.handle('我们把刚才这件事叫作潮汐', r)
  await Promise.resolve()
  assert.match(r.status, /未写入/)
  assert.doesNotMatch(r.message ?? '', /记住/)
  d.handle('潮汐', r)
  assert.equal(r.invoked, '潮汐')
  r.store.commit = async () => true
  d.handle('我说晨光时你就展开', r)
  await Promise.resolve()
  assert.match(r.message, /记住了/)
  d.handle('不对', r)
  assert(r.profile.mind.words.at(-1).confidence < 0.42)
})
test('first-person answers distinguish attempts, retries, support and delivery, even before task cleanup', () => {
  const d = new Dialogue(),
    r = fixture()
  r.planner.task = { kind: '运送', status: '尝试中', ball: 1 }
  d.handle('你在做什么？', r)
  assert.equal(r.message, '我在尝试运送。')
  r.planner.task.status = '重试'
  d.handle('好了吗？', r)
  assert.equal(r.message, '我正在重试。')
  r.planner.task.status = '已达成'
  for (const q of ['你在做什么？', '现在呢？', '好了吗？']) {
    d.handle(q, r)
    assert.equal(r.message, '我把它送到了。')
  }
  r.planner.task = { kind: '接住', status: '维持', ball: 1, attached: true }
  r.assisted = true
  d.handle('你在做什么？', r)
  assert.equal(r.message, '我们正一起托着它。')
  r.assisted = false
  d.handle('现在呢？', r)
  assert.equal(r.message, '我在稳住它。')
  r.blocksInput = true
  d.handle('你在做什么？', r)
  assert.equal(r.message, '我停着。')
})
test('unknown cues use repeated associations, not transcripts or isolated coincidences', () => {
  const d = new Dialogue(),
    r = fixture(),
    m = r.profile.mind
  for (let i = 0; i < 3; i++) {
    d.unfamiliar('小家伙', r)
    assert.equal(r.noticed, undefined)
    d.event(r, 'contact')
    r.clock += 1
  }
  d.unfamiliar('小家伙。', r)
  assert.equal(r.noticed, 'contact')
  assert(!JSON.stringify(m).includes('小家伙'))
  const key = cueKey('小家伙')
  associate(m, key, 'stroke', Date.now())
  assert(m.cues[0].strength < 0.6)
  for (let i = 0; i < 100; i++) associate(m, i, 'offer', 1000 + i)
  assert.equal(m.cues.length, 64)
})
test('frozen and rewound time cannot accumulate a second interaction history', () => {
  const r = Object.assign(Object.create(MorphosisRuntime.prototype), {
    clock: 12,
    highWater: 14,
    bridge: { other: false },
    history: { frozen: false },
    view: { cx: 0, cy: 0, factor: 1 },
    profile: blank(135),
    imprint: new Imprint(),
    dialogue: new Dialogue(),
  })
  assert(!r.learning)
  r.stroke({}, path)
  r.acoustic(0.81, 1)
  assert.equal(r.profile.drawings.length, 0)
  assert.equal(r.profile.mind.evidence, 0)
  assert.equal(r.profile.traits.experience, 0)
  r.clock = 14
  assert(r.learning)
  r.history.frozen = true
  assert(!r.learning)
})
test('v1 and v2 upgrade without mutation; v3 validates trace references, counters, phases and limits', () => {
  const base = emptyArchive(),
    profile = blank(135)
  delete profile.mind
  const v2 = { version: 2, base, experience: profile },
    original = structuredClone(v2)
  assert.equal(readArchive(base, 135).version, 3)
  const v3 = readArchive(v2, 135)
  assert.deepEqual(v2, original)
  assert.deepEqual(v3.experience.mind, origin())
  const m = v3.experience.mind
  const t = new Imprint().learn(path, m.traces, 1234)
  m.words.push({ word: '飞鸟', meaning: '轨迹', sample: t.id, confidence: 0.8 })
  m.milestones.push({ event: '保留', at: 888 })
  m.unfinished = { goal: '重访', at: 999 }
  assert.deepEqual(readArchive(JSON.parse(JSON.stringify(v3)), 135), v3)
  const broken = [
    (a) => a.traces[0].path.pop(),
    (a) => a.words[0].sample++,
    (a) => (a.character.gentle = NaN),
    (a) => (a.structure.span = 1.2),
    (a) => (a.success = -1),
    (a) => (a.evidence = 1.5),
    (a) => (a.milestones = Array(25).fill(a.milestones[0])),
    (a) => (a.unfinished.goal = '删除'),
  ]
  for (const damage of broken) {
    const bad = structuredClone(m)
    damage(bad)
    assert.throws(() => validateMind(bad))
  }
  assert.throws(() => readArchive({ ...v2, version: 3 }, 135))
  assert.throws(() => readArchive({ ...v3, version: 99 }, 135))
})
test('all 135 joint sockets and all 81 rest positions share finite CPU/GPU coordinates', () => {
  const { geometry, joints } = specimen(),
    k = new Kinetics(),
    rig = new Rig(joints)
  assert.equal(joints.length, 135)
  assert.equal(rail.length, 81)
  assert(Math.abs(rail[0].y - rail.at(-1).y) > 4)
  assert.deepEqual(restAt(-5), restAt(0))
  assert.deepEqual(restAt(1.1), restAt(1))
  for (const [i, p] of rail.entries()) {
    const v = centerline(i / 80)
    for (const [j, key] of ['x', 'y', 'z', 'angle'].entries()) {
      assert(Math.abs(k.restRail.image.data[i * 4 + j] - p[key]) < 1e-5)
      if (j !== 3) assert(Math.abs(v[key] - p[key]) < 1e-5)
    }
  }
  k.upload({ drive: rig.drive, offsets: rig.offsets })
  for (const j of joints) {
    const q = k.anchor(j)
    assert(Math.hypot(q.x - j.x, q.y - j.y, q.z - j.z) < 1e-5)
  }
  for (const x of geometry.getAttribute('position').array) assert(Number.isFinite(x))
  k.dispose()
  geometry.dispose()
})

test('coarse acoustic cues can build association without retaining frame sequences', () => {
  const d = new Dialogue(),
    r = fixture(),
    cue = {
      kind: 'sound',
      beats: [0, 0.44],
      frames: [
        [0.1, 0.5, 0.7],
        [0.1, 0.48, 0.71],
      ],
    }
  for (let i = 0; i < 3; i++) {
    d.sound(cue, r)
    d.event(r, 'contact')
  }
  assert(!r.noticed)
  d.sound({ ...cue, beats: [0, 0.45] }, r)
  assert.equal(r.noticed, 'contact')
  assert(!JSON.stringify(r.profile.mind).includes('frames'))
})
test('a stopped rotation and unfinished hinge traversal do not resume with the next tick', () => {
  const { geometry, joints } = specimen(),
    r = new Rig(joints)
  r.startRotation(1, 1, 180, 3)
  r.set([1, 2], 0.83, false, undefined, 2)
  r.moving.add(3)
  r.tracking = true
  assert(r.turning && r.articulating)
  r.stopMotion()
  assert(!r.turning && !r.tracking && !r.articulating)
  assert.equal(r.moving.size, 0)
  assert.equal(r.spin, 0)
  geometry.dispose()
})

// The wave renderer is not needed here. Exercise its real perception, dialogue,
// imprint and command routing together, including the desktop coordinate gate.
const { MimicryController } = await import('../src/runtime/mimicry.ts')
const { Guide } = await import('../src/embodiment/guide.ts')
const { resample } = await import('../src/symbiosis/learning.ts')
function waveLab(t) {
  for (const [key, value] of Object.entries({ innerWidth: 1280, innerHeight: 800, confirm: () => true })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    globalThis[key] = value
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else delete globalThis[key]
    })
  }
  const r = Object.assign(fixture(), {
    view: { kind: 'wave', cx: 720, cy: 400, factor: 800 / 6.56 },
    agency: {}, profile: blank(135), dialogue: new Dialogue(), mimicry: new MimicryController(),
    rig: { contact: new Float32Array(135), direction: 1, spin: 0 }, composer: { stop() {} },
    interruptEvent() {}, wake() { this.mimicry.interrupt() },
  })
  for (const key of ['stroke', 'learnTrace', 'pos', 'referTo', 'activityText', 'reenact', 'imitate', 'clearConversation'])
    r[key] = MorphosisRuntime.prototype[key]
  r.guide = new Guide(r)
  r.bridge.relay = () => false
  r.store.commit = async () => true
  const draw = (fn, duration = 1) => {
    const raw = Array.from({ length: 81 }, (_, i) => {
      const u = i / 80, [x, y] = fn(u)
      return { x: 700 + x, y: 420 + y, t: u * duration }
    })
    const d = resample(raw)
    assert.equal(d?.kind, 'draw')
    r.stroke(d, raw)
    return r.dialogue.recentTrace(r.clock)
  }
  const say = (s) => {
    r.message = r.status = undefined
    r.guide.say(s)
    return r.message ?? r.status
  }
  const step = (dt, reduced = false) => {
    r.clock += dt
    return r.mimicry.advance(dt, innerWidth, innerHeight, false, reduced)
  }
  return { r, draw, say, step, m: r.profile.mind }
}
const loop = (u) => [94 * Math.cos(u * 2 * Math.PI), 94 * Math.sin(u * 2 * Math.PI)]
const strokeLine = (n) => (u) => [u * n, 0]

test('wave: an actual demonstration outranks a stale joint; queries never replay or teach', (t) => {
  const { r, draw, say, step, m } = waveLab(t)
  r.lastJoint = 25
  r.dialogue.event(r, 'contact')
  assert.match(say('这是什么？'), /碰到/)
  const trace = draw(loop)
  for (const text of ['这是什么', '这是什么？', '刚才那个', '我刚才画的是什么?', '这条轨迹'])
    assert.match(say(text), /绕回来/)
  assert.match(say('你在做什么'), /笔迹/)
  step(1.5)
  assert.match(say('你能学会吗'), /试试/)
  for (const text of ['你会模仿吗？', '你能再来一次吗', '再来一次？', '你可以旋转吗', '别旋转']) say(text)
  assert.equal(r.mimicry.impression, trace.response)
  assert.equal(r.guide.snapshot().last, undefined)
  assert.equal(m.cues.length + m.words.length, 0)
  say('把它叫作「星环」。')
  assert.deepEqual(m.words.map((c) => [c.word, c.meaning, c.sample]), [['星环', '轨迹', trace.sample]])
  step(12)
  assert(!r.mimicry.active)
  assert.match(say('刚才那个'), /星环/)
  assert.match(say('你刚才在做什么？'), /微粒/)
  assert.match(say('你还记得星环吗？'), /星环/)
  assert(!r.mimicry.active)
  assert(!JSON.stringify(m).includes('你能学会'))
})

test('wave: answers track the live body, dust, partial and quiet responses, including reduced motion', (t) => {
  for (const [shape, kind, description, understanding] of [
    [strokeLine(350), 'body', /身体/, /跟上/], [loop, 'dust', /微粒/, /跟上/],
    [strokeLine(54), 'probe', /一小段/, /一部分/], [strokeLine(26), 'watch', /还在看/, /没看懂/],
  ]) {
    const { draw, say, step } = waveLab(t)
    draw(shape)
    assert.equal(step(1.6).kind, kind)
    assert.match(say('你在干嘛？'), description)
    assert.match(say('现在呢？'), description)
    assert.match(say('你看懂了吗'), understanding)
    assert.equal(step(0.01, true).kind, 'watch')
    assert.match(say('看懂了吗？'), /没看懂/)
  }
})

test('wave: a 26px gesture can be named and recalled; equally small pointer noise is not learned', (t) => {
  const { r, draw, say, m } = waveLab(t)
  const a = draw(strokeLine(26))
  assert.equal(a.response.kind, 'watch')
  assert.equal(samplePath(r.lastPath).length, 0)
  assert.equal(r.learnTrace(r.lastPath), undefined)
  assert.equal(m.traces[0].path.length, 32)
  say('把刚才的动作叫作微光')
  const b = draw((u) => [0, 26 * u])
  assert.notEqual(a.sample, b.sample)
  say('把这个叫做竖线')
  assert.equal(m.words.length, 2)
  assert.deepEqual(validateMind(m).words, m.words)
  say('微光')
  const replay = r.dialogue.recentTrace(r.clock)
  assert.equal(replay.sample, a.sample)
  assert(replay.draw.points.every((p) => Math.abs(p.y) < 1e-7))
  assert(r.mimicry.active)
  assert.equal(r.profile.drawings.length, 2)
  assert.equal(m.traces.length, 2)
})

test('wave: complex gestures retain a name even when the response is uncertain', (t) => {
  const { r, draw, say, m, step } = waveLab(t)
  const trace = draw((u) => [135 * Math.cos(13 * u), 100 * Math.sin(33 * u)], 0.5)
  step(1.9)
  assert.match(say('你看懂了吗？'), /一部分|没看懂/)
  say('把这一笔叫作迷途')
  assert.equal(m.words[0].sample, trace.sample)
  assert.equal(r.dialogue.recentTrace(r.clock).response, trace.response)
  const archive = readArchive({ version: 3, base: emptyArchive(), experience: r.profile }, 135)
  r.clearConversation()
  r.profile = archive.experience
  assert.match(say('这个'), /指给我/)
  say('迷途')
  assert.equal(r.dialogue.recentTrace(r.clock).sample, trace.sample)
})

test('wave: a subsequent touch prompts for clarification; confirmation is specific and expires', (t) => {
  const { r, draw, say, step, m } = waveLab(t)
  const trace = draw(loop)
  r.dialogue.event(r, 'contact')
  assert.match(say('这是什么'), /还是/)
  assert.match(say('把它叫作星环'), /那一笔/)
  assert.equal(m.words.length, 0)
  say('不是')
  assert.equal(m.words.length, 0)
  say('把它叫作星环')
  say('是的')
  assert.equal(m.words[0].sample, trace.sample)
  r.dialogue.event(r, 'contact')
  say('把它叫作另一个')
  step(15)
  say('对')
  assert.equal(m.words.length, 1)
  step(31)
  assert.match(say('刚才那个'), /指给我/)
  assert.match(say('把它叫作迟到'), /示范/)
  assert.match(say('再来一次'), /示范/)
  assert(!r.mimicry.active)
})

test('wave: repeat targets the new demonstration or named recall, not an earlier turn or the newest saved drawing', (t) => {
  const { r, draw, say } = waveLab(t)
  r.guide.lastCommand = { verb: 'spin', degrees: 90 }
  const a = draw(loop)
  say('把它叫作圆环')
  assert(!r.guide.snapshot().last)
  say('再来一次')
  assert.equal(r.dialogue.recentTrace(r.clock).sample, a.sample)
  draw(strokeLine(212))
  say('圆环')
  const named = r.mimicry.impression
  say('再来一次')
  assert.notEqual(r.mimicry.impression, named)
  assert(r.mimicry.impression.s.enclosing > 0.6)
  assert.equal(r.dialogue.recentTrace(r.clock).sample, a.sample)
  r.blocksInput = true
  const held = r.mimicry.impression
  for (const text of ['圆环', '再来一次', '你在做什么？']) assert.match(say(text), /停着/)
  assert.equal(r.mimicry.impression, held)
})

test('wave: rename, reject or confirm a collision, forget and block old shell associations', (t) => {
  const { r, draw, say, m } = waveLab(t)
  const a = draw(loop)
  say('把它叫作圆环')
  say('把圆环改名为星环')
  assert.deepEqual(m.words.map((w) => w.word), ['星环'])
  const b = draw(strokeLine(190))
  globalThis.confirm = () => false
  say('把这个叫作星环')
  assert.equal(m.words[0].sample, a.sample)
  globalThis.confirm = () => true
  say('把它叫作星环')
  assert.equal(m.words[0].sample, b.sample)
  say('把它叫作旋转')
  say('把刚才的动作叫作' + '长'.repeat(25))
  assert.equal(m.words.length, 1)
  r.guide.action('forgetName', 0)
  assert(!r.dialogue.recentTrace(r.clock))
  assert.equal(m.words.length, 0)
  m.words.push({ word: '旧标记', meaning: '外甲', confidence: 0.8 })
  r.lastJoint = 25
  assert.match(say('旧标记'), /再教/)
  assert.equal(r.rig.contact[25], 0)
  assert.equal(validateMind(m).words[0].meaning, '外甲')
})

test('wave: a full pinned archive or missing sample cannot bind a new name to an old path', (t) => {
  const { r, draw, say, m } = waveLab(t)
  draw(loop)
  const seed = m.traces[0]
  for (let i = 1; i <= 48; i++) {
    m.words.push({ word: '旧' + i, meaning: '轨迹', confidence: 0.8, sample: i })
    m.traces[i - 1] = { ...seed, id: i }
  }
  const full = draw(strokeLine(26))
  assert.equal(full.sample, undefined)
  assert.match(say('把它叫作新笔迹'), /已满/)
  assert.equal(m.words.length, 48)
  assert.equal(m.traces.length, 48)
  assert.match(say('这是什么？'), /线/)
  m.words.pop()
  m.traces.pop()
  assert.match(say('把它叫作别名'), /再画/)
  assert(!m.words.some((w) => w.word === '别名'))
  r.clearConversation()
  assert.equal(r.dialogue.recentTrace(r.clock), undefined)
})

test('wave: a failed commit is session only; a late commit cannot overwrite a newer answer', async (t) => {
  const { r, draw, say, m } = waveLab(t)
  draw(loop)
  r.store.commit = async () => false
  say('把它叫作朝霞')
  await Promise.resolve()
  assert.match(r.status, /本次会话可用/)
  assert.doesNotMatch(r.message ?? '', /记住/)
  assert.equal(m.words.length, 1)
  let resolve
  r.store.commit = () => new Promise((done) => { resolve = done })
  say('把朝霞改名为晚霞')
  const answer = say('你在做什么？')
  resolve(true)
  await Promise.resolve()
  assert.equal(r.message, answer)
})
