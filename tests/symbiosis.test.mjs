import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Strand } from '../src/scene/strand.ts'
import { BehaviorController, Memory } from '../src/state.ts'
import { Life } from '../src/symbiosis/life.ts'
import { analyze, fundamental, Phrase } from '../src/symbiosis/features.ts'
import { emptyArchive, validate, forget } from '../src/symbiosis/memory.ts'
import {
  pathAt,
  recognize,
  resample,
  rhythmDistance,
  sequence,
  taps,
  teach,
  soundDistance,
} from '../src/symbiosis/learning.ts'
const circle = () =>
  resample(
    Array.from({ length: 97 }, (_, i) => ({
      x: 155 + 80 * Math.cos((i * Math.PI) / 48),
      y: 375 + 80 * Math.sin((i * Math.PI) / 48),
      t: i / 70,
    })),
  )
const tone = (hz, rate = 48000) =>
  Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin((i * 2 * Math.PI * hz) / rate))
const cue = taps([5, 5.325])
const open = { kind: 'open' }
test('trajectory sampling preserves corners, endpoints and the pause of a demonstration', () => {
  const draw = circle()
  assert.equal(draw.kind, 'draw')
  assert.equal(draw.points.length, 64)
  assert.equal(draw.duration, 96 / 70)
  const start = pathAt(draw.points, 0),
    mid = pathAt(draw.points, 0.5),
    end = pathAt(draw.points, 1)
  assert(Math.abs(start.x - 1) < 1e-6 && Math.abs(mid.x + 1) < 0.01 && Math.abs(end.x - 1) < 0.01)
  const paused = resample([
    { x: 0, y: 0, t: 1 },
    { x: 100, y: 30, t: 1.2 },
    { x: 100, y: 30, t: 2.3 },
    { x: 200, y: 0, t: 2.45 },
  ])
  assert(Math.abs(pathAt(paused.points, 0.5).x) < 0.01)
  assert.equal(
    resample([
      { x: 1, y: 1, t: 0 },
      { x: 3, y: 2, t: 1 },
      { x: 2, y: 5, t: 1.5 },
    ]),
    null,
  )
})
test('one signal, two independent memories, opposite outcomes across serialization', () => {
  let a = emptyArchive(),
    b = emptyArchive()
  teach(a, cue, circle())
  teach(b, cue, open)
  a = validate(JSON.parse(JSON.stringify(a)))
  b = validate(JSON.parse(JSON.stringify(b)))
  const similar = taps([7, 7.334])
  assert.equal(recognize(similar, a.words).word.action.kind, 'draw')
  assert.equal(recognize(similar, b.words).word.action.kind, 'open')
  for (const stranger of [taps([0, 0.8]), taps([0, 0.32, 0.64]), taps([0])])
    assert.equal(recognize(stranger, a.words).word, null)
})
test('matching rejects ambiguous inputs; explicit correction does not create another word', () => {
  const data = emptyArchive()
  const word = teach(data, cue, open)
  teach(data, taps([0, 0.334]), { kind: 'turn' }, word.id)
  assert.equal(data.words.length, 1)
  assert.equal(recognize(cue, data.words).word.action.kind, 'turn')
  assert.equal(data.words[0].samples.length, 2)
  const clash = recognize(cue, [word, { ...word, id: 9 }])
  assert(clash.ambiguous)
  assert.equal(clash.word, null)
  for (let i = 0; i < 10; i++) teach(data, cue, open, word.id)
  assert.equal(data.words[0].samples.length, 6)
})
test('a pair is ordered, may have an independent meaning, and is invalidated on forget', () => {
  const data = emptyArchive()
  teach(data, cue, open)
  teach(data, taps([0, 0.3, 0.55]), { kind: 'turn' })
  data.pairs = [{ a: 1, b: 2 }]
  assert.deepEqual(sequence(data, 1, 2), [open, { kind: 'turn' }])
  assert.deepEqual(sequence(data, 2, 1), [])
  data.pairs[0].action = circle()
  assert.equal(sequence(validate(data), 1, 2)[0].kind, 'draw')
  assert.equal(data.words[0].action.kind, 'open')
  forget(data, 1)
  assert.equal(data.words.length, 1)
  assert.equal(data.pairs.length, 0)
})
test('memory rejects malformed, oversized and nonfinite data and drops extra fields', () => {
  const a = emptyArchive()
  teach(a, cue, circle())
  const snapshot = JSON.stringify(a)
  for (const mut of [
    (x) => (x.version = 9),
    (x) => (x.words[0].action.points[5].t = -2),
    (x) => (x.words[0].action.points[1].x = NaN),
    (x) => x.words.push(x.words[0]),
    (x) => (x.words[0].samples[0].beats = [1]),
    (x) => (x.words[0].samples[0].frames = [[1]]),
    (x) => (x.pairs = [{ a: 1, b: 73 }]),
    (x) => (x.relation.trust = 2),
    (x) => (x.words = new Array(40).fill({})),
  ]) {
    const y = structuredClone(a)
    mut(y)
    assert.throws(() => validate(y))
  }
  const obj = validate({ ...a, rawAudio: [1, 2] })
  assert.equal(obj.rawAudio, undefined)
  assert.equal(snapshot, JSON.stringify(a))
})
test('YIN distinguishes pitch at different sample rates and silence; FFT bins mapped to eight bands', () => {
  for (const rate of [44100, 48000])
    for (const hz of [110, 220, 440, 660])
      assert(Math.abs(fundamental(tone(hz, rate), rate) - hz) < hz * 0.013)
  assert.equal(fundamental(new Float32Array(2048), 48000), 0)
  const bins = new Float32Array(1024).fill(-110)
  bins[43] = -18
  const out = analyze(tone(440), bins, 48000, 1)
  assert(out.bands[5] > 0.8 && out.bands[0] === 0)
  assert(out.level > 0.2)
})
function voice(hz, b, steps) {
  const phrase = new Phrase()
  let cue
  for (let i = 0; i < steps + 26; i++) {
    const loud = i < steps
    const frame = {
      level: loud ? 0.18 : 0,
      pitch: loud ? hz : 0,
      bands: Array.from({ length: 8 }, (_, k) => (k === b && loud ? 0.8 : 0)),
      time: i * 0.036,
    }
    cue = phrase.sample(frame) ?? cue
  }
  return cue
}
test('voice DTW tolerates timing changes but rejects a different spectral/pitch pattern', () => {
  const data = emptyArchive(),
    a = voice(220, 2, 12),
    b = voice(228, 2, 15),
    c = voice(660, 6, 13)
  teach(data, a, open)
  assert.deepEqual(validate(data).words[0].samples[0], a)
  assert(soundDistance(a.frames, b.frames) < soundDistance(a.frames, c.frames))
  assert.equal(recognize(b, data.words).word.id, 1)
  assert.equal(recognize(c, data.words).word, null)
  assert.equal(recognize(cue, data.words).word, null)
  assert(a.frames.every((row) => row.length === 10))
  assert(!JSON.stringify(data).includes('samplesBuffer'))
})
test('silence is not a cue, two acoustic onsets stay in one phrase and timing errors are measurable', () => {
  const phrase = new Phrase()
  let result
  for (let i = 0; i < 52; i++) {
    const on = [8, 9, 18, 19].includes(i)
    const cue = phrase.sample({
      level: on ? 0.2 : 0.001,
      pitch: 0,
      bands: new Array(8).fill(on ? 0.6 : 0),
      time: i * 0.036,
    })
    if (cue) {
      assert(!result)
      result = cue
    }
  }
  assert.equal(result.beats.length, 2)
  assert(Math.abs(result.beats[1] - 0.36) < 1e-6)
  assert(rhythmDistance([0, 0.4, 0.95], [0, 0.41, 0.98]) < 0.1)
  assert(rhythmDistance([0, 0.4, 0.95], [0, 0.92, 1.12]) > 0.36)
})
test('independent drives habituate, recover during sleep and require intentional reciprocal contacts', () => {
  const life = new Life(emptyArchive().relation)
  life.perceive(0.6, false)
  const first = life.arousal
  for (let i = 0; i < 7; i++) {
    life.arousal = 0.26
    life.perceive(0.6, false)
  }
  assert(life.arousal < first)
  life.fatigue = 0.8
  life.energy = 0.21
  life.update(3, 'sleep', false, 0, 0)
  assert(life.energy > 0.35 && life.fatigue < 0.7)
  const tip = new Life(emptyArchive().relation)
  tip.fear = life.fear
  for (let i = 0; i < 9; i++) {
    life.touch(false)
    tip.touch(true)
  }
  assert.equal(life.trust, tip.trust)
  assert.equal(life.relation.contacts, 9)
  assert(life.approaches)
  assert(new Life(validate({ ...emptyArchive(), relation: life.relation }).relation).approaches)
})
test('long-running utility decisions include different motifs and are bounded; no toys in core mode', () => {
  const seen = new Set()
  for (const phase of [0, 2]) {
    const life = new Life(emptyArchive().relation),
      controller = new BehaviorController(() => 0.5),
      memory = new Memory()
    for (let i = 0; i < 20 * 600; i++) {
      life.update(0.05, controller.state, i % 900 < 620, 0, 0)
      const p = controller.update(0.05, {
        phase,
        life,
        memory,
        remembered: true,
        enabled: true,
        idleTime: i / 20,
        hasTarget: i % 900 < 620,
        lookX: 0.2,
        lookY: 0.2,
      })
      if (phase === 2) assert(p.toy === 0 && !p.inviting && p.reach === 0)
      seen.add(controller.state)
      for (const d of [
        'curiosity',
        'arousal',
        'energy',
        'fear',
        'attention',
        'socialDrive',
        'fatigue',
        'trust',
        'familiarity',
      ])
        assert(life[d] >= 0 && life[d] <= 1)
    }
  }
  for (const state of ['play', 'sleep', 'recall', 'stretch', 'invite', 'probe', 'introspect'])
    assert(seen.has(state), state)
})
test('Verlet centreline has inertia but retains both anchors, including zero length, jumps and reset', () => {
  for (const rate of [15, 60, 144]) {
    const strand = new Strand(60),
      begin = new Vector3(),
      end = new Vector3(1, 0.35, 2),
      normal = new Vector3()
    strand.update(begin, end, 1 / rate, 0)
    const old = strand.points[30].clone()
    end.x += 0.43
    strand.update(begin, end, 1 / rate, 0)
    assert(strand.points[30].x - old.x < 0.215)
    for (let i = 0; i < 160; i++) {
      end.set(Math.sin(i * 0.12) * 3, Math.cos(i * 0.5), i % 20 === 0 ? 0 : 2)
      strand.update(begin, end, i === 70 ? 0.65 : 1 / rate, i / rate)
      assert(strand.points[0].equals(begin))
      assert(strand.points.at(-1).equals(end))
      for (let k = 0; k <= 60; k++) {
        assert(strand.points[k].length() < 7)
        assert(Math.abs(strand.tangent(k, normal).length() - 1) < 1e-6)
      }
    }
    strand.reset()
    strand.update(begin, begin, 0.016, 2)
    assert(strand.points.every((p) => p.equals(begin)))
  }
})
