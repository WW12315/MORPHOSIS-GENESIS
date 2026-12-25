import { memo, useLayoutEffect, useRef } from 'react'
import { useBridge, useLab } from '../../app/hooks'
import { instrumentHint, labels, sections, tabs } from '../../runtime/input'
import { VoiceControl } from '../VoiceControl/VoiceControl'
import { Embodiment } from './Embodiment'
import { Adaptation } from './Adaptation'
import { Genesis } from './Genesis'
import styles from './Laboratory.module.css'

const domains = [Embodiment, Adaptation, Genesis]
function Meter() {
  const text = useLab((s) => s.meter)
  return (
    <div id="labMeter" className={styles.meter}>
      {text}
    </div>
  )
}
function Pages({ section, page }: { section: number; page: number }) {
  const controls = useLab((s) => s.controls)
  const Domain = domains[section]
  if (!controls) return null
  return (
    <>
      <div className={styles.body} id="labBody">
        <Domain c={controls} page={page} />
      </div>
      <p className={styles.hint} id="labHint">
        {controls.other ? '辅助观察窗 · 主窗口控制时间和档案' : instrumentHint[controls.tool]}
      </p>
    </>
  )
}
export const Laboratory = memo(function Laboratory() {
  const { lab } = useBridge()
  const open = useLab((s) => s.open)
  const section = useLab((s) => s.section)
  const page = useLab((s) => s.page)
  const overArt = useLab((s) => s.overArt)
  const file = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    lab.pickFile = () => file.current?.click()
    return () => {
      lab.pickFile = undefined
    }
  }, [lab])
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0
  }, [section, page])
  return (
    <section
      id="workbench"
      ref={root}
      className={overArt ? 'over-art' : ''}
      hidden={!open}
      aria-label="深度实验"
    >
      <div className="row bond-head">
        <div className="eyebrow">
          <span className="index-bars" />
          <span id="labVersion">深度实验 / {labels[section]}</span>
        </div>
        <button id="labClose" aria-label="收起深度实验" onClick={() => lab.commands?.action('close')}>
          <svg>
            <use href="#exit" />
          </svg>
        </button>
      </div>
      <nav id="labSections" className={styles.sections} aria-label="实验领域">
        {sections.map((name, i) => (
          <button
            key={name}
            data-act={`v:${i}`}
            aria-pressed={section === i}
            onClick={() => lab.navigate(i, 0)}
          >
            {name}
          </button>
        ))}
      </nav>
      <nav id="labItems" className={styles.tabs} aria-label="实验内容">
        {tabs[section].map((name, i) => (
          <button
            key={name}
            data-act={`p:${i}`}
            aria-pressed={page === i}
            onClick={() => lab.navigate(section, i)}
          >
            {name}
          </button>
        ))}
      </nav>
      {open && <Pages section={section} page={page} />}
      <Meter />
      <VoiceControl />
      <input
        type="file"
        hidden
        ref={file}
        id="exchangeFile"
        accept=".noa,.json,.guest,.object,application/json"
        onChange={(e) => {
          const selected = e.currentTarget.files?.[0]
          if (selected) lab.commands?.read(selected)
          e.currentTarget.value = ''
        }}
      />
    </section>
  )
})
