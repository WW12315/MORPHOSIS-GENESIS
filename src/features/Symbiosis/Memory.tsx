import styles from './Symbiosis.module.css'
import { type PropsWithChildren, useRef } from 'react'
import { useBridge } from '../../app/hooks'
import { label, type Motion } from '../../symbiosis/learning'
import type { BondAction, Library } from '../../symbiosis/panel'

export function BondButton({
  action,
  id,
  children,
  className,
  selected,
  label,
}: PropsWithChildren<{
  action: BondAction
  id?: number
  className?: string
  selected?: boolean
  label?: string
}>) {
  const { bond } = useBridge()
  return (
    <button
      type="button"
      className={className}
      data-do={action}
      data-id={id}
      aria-label={label}
      aria-pressed={selected}
      onClick={() => bond.command?.(action, id ?? 0)}
    >
      {children}
      {className === styles.primary && (
        <svg>
          <use href="#arr" />
        </svg>
      )}
    </button>
  )
}

export function Glyph({ motion: m }: { motion: Motion }) {
  const d =
    m.kind === 'draw'
      ? m.points
          .map(({ x, y }, i) => `${i ? 'L' : 'M'}${(22 + x * 17).toFixed(1)} ${(22 + y * 17).toFixed(1)}`)
          .join(' ')
      : m.kind === 'open'
        ? 'M18 6C-2 15 3 33 18 38 M26 6C46 15 41 33 26 38 M10 22H34 M15 17L10 22L15 27 M29 17L34 22L29 27'
        : m.kind === 'turn'
          ? 'M37 13A18 18 0 1 0 39 27 M28 12L38 15L38 4'
          : 'M18 9Q6 22 18 35 M26 9Q38 22 26 35 M4 22H19L13 16 M40 22H25L31 28'
  return (
    <svg className={styles.glyph} viewBox="0 0 44 44" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
function Lens() {
  return (
    <svg className={styles.lens} viewBox="0 0 90 90" aria-hidden="true">
      <defs>
        <radialGradient id="bead" cx="33%" cy="30%" r="75%">
          <stop stopColor="#fff" />
          <stop offset=".24" stopColor="#858884" />
          <stop offset=".36" stopColor="#242828" />
          <stop offset=".54" stopColor="#f7f7f7" />
          <stop offset=".68" stopColor="#c3c6c4" />
          <stop offset=".76" stopColor="#141717" />
          <stop offset=".98" stopColor="#e8e9e7" />
        </radialGradient>
      </defs>
      <circle cx="45" cy="45" r="38" fill="url(#bead)" />
      <circle cx="64" cy="51" r="3" fill="#ee4829" />
      <circle cx="29" cy="29" r="9" fill="#fff" opacity=".75" />
    </svg>
  )
}
export function Memory({ library }: { library: Library }) {
  const { bond } = useBridge()
  const input = useRef<HTMLInputElement>(null)
  const { words, pairs, selecting } = library
  return (
    <>
      <div id="words">
        {words.map(({ id, action, caption }) => (
          <div className={styles.wordRow} key={id}>
            <BondButton action={selecting ? 'select' : 'replay'} id={id} className={styles.wordPlay}>
              <Glyph motion={action} />
              <span>
                <strong>信号 {label(id)}</strong>
                <small>{caption}</small>
              </span>
            </BondButton>
            {selecting ? (
              <BondButton action="select" id={id}>
                选择
              </BondButton>
            ) : (
              <>
                <BondButton action="edit" id={id}>
                  改教
                </BondButton>
                <BondButton action="remove" id={id}>
                  遗忘
                </BondButton>
              </>
            )}
          </div>
        ))}
        {!selecting &&
          pairs.map(({ a, b, caption }, i) => (
            <div className={styles.wordRow} key={`${a}:${b}`}>
              <BondButton action="pairplay" id={i} className={styles.wordPlay}>
                <span>
                  组合 {label(a)} → {label(b)}
                  <small>{caption}</small>
                </span>
              </BondButton>
              <BondButton action="unpair" id={i}>
                解除
              </BondButton>
            </div>
          ))}
      </div>
      {!selecting && words.length > 0 && (
        <BondButton action="compose" className={styles.compose}>
          ＋ 组合信号
        </BondButton>
      )}
      <div className={styles.memoryActions}>
        {selecting ? (
          <BondButton action="memory">取消组合</BondButton>
        ) : (
          <>
            <BondButton action="export" className={styles.exportButton}>
              <Lens />
              导出核心
            </BondButton>
            <button data-do="import" onClick={() => input.current?.click()}>
              导入
            </button>
            <BondButton action="clear">清除全部</BondButton>
          </>
        )}
      </div>
      <input
        type="file"
        ref={input}
        hidden
        id="importMind"
        accept=".noa,.json,application/json"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          if (file) bond.read?.(file)
          e.currentTarget.value = ''
        }}
      />
    </>
  )
}
