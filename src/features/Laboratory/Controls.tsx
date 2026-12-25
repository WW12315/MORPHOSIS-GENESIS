import type { PropsWithChildren } from 'react'
import { useBridge } from '../../app/hooks'
import type { LabAction } from '../../bridge/workbench'
import type { Tool } from '../../runtime/types'
import { commands, instruments, tools } from '../../runtime/input'
import styles from './Laboratory.module.css'

export function Group({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <div className={styles.block}>
      <small>{title}</small>
      <div className={styles.buttons}>{children}</div>
    </div>
  )
}
export function Copy({ children }: PropsWithChildren) {
  return <p className={styles.copy}>{children}</p>
}

type ActionProps = PropsWithChildren<{ action: LabAction; index?: number; pressed?: boolean; label?: string }>
export function Action({ action, index, pressed, label, children }: ActionProps) {
  const { lab } = useBridge()
  return (
    <button
      type="button"
      data-act={index === undefined ? action : `${action}:${index}`}
      aria-pressed={pressed}
      aria-label={label}
      onClick={() => lab.commands?.action(action, index)}
    >
      {children}
    </button>
  )
}
export function Options({
  action,
  items,
  value,
}: {
  action: LabAction
  items: readonly string[]
  value?: string
}) {
  return items.map((item, index) => (
    <Action
      key={item}
      action={action}
      index={index}
      pressed={value !== undefined ? value === item : undefined}
    >
      {item}
    </Action>
  ))
}
export function Tools({ items, current }: { items: Tool[]; current: Tool }) {
  return (
    <Group title="交互方式">
      {items.map((name) => (
        <Action key={name} action="tool" index={tools.indexOf(name)} pressed={current === name}>
          {instruments[name]}
        </Action>
      ))}
    </Group>
  )
}
export function Examples({ items }: { items: (typeof commands)[number][] }) {
  return items.map((text) => (
    <Action key={text} action="say" index={commands.indexOf(text)}>
      {text}
    </Action>
  ))
}
