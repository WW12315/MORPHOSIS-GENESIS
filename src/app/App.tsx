import { memo, useRef, useState } from 'react'
import { ExperienceBridge } from '../bridge/experience'
import { BootScreen } from '../features/BootScreen/BootScreen'
import { Laboratory } from '../features/Laboratory/Laboratory'
import { SymbiosisPanel } from '../features/Symbiosis/SymbiosisPanel'
import { Settings, Snapshot } from '../features/Settings/Settings'
import { Header } from '../features/Stage/Header'
import { QuickInput } from '../features/Symbiosis/QuickInput'
import { SymbiosisDock, GenesisFooter } from '../features/Symbiosis/SymbiosisDock'
import { Identity } from '../features/Stage/Chapters'
import { Observation } from '../features/Stage/Observation'
import { BridgeContext, useBond, useBridge, useLab, useStage } from './hooks'
import { useEngine } from './useEngine'

function Message() {
  const message = useStage((s) => s.message)
  return (
    <div id="message" className={message ? 'active' : ''} role="status" aria-live="polite">
      {message}
    </div>
  )
}
const Chrome = memo(function Chrome() {
  const clean = useStage((s) => s.clean)
  return (
    <div id="chrome" inert={clean}>
      <Header />
      <Identity />
      <SymbiosisPanel />
      <Laboratory />
      <Observation />
      <SymbiosisDock />
      <QuickInput />
      <GenesisFooter />
    </div>
  )
})
const trail = Array.from('MORPHOSIS', (char, i) => (
  <span className="cell" style={{ opacity: 0 }} key={i}>
    {char}
  </span>
))
function Stage() {
  const bridge = useBridge()
  const root = useRef<HTMLElement>(null)
  const canvas = useEngine(root)
  const ready = useStage((s) => s.ready)
  const phase = useStage((s) => s.phase)
  const behavior = useStage((s) => s.behavior)
  const clean = useStage((s) => s.clean)
  const echo = useStage((s) => s.echo)
  const fallback = useStage((s) => s.fallback)
  const inspect = useStage((s) => s.disassembled && !s.fallback)
  const lab = useLab((s) => s.open)
  const tool = useLab((s) => s.tool)
  const bonding = useBond((s) => s.open)
  const teaching = useBond((s) => s.open && s.tab === 'teach')
  const dock = useLab((s) => s.dock)
  const classes = [
    dock && 'docking',
    clean && 'plain',
    echo && 'echo',
    inspect && 'anatomy',
    lab && 'laboratory',
    bonding && 'bonding',
  ]
  return (
    <main
      id="experience"
      ref={root}
      data-phase={phase}
      data-behavior={behavior}
      className={classes.filter(Boolean).join(' ')}
      inert={!ready}
      aria-busy={!ready || undefined}
    >
      <canvas
        id="world"
        key={fallback ? 'still' : '3d'}
        ref={canvas}
        data-tool={fallback ? undefined : tool}
        className={teaching ? 'teaching' : ''}
        aria-label={fallback ? 'NØA · 拖动平移，滚轮缩放' : 'NØA · 拖动旋转，滚轮缩放，单击触碰'}
      />
      <div id="trail" aria-hidden="true">
        {trail}
      </div>
      <Chrome />
      <button
        id="restore"
        className="round"
        aria-label="显示界面"
        hidden={!clean}
        onClick={() => bridge.commands?.clean(false)}
      >
        <svg>
          <use href="#contract" />
        </svg>
      </button>
      <Message />
      <div id="flash" aria-hidden="true" />
    </main>
  )
}
export function App() {
  const [bridge] = useState(() => new ExperienceBridge())
  return (
    <BridgeContext value={bridge}>
      <BootScreen />
      <Stage />
      <Settings />
      <Snapshot />
    </BridgeContext>
  )
}
