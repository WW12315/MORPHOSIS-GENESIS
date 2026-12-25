import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({
  resolve(s, c, n) {
    return n(s.startsWith('.') && !s.endsWith('.ts') && c.parentURL?.endsWith('.ts') ? s + '.ts' : s, c)
  },
})
const { Language } = await import('../src/embodiment/language.ts')
const { Rig } = await import('../src/embodiment/rig.ts')
const { specimen } = await import('../src/scene/specimen.ts')
const { score, wave } = await import('../src/embodiment/motion.ts')
const { Composer } = await import('../src/embodiment/composer.ts')
const { forms } = await import('../src/embodiment/forms.ts')
const { Events } = await import('../src/embodiment/events.ts')
const { resample } = await import('../src/symbiosis/learning.ts')
const { joints, geometry } = specimen()
const frame = (n, more = {}) => ({
  time: n / 60,
  speed: 1,
  level: 0,
  pitch: 0,
  breeze: { x: 0, y: 0 },
  reduced: false,
  bias: 0,
  wear: [],
  locked: false,
  ...more,
})
const draw = (dir = 1) =>
  resample(
    Array.from({ length: 97 }, (_, i) => ({
      x: 145 * Math.cos((i * Math.PI) / 48),
      y: dir * 120 * Math.sin((i * Math.PI) / 48),
      t: i / 45,
    })),
  )
