import styles from './Settings.module.css'
import { useLayoutEffect, useRef, type PropsWithChildren } from 'react'
import { useBridge, useStage } from '../../app/hooks'

function Modal({ id, title, children }: PropsWithChildren<{ id: 'settings' | 'snapshot'; title: string }>) {
  const bridge = useBridge()
  const open = useStage((s) => s.dialog === id)
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const modal = ref.current!
    if (open && !modal.open) modal.showModal()
    if (!open && modal.open) modal.close()
  }, [open])
  return (
    <dialog
      className={styles.modal}
      ref={ref}
      id={id}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault()
        bridge.commands?.closeDialog()
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.x || e.clientX > r.right || e.clientY < r.y || e.clientY > r.bottom)
          bridge.commands?.closeDialog()
      }}
    >
      {children}
    </dialog>
  )
}
function Close({ label }: { label: string }) {
  const bridge = useBridge()
  return (
    <button className="icon" aria-label={label} data-close="" onClick={() => bridge.commands?.closeDialog()}>
      <svg>
        <use href="#exit" />
      </svg>
    </button>
  )
}
export function Settings() {
  const bridge = useBridge()
  const resolution = useStage((s) => s.resolution)
  const fallback = useStage((s) => s.fallback)
  const reduced = useStage((s) => s.reduced)
  return (
    <Modal id="settings" title="heading">
      <div className="row">
        <span className="micro">MORPHOSIS &nbsp; / &nbsp; NØA</span>
        <Close label="关闭菜单" />
      </div>
      <h2 id="heading">形态发生</h2>
      <p>
        轻触行波，或按住 Shift 画一笔。
        <br />
        在「共生」里教它记住信号。本地聆听不保存录音。
      </p>
      <div className={styles.config}>
        <label htmlFor="quality">画面精度</label>
        <div className={styles.select}>
          <select
            id="quality"
            disabled={fallback}
            value={resolution}
            onChange={(e) => bridge.commands?.quality(Number(e.currentTarget.value))}
          >
            <option value="-1">{fallback ? '静帧模式' : '自动'}</option>
            <option value="2">极致</option>
            <option value="1">高</option>
            <option value="0">轻量</option>
          </select>
          <svg>
            <use href="#down" />
          </svg>
        </div>
      </div>
      <div className={styles.config}>
        <label htmlFor="less">减少动态效果</label>
        <input
          type="checkbox"
          role="switch"
          id="less"
          checked={reduced}
          onChange={(e) => bridge.commands?.reduce(e.currentTarget.checked)}
        />
      </div>
      <section className={styles.keys} aria-label="操作说明">
        <div>
          <span>文字交流 / 时间冻结</span>
          <span>斜杠 / T</span>
        </div>
        <div>
          <span>旋转 / 平移</span>
          <span>拖动 / 中键拖动</span>
        </div>
        <div>
          <span>示范轨迹</span>
          <span>
            <kbd>Shift</kbd> + 拖动
          </span>
        </div>
        <div>
          <span>纯观察 / 显示界面</span>
          <span>
            <kbd>H</kbd>
          </span>
        </div>
        <div>
          <span>声音 / 全屏 / 复位视角</span>
          <span>
            <kbd>M</kbd> <kbd>F</kbd> <kbd>R</kbd>
          </span>
        </div>
      </section>
      <div className={styles.options}>
        <button
          id="clean"
          onClick={() => {
            bridge.commands?.closeDialog()
            bridge.commands?.clean(true)
          }}
        >
          纯观景模式
        </button>
        <button
          id="reset"
          onClick={() => {
            bridge.commands?.closeDialog()
            bridge.commands?.reset()
          }}
        >
          复位视角
        </button>
      </div>
    </Modal>
  )
}
export function Snapshot() {
  const image = useStage((s) => s.image)
  const name = 'GENESIS'
  return (
    <Modal id="snapshot" title="shotHeading">
      <div className="row">
        <h2 id="shotHeading">形态留影</h2>
        <Close label="关闭留影" />
      </div>
      <img id="print" src={image} alt="NØA 当前形态" />
      <div className="row">
        <span className="micro" id="shotDesc">
          NØA / {name}
        </span>
        <a id="download" className="action" href={image} download={`NOA-4.0-${name}.png`}>
          保存图像
          <svg viewBox="0 0 24 24">
            <path d="M12 3v13m-6-6 6 6 6-6M3 17v4h18v-4" />
          </svg>
        </a>
      </div>
    </Modal>
  )
}
