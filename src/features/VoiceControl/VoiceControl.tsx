import { useLayoutEffect, useRef } from 'react'
import { useBridge, useLab } from '../../app/hooks'
import { Action } from '../Laboratory/Controls'
import styles from '../Laboratory/Laboratory.module.css'

export function VoiceControl() {
  const { lab } = useBridge()
  const open = useLab((s) => s.open)
  const status = useLab((s) => s.status)
  const voice = useLab((s) => s.voice)
  const consent = useLab((s) => s.consent)
  const focusRequest = useLab((s) => s.focusRequest)
  const field = useRef<HTMLInputElement>(null)
  const prompt = useRef<HTMLDivElement>(null)
  const lastFocus = useRef(0)
  const composing = useRef(false)
  useLayoutEffect(() => {
    if (!open) field.current?.blur()
    else if (lastFocus.current !== focusRequest) field.current?.focus()
    lastFocus.current = focusRequest
  }, [focusRequest, open])
  useLayoutEffect(() => {
    if (consent) prompt.current?.scrollIntoView({ block: 'nearest' })
  }, [consent])
  return (
    <>
      <form
        id="labCommand"
        className={styles.command}
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          const text = field.current?.value.trim()
          if (text && !composing.current) {
            lab.commands?.say(text)
            field.current!.value = ''
          }
        }}
      >
        <input
          id="verbal"
          ref={field}
          maxLength={180}
          placeholder="试试：转半圈再展开到七成"
          aria-label="输入指令"
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
        />
        <button aria-label="执行指令">
          <svg viewBox="0 0 24 24">
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
        </button>
      </form>
      <div className={styles.footer}>
        <button
          type="button"
          id="speech"
          data-act="voice"
          aria-pressed={voice}
          aria-expanded={consent}
          aria-controls="transcription"
          onClick={() => lab.commands?.action('voice')}
        >
          {voice ? '停止转写' : '语音指令'}
        </button>
        <Action action="stop">停止</Action>
        <Action action="undo">撤销</Action>
      </div>
      <div id="transcription" className={styles.consent} hidden={!consent} ref={prompt}>
        转写独立于顶部的「感知」。浏览器可能把语音发送给厂商处理。收起深度实验或切到后台即停止转写。
        <div>
          <button id="consentYes" onClick={() => lab.confirmConsent(true)}>
            允许并开启
          </button>
          <button id="consentNo" onClick={() => lab.confirmConsent(false)}>
            取消
          </button>
        </div>
      </div>
      <p id="labStatus" className={styles.status} role="status">
        {status}
      </p>
    </>
  )
}