test('all hinge fasteners retain a single id and an independent physical organ', () => {
  const { joint } = geometry.attributes
  assert.equal(joints.length, 135)
  assert.deepEqual(
    ['shell', 'gill', 'vane', 'shield'].map((k) => joints.filter((j) => j.organ === k).length),
    [54, 50, 27, 4],
  )
  assert.ok(joints.every((j, i) => j.id === i + 1))
  for (let i = 0; i < geometry.index.count; i += 3) {
    const at = (n) => joint.getX(geometry.index.getX(i + n))
    assert.ok(at(0) === at(1) && at(1) === at(2))
  }
})
test('arbitrary trajectory, variable dynamics, and mirror preserve time while reversing phase', () => {
  const a = score(draw()),
    b = score(draw(), '镜像'),
    c = score(draw(-1))
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs(a[i].x + b[i].x) < 0.0001)
    assert.equal(a[i].y, b[i].y)
  }
  assert.ok(a.at(-1).direction * c.at(-1).direction < 0)
  assert.notEqual(wave(a, 0.22, 0.1, 1).open, wave(a, 0.22, 0.5, 1).open)
  const bdy = new Rig(joints)
  for (let i = 0; i < 120; i++)
    bdy.advance(
      1 / 60,
      frame(i, { gesture: { score: a, u: i / 120, amount: 1, target: 'all', reverse: 1 } }),
    )
  for (const organ of ['shell', 'vane', 'gill'])
    assert.ok(joints.filter((j) => j.organ === organ).some((j) => bdy.angles[j.id] > 0.2))
  assert.ok(Math.max(...bdy.offsets) > 0.15)
  assert.ok(Math.abs(bdy.rotate) > 1)
})
test('seven distinguishable bounded configurations, left target, grab obstruction, release, snapshot replay', () => {
  const b = new Rig(joints),
    signatures = new Set()
  for (const f of forms) {
    b.shape(f)
    for (let i = 0; i < 120; i++) b.advance(1 / 60, frame(i))
    const v = b.snapshot()
    signatures.add(v.spine.map((x) => x.toFixed(2)).join('/'))
    for (const j of joints) assert.ok(b.angles[j.id] >= j.min - 0.0001 && b.angles[j.id] <= j.max + 0.0001)
  }
  assert.equal(signatures.size, 7)
  b.shape('原生')
  b.advance(0.02, frame(0, { reduced: true }))
  const ids = b.select({ organ: 'shell', side: 'left' }).map((j) => j.id)
  assert.ok(ids.length > 0 && ids.length < 58)
  b.set(ids, 1)
  const id = ids[0]
  b.direct.set(id, 0.13)
  for (let i = 0; i < 160; i++) b.advance(1 / 60, frame(i))
  assert.ok(Math.abs(b.angles[id] - 0.13) < 0.001)
  assert.ok(b.angles[ids[1]] > 0.98)
  b.direct.clear()
  for (let i = 0; i < 180; i++) b.advance(1 / 60, frame(i))
  assert.ok(b.angles[id] > 0.98)
  for (const j of joints.filter((j) => j.x > 0)) assert.equal(b.angles[j.id], 0)
  const p = b.snapshot()
  b.shape('休眠')
  b.restore(p, true)
  assert.deepEqual(b.snapshot(), p)
})
test('domain commands preserve meaning across context, corrections, negation, tempo, grounding and sequencing', () => {
  const l = new Language(),
    one = (s) => l.parse(s)[0]
  assert.equal(one('展开').organ, 'shell')
  assert.equal(one('慢慢展开左边的外骨骼').rate, 0.43)
  assert.equal(one('再开一点').side, 'left')
  assert.equal(one('右边也一样').side, 'right')
  assert.equal(one('不对，是另一边').side, 'left')
  assert.equal(one('不是外壳，是里面那一层').organ, 'gill')
  assert.equal(one('打开这里').side, 'here')
  assert.equal(one('旁边的也打开').side, 'next')
  for (const s of [
    '不要展开',
    '先别展开',
    '如果我说展开呢',
    '你刚才为什么展开',
    '是不是要展开',
    '别收回',
    '不要全部打开',
    '别打开外骨骼',
    '不可以打开',
    '如果明天展开',
  ])
    assert.deepEqual(l.parse(s), [], s)
  assert.equal(l.parse('展开之后不要收回').length, 1)
  assert.deepEqual(
    l.parse('从左到右依次展开，然后转过去').map((c) => [c.verb, c.order]),
    [
      ['open', 1],
      ['turn', 0],
    ],
  )
  assert.equal(one('不要用触角，用外骨骼').verb, 'mimic')
  assert.equal(one('停').verb, 'stop')
  assert.equal(one('不要动外壳，让里面的东西动起来').organ, 'gill')
  assert.equal(one('别让它掉下去').goal, '平衡')
  assert.equal(one('只展开左边').side, 'left')
  assert.equal(one('保持这样').verb, 'hold')
  assert.equal(one('抬起护羽三秒').duration, 3)
})
test('spoken tempo modifies a motion, not its amplitude or the next independent command', () => {
  const l = new Language()
  for (const text of [
    '慢慢旋转', '慢慢转', '请慢慢地转一下', '慢慢，旋转。', '慢慢的轉', '向左慢慢转',
    '慢点转', '转得慢一点', '旋转慢一点', '慢一点旋转', '缓缓转动', '慢一些转起来',
    '请你慢慢转', '慢慢地转圈', '顺时针，慢慢，旋转', '慢慢，逆时针，转',
  ]) {
    const seq = l.parse(text)
    assert.deepEqual(seq.map((c) => [c.verb, c.rate]), [['spin', 0.43]], text)
  }
  for (const [text, verb, rate, amount] of [
    ['快点收起', 'fold', 1.85, 1], ['慢一点展开', 'open', 0.43, 1],
    ['展开慢一点', 'open', 0.43, 1], ['展开一点', 'open', 1, 0.2],
    ['慢一点展开一点', 'open', 0.43, 0.2], ['快速展开一半', 'open', 1.85, 0.5],
    ['旋转', 'spin', 1, 1], ['慢慢转一圈', 'turn', 0.43, 1], ['慢慢转个圈', 'turn', 0.43, 1],
  ]) {
    const [c] = l.parse(text)
    assert.deepEqual([c.verb, c.rate, c.amount], [verb, rate, amount], text)
  }
  assert.equal(l.parse('再慢一点')[0].verb, 'slower')
  assert.equal(l.parse('快一点')[0].verb, 'faster')
  assert.deepEqual(
    l.parse('先展开再慢慢旋转').map((c) => [c.verb, c.rate]),
    [['open', 1], ['spin', 0.43]],
  )
  for (const text of ['先快速展开左边，再旋转', '慢慢向右转，再展开']) {
    const [, next] = l.parse(text)
    assert.deepEqual([next.rate, next.side], [1, 'both'], text)
  }
})
test('short spin grammar keeps questions, negation, unrelated words and controls distinct', () => {
  const l = new Language()
  l.parse('旋转')
  for (const text of [
    '不要旋转', '先别慢慢转', '为什么要旋转', '不要，旋转', '不要慢慢，旋转',
    '先别，慢慢，旋转', '别，顺时针，慢慢，转', '不要，慢一点，旋转', '再转账', '再转发',
    '如果我说慢慢转呢', '不要先展开再旋转', '转账', '转发', '慢慢', '慢慢转吗？',
  ]) {
    assert.deepEqual(l.parse(text), [], text)
  }
  assert.equal(l.parse('停止旋转')[0].verb, 'stop')
  assert.equal(l.parse('慢慢，停下')[0].verb, 'stop')
  assert.equal(l.parse('转过去')[0].verb, 'turn')
  assert.equal(l.parse('反转')[0].verb, 'reverse')
  assert.equal(l.parse('声音越大转得越快')[0].verb, 'rule')
})
test('motion quantities retain units; unknown or invalid targets never turn into indefinite spins', () => {
  const l = new Language()
  for (const [text, degrees] of [
    ['顺时针旋转180度', 180], ['逆時針慢慢旋轉九十度', 90], ['向右转４５°', 45],
    ['转半圈', 180], ['转两圈半', 900], ['转1.5圈', 540], ['转个圈', 360],
    ['慢慢，转一百零八度', 108], ['旋转二十二点五度', 22.5], ['旋转一八零度', 180],
  ]) {
    assert.equal(l.parse(text)[0]?.degrees, degrees, text)
  }
  assert.equal(l.parse('慢慢旋转')[0].degrees, undefined)
  assert.equal(l.parse('用五秒钟顺时针旋转半圈')[0].over, 5)
  for (const text of ['展开到七成', '展开百分之七十', '展开到70％']) {
    assert.equal(l.parse(text)[0].amount, 0.7, text)
  }
  for (const text of [
    '旋转0度', '旋转-45度', '旋转很多度', '旋转十十度', '旋转90度180度', '旋转一万圈',
    '展开百分之一百三十', '展开101%', '顺时针逆时针转90度', '先展开再旋转零度', '不要旋转180度',
    '旋转到70%', '先展开再旋转到七成', '展开三十度', '旋转-45', '旋转6圈两次', '转一圈两次三次',
    '旋转很多秒', '旋转三秒秒', '先展开再转一圈同时转两圈',
  ]) assert.deepEqual(l.parse(text), [], text)
})
test('successive clauses keep their own units and negation, with or without a leading 先', () => {
  const l = new Language()
  for (const prefix of ['', '先']) {
    const steps = l.parse(prefix + '展开到七成再慢慢旋转半圈再收回')
    assert.deepEqual(steps.map((c) => c.verb), ['open', 'turn', 'fold'])
    assert.deepEqual(steps.map((c) => c.rate), [1, 0.43, 1])
    assert.equal(steps[1].degrees, 180)
  }
  assert.deepEqual(l.parse('旋转90度后停下').map((c) => c.verb), ['spin', 'stop'])
  assert.equal(l.parse('半秒后停下')[0].wait, 0.5)
  assert.equal(l.parse('请再慢一点')[0].verb, 'slower')
  assert.deepEqual(l.parse('不要先展开再旋转'), [])
  assert.deepEqual(l.parse('先展开再转账'), [])
})
test('learned actions accept modifiers without shadowing controls or swallowing unknown clauses', () => {
  const l = new Language()
  const say = (text) => l.parse(text, ['开花', '停止', '动作 1', '继续', '保持'])
  const [spin, take] = say('先顺时针旋转180度再慢慢开花两次')
  assert.equal(spin.degrees, 180)
  assert.deepEqual([take.verb, take.takeName, take.rate, take.repeat], ['take', '开花', 0.43, 2])
  assert.equal(say('反过来开花')[0].reverse, true)
  assert.equal(say('做动作1')[0].takeName, '动作 1')
  assert.equal(say('停止')[0].verb, 'stop')
  assert.equal(say('继续')[0].verb, 'resume')
  assert.equal(say('保持')[0].verb, 'hold')
  assert.equal(say('重复三次')[0].repeat, 3)
  assert.equal(say('慢慢，开花两次')[0].rate, 0.43)
  assert.deepEqual(say('不要，开花两次'), [])
  assert.deepEqual(say('一边开花一边展开'), [])
  assert.equal(l.parse('慢慢挥手再见两次', ['挥手再见'])[0].takeName, '挥手再见')
  assert.deepEqual(say('别慢慢开花'), [])
  assert.deepEqual(say('一边旋转一边尚未学会'), [])
})
test('gesture takes are bounded, interpolated and reversible', () => {
  const c = new Composer(),
    b = new Rig(joints)
  const p = b.snapshot()
  c.push(p)
  c.record('motion', p)
  for (let i = 0; i < 200; i++) c.tick(0.101, () => ({ ...p, zoom: 1.4 }), 1)
  const t = c.finish()
  assert.equal(t.frames.length, 120)
  c.play(t)
  assert.equal(c.tick(0.05, () => p, 1).zoom, 1.2)
  assert.deepEqual(c.undo(), p)
})
test('idle time never runs the demo playlist; explicit invitations still accept input', () => {
  const e = new Events(),
    seen = new Set()
  for (let i = 0; i < 1000; i++) e.update(0.1, false, true, true, true, 0.7)
  assert.equal(e.name, undefined)
  for (let i = 0; i < 5100; i++) {
    e.update(0.1, true, true, true, true, 0.7)
    if (e.name) seen.add(e.name)
  }
  assert.equal(seen.size, 0)
  assert.equal(e.serial, 0)
  e.start('邀请')
  e.elapsed = 6
  for (const key of e.target) e.touch(key)
  assert.equal(e.cycle, 1)
})
