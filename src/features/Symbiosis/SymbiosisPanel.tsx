import styles from './Symbiosis.module.css'
import { memo, useLayoutEffect, useRef } from 'react'
import { useBond } from '../../app/hooks'
import { BeatPad } from './BeatPad'
import { BondButton, Glyph, Memory } from './Memory'

const tabs = [
  ['teach', '教它'],
  ['game', '合奏'],
  ['memory', '记忆'],
] as const
export const SymbiosisPanel = memo(function SymbiosisPanel() {
  const open = useBond((s) => s.open)
  const tab = useBond((s) => s.tab)
  const title = useBond((s) => s.title)
  const description = useBond((s) => s.description)
  const content = useBond((s) => s.content)
  const status = useBond((s) => s.status)
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0
  }, [content])
  return (
    <section id="symbiosis" ref={root} hidden={!open} aria-label="共生与学习" data-tab={tab}>
      <div className="row bond-head">
        <div className="eyebrow">
          <span className="index-bars" />
          NØA / SYMBIOSIS
        </div>
        <BondButton action="close" className="icon" label="关闭共生">
          <svg>
            <use href="#exit" />
          </svg>
        </BondButton>
      </div>
      <nav className={styles.tabs} aria-label="共生方式">
        {tabs.map(([id, name]) => (
          <BondButton key={id} action={id} selected={tab === id}>
            {name}
          </BondButton>
        ))}
      </nav>
      <div className="bond-copy" aria-live="polite">
        <h2 id="bondTitle">{title}</h2>
        <p id="bondText">{description}</p>
      </div>
      <div id="bondBody">
        {open && (
          <>
            {content.pad && <BeatPad />}
            {content.library && <Memory library={content.library} />}
            {content.preview && (
              <BondButton action="preview" className={styles.preview}>
                <Glyph motion={content.preview} />
                再演一遍
              </BondButton>
            )}
            {content.rows.map((row, i) => (
              <div className={styles.actions} key={i}>
                {row.map(({ action, text, tone }) => (
                  <BondButton key={action} action={action} className={tone ? styles[tone] : undefined}>
                    {text}
                  </BondButton>
                ))}
              </div>
            ))}
          </>
        )}
      </div>
      <p id="bondStatus" role="status">
        {status}
      </p>
    </section>
  )
})
