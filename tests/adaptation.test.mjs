import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({
  resolve(s, c, n) {
    return n(s.startsWith('.') && !s.endsWith('.ts') && c.parentURL?.endsWith('.ts') ? s + '.ts' : s, c)
  },
})
const { World } = await import('../src/adaptation/world.ts')
const { Planner } = await import('../src/adaptation/goals.ts')
const { Timeline } = await import('../src/adaptation/history.ts')
const { attract, force } = await import('../src/adaptation/fields.ts')
const { teachRule, install, evaluateRules } = await import('../src/adaptation/rules.ts')
const { Projection, circle } = await import('../src/adaptation/projection.ts')
const { Rig } = await import('../src/embodiment/rig.ts')
const { specimen } = await import('../src/scene/specimen.ts')
const { joints } = specimen()
const origin = { x: 0, y: 0 }
test('fixed step gravity is invariant under subdivision, rail supports a drop and fields actually act', () => {
  const sim = (hz) => {
    const w = new World()
    w.solid(
      [
        { x: -2, y: 0 },
        { x: 2, y: 0 },
      ],
      'rail',
    )
    const d = w.drop({ x: 0, y: 1.33 })
    for (let i = 0; i < 3 * hz; i++) w.step(1 / hz)
    assert.ok(d.y > 0 && d.y < 0.27)
    return w
  }
  const a = sim(30),
    b = sim(120)
  assert.ok(Math.abs(a.state.drops[0].y - b.state.drops[0].y) < 0.00001)
  const f = a.state.fields
  f.gravity = { x: 0, y: 4 }
  for (let i = 0; i < 60; i++) a.step(1 / 60)
  assert.ok(a.state.drops[0].y > 1)
  attract(f, { x: 0.4, y: 0 })
  assert.ok(force(f, origin).x > 2)
  attract(f, { x: 0.4, y: 0 })
  attract(f, { x: 0.4, y: 0 }, true)
  assert.ok(force(f, origin).x < -2)
  a.action = () => ({ x: NaN, y: Infinity })
  a.step(0.11)
  assert.ok(Number.isFinite(a.state.drops[0].x))
})
test('all six material modes support bounded editing with closed surfaces and live endpoints', () => {
  const w = new World()
  for (const kind of ['wire', 'membrane', 'rail', 'barrier', 'field', 'ring']) {
    const c = w.solid(circle(), kind)
    assert.ok(c.nodes.length <= 73)
    if (kind === 'ring' || kind === 'membrane') assert.ok(c.closed)
    const n = c.nodes[3]
    w.held = n
    w.drag({ x: 1, y: 1 })
    w.step(0.08)
    assert.equal(n.x, 1)
    w.release()
    w.step(0.15)
    assert.ok(Number.isFinite(n.x + n.y))
  }
  for (let i = 0; i < 25; i++) {
    w.drop(origin)
    w.solid([origin, { x: 1, y: 1 }], 'wire')
  }
  assert.equal(w.state.drops.length, 12)
  assert.equal(w.state.curves.length, 10)
})
test('closed loop support switches effectors under obstruction, recovers from an impulse, can transport', () => {
  const w = new World(),
    rig = new Rig(joints),
    p = new Planner()
  p.start('平衡', w, origin)
  const run = (n) => {
    for (let i = 0; i < n; i++) {
      p.tick(1 / 60, w, rig, origin)
      w.step(1 / 60)
    }
  }
  run(240)
  assert.equal(p.task.status, '维持')
  const first = p.task.id
  assert.ok(first)
  rig.direct.set(first, 0)
  run(1)
  assert.notEqual(p.task.id, first)
  rig.joints.forEach((j) => rig.direct.set(j.id, 0))
  w.state.drops[0].vx = 3
  run(300)
  assert.equal(p.task.limb, '神经丝')
  assert.equal(p.task.status, '维持')
  rig.direct.clear()
  p.start('运送', w, { x: 1.3, y: 0.3 })
  run(240)
  assert.equal(p.task.status, '已达成')
  assert.ok(w.state.drops[0].x > 1.2)
})
test('rule creation, continuous response, collision priority, disabling and bounded storage', () => {
  const list = [],
    s = { distance: 1.1, level: 0.61, pitch: 132, speed: 0, taps: 0, x: 1, idle: 0 }
  for (const [i, t] of ['声音越大转得越快', '当声音响起就打开'].entries())
    assert.ok(install(list, teachRule(t, 'shell', 'both', i)))
  assert.equal(list[0].enabled, false)
  assert.equal(evaluateRules(list, s)[0].value, 0.61)
  list[1].enabled = false
  assert.equal(evaluateRules(list, s).length, 0)
  assert.equal(teachRule('如果听见声音就不要展开', 'all', 'both', 4), undefined)
})
test('timeline copies simulation state, freezes, branches at the selected moment, emits slices', () => {
  const t = new Timeline(),
    w = new World(),
    v = w.drop(origin)
  for (let i = 0; i < 220; i++) {
    v.x = i
    t.record(0.09, () => ({ world: w.state, t: i, echo: { turn: i } }))
  }
  t.freeze()
  assert.equal(t.frames.length, 160)
  const past = t.seek(80)
  assert.equal(past.world.drops[0].x, 140)
  t.ghosts = true
  assert.equal(t.slices().length, 4)
  t.resume()
  assert.equal(t.frames.length, 81)
  assert.equal(t.branch, 1)
  assert.equal(t.frames.at(-1).t, 140)
})
test('projection follows a moving lamp and fixed-body fit reduces target error', () => {
  const w = new World(),
    r = new Rig(joints),
    s = w.state,
    a = new Projection()
  a.active = true
  a.fixed = true
  s.shadowGoal = circle()
  a.tick(s, r, 0.016)
  let err = a.error
  for (let i = 0; i < 300; i++) a.tick(s, r, 0.016)
  assert.ok(a.error < err)
  assert.ok(s.shadowPath.length > 10)
  assert.ok(r.target.every((x) => x === 0))
})
test('all nine missions use measured arrival and do not claim success for a missing or undersized ring', () => {
  const step = 1 / 60,
    input = {
      time: 0,
      speed: 1,
      level: 0,
      pitch: 0,
      breeze: origin,
      reduced: false,
      bias: 0,
      wear: [],
      locked: false,
    }
  for (const kind of ['平衡', '接住', '保护', '运送', '避开', '让路', '追踪', '穿环', '隐藏']) {
    const p = new Planner(),
      w = new World(),
      r = new Rig(joints),
      to = { x: 0.7, y: 0.32 }
    p.start(kind, w, to)
    if (kind === '穿环') {
      p.tick(step, w, r, to)
      assert.equal(p.task.status, '重试')
      w.solid(
        circle().map((v) => ({ x: v.x / 10, y: v.y / 10 })),
        'ring',
      )
      p.tick(step, w, r, to)
      assert.equal(p.task.status, '重试')
      w.state.curves = []
      w.solid(circle(), 'ring')
    }
    for (let i = 0; i < 450; i++) {
      p.tick(step, w, r, to)
      if (i === 0 && kind === '平衡') assert.deepEqual(w.action(w.state.drops[0]), origin)
      w.step(step)
      r.advance(step, { ...input, time: i * step })
    }
    assert.ok(['维持', '已达成'].includes(p.task.status), kind + ': ' + JSON.stringify(p.task))
    if (kind === '保护') assert.equal(w.state.supports.length, 3)
    if (kind === '运送') assert.ok(Math.abs(w.state.drops[0].x - to.x) < 0.1)
  }
})
test('a grown tray changes actuator selection and cannot override a grabbed joint', () => {
  const w = new World(),
    p = new Planner(),
    r = new Rig(joints)
  p.start('平衡', w, origin)
  p.tick(0.01, w, r, origin)
  const id = r.joints
    .filter((j) => j.id !== p.task.id)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0].id
  const limbs = [{ kind: '托盘', root: id, extension: 1.2 }]
  p.tick(0.01, w, r, origin, limbs)
  assert.equal(p.task.id, id)
  assert.equal(p.task.limb, '托盘')
  r.direct.set(id, 0)
  p.tick(0.01, w, r, origin, limbs)
  assert.notEqual(p.task.id, id)
})
