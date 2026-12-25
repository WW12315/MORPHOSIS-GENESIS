import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Load the actual TSX and CSS Modules with the project's Vite transform, without
// a listening port, WebGL, storage access or a microphone.
const vite = await createServer({
  cacheDir: 'node_modules/.vite-interface-test',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const load = (path) => vite.ssrLoadModule('/src/' + path)
const [
  { ExperienceBridge },
  { BridgeContext },
  { LabActions },
  { blank },
  { tabs, tools },
  { Embodiment },
  { Adaptation },
  { Genesis },
  { Memory },
  { BootScreen },
  { VoiceControl },
] = await Promise.all(
  [
    'bridge/experience.ts',
    'app/hooks.ts',
    'runtime/labActions.ts',
    'runtime/profile.ts',
    'runtime/input.ts',
    'features/Laboratory/Embodiment.tsx',
    'features/Laboratory/Adaptation.tsx',
    'features/Laboratory/Genesis.tsx',
    'features/Symbiosis/Memory.tsx',
    'features/BootScreen/BootScreen.tsx',
    'features/VoiceControl/VoiceControl.tsx',
  ].map(load),
)
const markup = (bridge, Component, props = {}) =>
  renderToStaticMarkup(h(BridgeContext, { value: bridge }, h(Component, props)))
function controls(profile = blank(135)) {
  return {
    profile,
    tool: 'hand',
    pins: 1,
    form: '原生',
    variant: '忠实',
    organ: '全身',
    frozen: false,
    ghosts: false,
    pos: 3,
    limit: 3,
    recording: false,
    hold: false,
    linked: false,
    shadow: false,
    door: false,
    words: [1],
    other: false,
  }
}

test('new sessions are isolated and begin behind the boot screen with both audio paths off', () => {
  const a = new ExperienceBridge(),
    b = new ExperienceBridge()
  a.lab.show(true)
  a.stage.setState({ ready: true })
  a.bond.show(true)
  assert.equal(b.lab.open || b.bond.open || b.stage.getState().ready, false)
  assert.equal(b.lab.store.getState().voice || b.bond.store.getState().listening, false)
  assert.match(markup(b, BootScreen), /正在唤醒 NØA/)
  assert.match(markup(b, VoiceControl), /id="transcription"[^>]*hidden/)
})

test('voice permission needs an open panel and one explicit confirmation per start', () => {
  const { lab } = new ExperienceBridge()
  let starts = 0
  const runtime = {
    ui: lab,
    world: { state: {} },
    hooks: { available: () => true },
    speech: {
      active: false,
      start: () => {
        starts++
      },
    },
  }
  const actions = new LabActions(runtime)
  lab.commands = { action: (key, index) => actions.action(key, index), startSpeech: runtime.speech.start }
  lab.confirmConsent(true)
  lab.show(true)
  lab.commands.action('voice')
  lab.confirmConsent(false)
  lab.commands.action('voice')
  lab.show(false)
  lab.confirmConsent(true)
  assert.equal(starts, 0)
  lab.show(true)
  lab.commands.action('voice')
  lab.confirmConsent(true)
  lab.confirmConsent(true)
  assert.equal(starts, 1)
})

test('lab model detaches editable profile fields and does not expose motion samples', () => {
  const { lab } = new ExperienceBridge()
  const p = blank(135)
  p.takes.push({ name: '晨光', frames: [{}, {}], period: 0.25 })
  p.rules.push({ name: '靠近', enabled: true })
  p.bindings.push({ id: 1, take: '晨光' })
  lab.render(controls(p))
  assert.equal(lab.store.getState().controls, undefined)
  lab.show(true)
  lab.render(controls(p))
  const before = lab.store.getState().controls
  p.takes[0].name = '微光'
  p.rules[0].enabled = false
  p.bindings.length = 0
  p.traits.experience++
  lab.render(controls(p))
  const after = lab.store.getState().controls
  assert.deepEqual(before.takes, [{ name: '晨光', duration: '0.5s' }])
  assert.equal(before.rules[0].enabled, true)
  assert.deepEqual(before.bindings, [1])
  assert.equal(before.traits.experience + 1, after.traits.experience)
  assert.equal(after.takes[0].name, '微光')
  assert.deepEqual(after.bindings, [])
  assert.equal('wear' in after || 'profile' in after, false)
})

test('unchanged meter values do not notify subscribers and timeline changes preserve other selectors', () => {
  const { lab } = new ExperienceBridge()
  lab.show(true)
  lab.render(controls())
  const c = lab.store.getState().controls
  let writes = 0
  const unsub = lab.store.subscribe(() => writes++)
  for (let n = 0; n < 100; n++) {
    lab.meter('100%', false)
    lab.timeline({ pos: 2, limit: 3, frozen: true })
  }
  unsub()
  assert.equal(writes, 2)
  assert.equal(lab.store.getState().controls, c)
  assert.equal(lab.store.getState().timeline.frozen, true)
})

test('twelve React pages render their real actions, all tools, and escape user-provided labels', () => {
  const bridge = new ExperienceBridge()
  const p = blank(135)
  p.takes.push({ name: '<img src=x>', frames: [{}], period: 0.1 })
  p.rules.push({ name: '<script>bad()</script>', enabled: true })
  bridge.lab.show(true)
  bridge.lab.render({ ...controls(p), gift: 15, peer: '传递' })
  const c = bridge.lab.store.getState().controls
  const pages = [Embodiment, Adaptation, Genesis].flatMap((component, i) =>
    tabs[i].map((_, page) => markup(bridge, component, { c, page })),
  )
  const actions = [
    'form:0',
    'organ:0',
    'take:0',
    'event:0',
    'demo',
    'circle',
    'rule:0',
    'freeze',
    'grow:0',
    'pair:0',
    'export:0',
    'backup',
  ]
  assert.equal(pages.length, 12)
  actions.forEach((action, i) => assert.ok(pages[i].includes(`data-act="${action}"`), action))
  const html = pages.join('')
  tools.forEach((_, i) => assert.ok(html.includes(`data-act="tool:${i}"`)))
  assert.match(pages[2], /&lt;img src=x&gt;/)
  assert.match(pages[6], /&lt;script&gt;/)
  assert.match(pages[7], /id="scrub"/)
})

test('symbiosis publishes replay and composition rows without raw acoustic data or per-frame store writes', () => {
  const bridge = new ExperienceBridge(),
    { bond } = bridge
  bond.show(true)
  const data = {
    words: [{ id: 1, samples: [{ kind: 'sound', frames: [[1234]] }], action: { kind: 'turn' } }],
    pairs: [{ a: 1, b: 1 }],
  }
  bond.memory(data, false)
  const library = bond.store.getState().content.library
  assert.equal('samples' in library.words[0], false)
  const html = markup(bridge, Memory, { library })
  assert.match(html, /data-do="replay"/)
  assert.match(html, /data-do="pairplay"/)
  assert.match(html, /data-do="compose"/)
  bond.memory(data, false, [1])
  assert.match(markup(bridge, Memory, { library: bond.store.getState().content.library }), /data-do="select"/)
  bond.signal('教它', '敲击')
  bond.pulse(2)
  const state = bond.store.getState()
  let paints = 0
  bond.paint = (_, count) => {
    assert.equal(count, 2)
    paints++
  }
  for (let i = 0; i < 10; i++) bond.animate(0.016, new Float32Array(8))
  assert.equal(paints, 5)
  assert.equal(state, bond.store.getState())
})
