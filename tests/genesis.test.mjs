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
const { resample } = await import('../src/symbiosis/learning.ts')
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
const { buildOrgan, available, recycle } = await import('../src/genesis/material.ts')
const { grow, organs } = await import('../src/genesis/growth.ts')
const { evolve } = await import('../src/genesis/evolution.ts')
const { abrade, maintain } = await import('../src/genesis/wear.ts')
const { artwork, forge } = await import('../src/genesis/creation.ts')
const { interact, meet, modes } = await import('../src/genesis/peer.ts')
const { visitor, publicRecord } = await import('../src/genesis/exchange.ts')
const { model, edition } = await import('../src/genesis/export.ts')
test('six organs cost material and refund it only when retraction is over', () => {
  const a = []
  for (const [i, k] of organs.entries()) {
    assert.ok(buildOrgan(a, k, i + 1, false, draw()))
    const part = a.at(-1)
    assert.equal(part.draw.length, 14)
    assert.equal(available(a, true), 88 - part.cost)
    grow(a, 4, 0.64, { x: 0.2, y: 0.1 }, 0.57)
    assert.ok(part.extension > 0.8)
    assert.ok(recycle(a))
    assert.equal(available(a), 100 - part.cost)
    grow(a, 4, 0, { x: 0, y: 0 }, 0)
    assert.equal(available(a), 100)
  }
  while (buildOrgan(a, '托盘', 1, true)) assert.ok(available(a, true) >= 0)
  assert.ok(available(a, true) < 23)
})
test('experience is whitelisted, bounded, finite and remains importable at capacity', () => {
  const p = blank(n)
  p.drawings = [draw()]
  buildOrgan(p.growth, '金属膜', 22, false, p.drawings[0])
  p.takes = [{ name: '原生', period: 0.1, frames: [new Rig(joints).snapshot()] }]
  p.bindings = [{ id: 1, take: '原生' }]
  const a = validateProfile({ ...p, untrusted: 'x' }, n)
  assert.ok(!('untrusted' in a))
  assert.deepEqual(validateProfile(JSON.parse(JSON.stringify(a)), n), a)
  for (const f of [
    (a) => (a.drawings[0].points[4].t = 0),
    (a) => (a.growth[0].cost = 0),
    (a) => (a.growth[0].root = -1),
    (a) => (a.growth[0].draw = []),
    (a) => (a.takes[0].frames[0].angles[2] = Infinity),
    (a) => a.takes[0].frames[0].spine.pop(),
    (a) => (a.takes[0].name = ' '.repeat(77)),
    (a) => (a.traits.calm = NaN),
    (a) => (a.wear[0] = -1),
    (a) => (a.takes[0].frames = Array(121).fill(a.takes[0].frames[0])),
    (a) => a.takes.push(a.takes[0]),
    (a) => (a.drawings = Array(13).fill(draw())),
  ]) {
    const b = structuredClone(a)
    f(b)
    assert.throws(() => validateProfile(b, n))
  }
  const pose = a.takes[0].frames[0]
  a.takes = Array.from({ length: 10 }, (_, i) => ({
    name: 'test' + i,
    period: 0.1,
    frames: Array(120).fill(pose),
  }))
  assert.equal(validateProfile(a, n).takes[9].frames.length, 120)
})
test('traits and wear respond to actual interaction and are locally repairable', () => {
  const a = blank(n),
    b = blank(n)
  for (let i = 0; i < 80; i++) {
    evolve(a.traits, 'open', 0.32)
    evolve(b.traits, 'fold', 0.91)
    abrade(a.wear, 13, 0.73)
  }
  assert.ok(a.traits.openness > 0.9 && b.traits.openness < 0.1)
  assert.ok(b.traits.calm < a.traits.calm)
  assert.equal(a.wear[13], 1)
  assert.equal(b.wear[13], 0)
  maintain(a.wear, joints, joints[12].t, 0.94)
  assert.ok(a.wear[13] < 0.5)
})
test('guest sharing is opt-in; a peer cannot write back to the host or exported profile', () => {
  const p = blank(n),
    r = new Rig(joints)
  p.drawings.push(draw())
  p.takes = [{ name: 'private', period: 1, frames: [r.snapshot()] }]
  p.traits.visits = 25
  p.rules = [{ name: 'SECRET' }]
  p.samples = ['MIC']
  const hidden = JSON.stringify(publicRecord(p, false))
  assert.doesNotMatch(hidden, /SECRET|MIC|private|points|pose|draw/)
  const record = visitor(publicRecord(p, true), n),
    peer = meet(record, r)
  assert.equal(record.traits.visits, 0)
  assert.ok(record.draw && record.pose)
  peer.record.traits.openness = 0.95
  assert.equal(p.traits.openness, 0.5)
  peer.record.pose.angles[3] = 1
  assert.equal(record.pose.angles[3], 0)
  r.angles[4] = 0.6
  const seen = new Set()
  for (const mode of modes) {
    peer.mode = mode
    for (let i = 0; i < 90; i++) interact(peer, r, 1 / 60, 0.35)
    seen.add(peer.angle)
    if (mode === '模仿') assert.ok(Math.abs(peer.angles[4] - 0.6) < 0.02)
  }
  assert.equal(seen.size, 5)
  assert.ok(Math.abs(r.angles[4] - 0.6) < 0.001)
})
test('sculptures vary by path and rhythm; edition and OBJ contain only finished geometry', () => {
  const p = blank(n),
    g = forge(draw(), [0, 0.2, 0.4], p.traits),
    b = forge(draw(-1), [0, 0.2, 0.4], p.traits),
    c = forge(draw(), [0, 0.6, 1.2], p.traits)
  assert.notEqual(g.code, b.code)
  assert.notEqual(c.tempo, g.tempo)
  assert.notEqual(c.twist, g.twist)
  const raw = artwork(g)
  assert.deepEqual(validateGift(JSON.parse(JSON.stringify(raw))), g)
  assert.throws(() => validateGift({ ...raw, petals: 14.1 }))
  assert.throws(() => validateGift({ ...raw, points: [] }))
  assert.throws(() => validateGift({ ...raw, code: NaN }))
  const obj = model(g),
    html = edition(g)
  assert.doesNotMatch(obj, /NaN|Infinity/)
  const rows = obj.split('\n'),
    count = rows.filter((r) => r.startsWith('v ')).length
  assert.ok(count > 5000)
  for (const row of rows.filter((r) => r.startsWith('f ')))
    assert.ok(
      row
        .slice(2)
        .split(' ')
        .every((i) => +i >= 1 && +i <= count),
    )
  assert.match(html, /onpointermove/)
  assert.doesNotMatch(html, /https?:|indexedDB|samples|words|transcript/)
})
test('handoff and co-construction use draggable simulated objects, not display-only copies', async () => {
  const { World } = await import('../src/adaptation/world.ts'),
    w = new World(),
    r = new Rig(joints),
    p = meet({ name: 'B', traits: blank(n).traits }, r)
  p.mode = '传递'
  const step = () => {
    interact(p, r, 1 / 60, 0.2, w)
    w.step(1 / 60)
  }
  for (let i = 0; i < 300; i++) step()
  assert.ok(p.transfers >= 2)
  assert.equal(w.state.drops.length, 1)
  w.held = w.state.drops[0]
  w.drag({ x: 0, y: 1.5 })
  for (let i = 0; i < 100; i++) step()
  assert.equal(w.held.y, 1.5)
  w.release()
  p.mode = '共筑'
  for (let i = 0; i < 50; i++) step()
  const m = w.state.curves[0]
  assert.equal(m.kind, 'membrane')
  assert.ok(m.nodes.some((v) => v.vx !== 0))
  assert.equal(w.state.curves.length, 1)
})
