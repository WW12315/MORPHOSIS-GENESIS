import test from 'node:test'
import assert from 'node:assert/strict'
import { attenuate, chapters, clamp, ease, initialFrame, Memory, phaseIndex, Spring } from '../src/state.ts'

test('five-stage model remains ordered and bounds invalid positions', () => {
  assert.equal(chapters.length, 5)
  assert.deepEqual(
    chapters.map((stage) => stage.en),
    ['Dormant', 'Sensing', 'Awakening', 'Evolution', 'Breach'],
  )
  assert.equal(phaseIndex(-40), 0)
  assert.equal(phaseIndex(3.62), 4)
})

test('spring settles at its target independently of frame subdivision', () => {
  const spring = new Spring(1.7)
  spring.goal = -0.42
  for (let i = 0; i < 80; i++) spring.update(1 / 40)
  assert.ok(Math.abs(spring.x + 0.42) < 0.00002)
  assert.ok(Math.abs(spring.v) < 0.0001)
})

test('damped input approaches the requested state without overshoot', () => {
  let actual = 0
  for (let i = 0; i < 50; i++) actual = attenuate(actual, 1, 9, 1 / 60)
  assert.ok(actual > 0.99 && actual < 1)
  assert.equal(clamp(2), 1)
  assert.equal(clamp(-2), 0)
  assert.ok(Math.abs(ease(0.5) - 0.5) < 1e-12)
})

test('only direct, saved contacts are replay candidates', () => {
  const m = new Memory()
  m.move(0.2, 0.3, 0.02, 2)
  assert.deepEqual(m.echo(), [])
  for (let i = 0; i < 7; i++) m.touch(i / 7, 0.4 + i * 0.025, i * 0.34)
  const trace = m.echo()
  assert.equal(trace.length, 5)
  assert.equal(trace[0].x, 2 / 7)
  assert.equal(trace.at(-1).x, 6 / 7)
  assert.ok(trace.every((item) => item.delay === 0 || (item.delay >= 0.19 && item.delay <= 0.95)))
  assert.ok(m.trust > 0.95 && m.trust <= 1)
})
