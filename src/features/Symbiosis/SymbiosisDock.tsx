import { useLab, useBridge, useStage, useBond } from '../../app/hooks'
import type { LabAction } from '../../bridge/workbench'
import styles from './SymbiosisDock.module.css'

const tabs = ['互动', '教学', '记忆', '空间', '档案'] as const
const intro = [
  '靠近它，等波峰慢下来。轻触不同位置，看看光从哪里亮起。',
  '按住 Shift 画出轨迹，再输入「把刚才的动作叫作飞鸟」。也可以输入「我说晨光时你就展开」。',
  '查看熟悉的信号和已命名的轨迹。',
  '改变重力，观察它悬浮的高度。',
  '保存身体、经历和教学。换浏览器前请先导出。',
]
export function SymbiosisDock() {
  const { lab, bond } = useBridge(),
    open = useLab((s) => s.dock),
    tab = useLab((s) => s.dockTab)
  const imprint = useLab((s) => s.imprint),
    evidence = useLab((s) => s.evidence),
    status = useLab((s) => s.status)
  const insights = useLab((s) => s.insights)
  const activity = useLab((s) => s.activity),
    gravity = useLab((s) => s.gravity)
  const teaching = useBond((s) => s.open),
    deep = useLab((s) => s.open),
    fallback = useStage((s) => s.fallback)
  if (!open || teaching || deep || fallback) return null
  const action = (k: LabAction) => lab.commands?.action(k)
  const close = () => lab.store.setState({ dock: false })
  const learn = (k: 'teach' | 'game' | 'memory') => {
    close()
    bond.command?.('show', 0)
    if (k !== 'teach') bond.command?.(k, 0)
  }
  return (
    <section className={styles.dock} id="genesisDock" aria-label="共生">
      <div className={styles.head}>
        <span>
          <i /> SYMBIOSIS
        </span>
        <button aria-label="收起共生" onClick={close}>
          <svg>
            <use href="#exit" />
          </svg>
        </button>
      </div>
      <nav aria-label="共生功能">
        {tabs.map((v, i) => (
          <button key={v} aria-pressed={tab === i} onClick={() => lab.store.setState({ dockTab: i })}>
            {v}
          </button>
        ))}
      </nav>
      <p>{intro[tab]}</p>
      <div className={styles.grid}>
        {tab === 0 && (
          <>
            <button onClick={() => lab.commands?.say('慢慢旋转')}>慢慢旋转</button>
            <button onClick={() => action('freeze')}>冻结 / 恢复</button>
            <button onClick={() => action('stop')}>停止</button>
            <button onClick={() => action('continue')}>继续</button>
            <button
              onClick={() => {
                close()
                lab.store.setState({ quick: true })
              }}
            >
              文字交流
            </button>
          </>
        )}
        {tab === 1 && (
          <>
            <button onClick={() => learn('teach')}>示范动作</button>
            <button onClick={() => learn('game')}>节奏合奏</button>
            <button
              onClick={() => {
                close()
                lab.store.setState({ quick: true })
              }}
            >
              文字教学
            </button>
          </>
        )}
        {tab === 2 && (
          <>
            <div className={styles.stat}>
              {evidence}
              <br />
              {insights.habits} · 熟悉信号 {insights.cues}
            </div>
            {!!insights.names.length && (
              <div className={styles.words}>
                {insights.names.map(({ word, meaning }, i) => (
                  <div key={word}>
                    <button
                      title="再试一次"
                      onClick={() => {
                        close()
                        lab.commands?.say(word)
                      }}
                    >
                      {word} · {meaning}
                    </button>
                    <button aria-label={'忘记' + word} onClick={() => lab.commands?.action('forgetName', i)}>
                      遗忘
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button onClick={() => learn('memory')}>信号记忆</button>
            <button onClick={() => action('imprint')} aria-pressed={imprint}>
              忆质显现 · {imprint ? '开' : '关'}
            </button>
            {!!(insights.traces || insights.signals) && (
              <button className={styles.wide} onClick={() => action('forgetPatterns')}>
                清除未命名轨迹与隐式关联
              </button>
            )}
          </>
        )}
        {tab === 3 && (
          <>
            <div className={styles.stat}>{gravity}</div>
            <button onClick={() => action('zeroG')}>失重</button>
            <button onClick={() => action('flipG')}>翻转重力</button>
            <button onClick={() => action('strongG')}>增强重力</button>
            <button onClick={() => action('normalG')}>恢复重力</button>
            <button onClick={() => action('undo')}>撤销编辑</button>
          </>
        )}
        {tab === 4 && (
          <>
            <div className={styles.stat}>
              {insights.structure}
              <br />
              {evidence}
              {!!insights.moments.length && (
                <details>
                  <summary>近期经历</summary>
                  {insights.moments.map((text, i) => (
                    <div key={i}>{text}</div>
                  ))}
                </details>
              )}
            </div>
            <button onClick={() => action('backup')}>导出完整档案</button>
            <button onClick={() => action('load')}>导入档案</button>
            <button onClick={() => action('restoreBody')}>恢复原生身体</button>
            <button onClick={() => action('freshLife')}>创建新个体</button>
          </>
        )}
      </div>
      <div className={styles.report}>
        <strong>{activity}</strong> <span>{status}</span>
      </div>
    </section>
  )
}
export function GenesisFooter() {
  const { lab, commands } = useBridge(),
    hint = useLab((s) => s.hint),
    gravity = useLab((s) => s.gravity),
    activity = useLab((s) => s.activity)
  const fallback = useStage((s) => s.fallback),
    deep = useLab((s) => s.open),
    teaching = useBond((s) => s.open),
    inspect = useStage((s) => s.disassembled)
  const panel = deep || teaching || inspect
  const open = (dockTab: number) => {
    if (deep) lab.commands?.action('close')
    if (inspect) commands?.inspect(false)
    lab.store.setState({ dock: true, dockTab, quick: false })
  }
  return (
    <footer className={styles.foot}>
      <div className={styles.live}>
        <svg viewBox="0 0 60 24" aria-hidden="true">
          {[4, 7, 14, 6, 11, 21, 14, 8, 17, 5, 9, 3].map((n, i) => (
            <path
              key={i}
              d={`M${i * 5 + 2} ${12 - n / 2}v${n}`}
              style={{ animationDelay: `${i * -0.17}s` }}
            />
          ))}
        </svg>
        {fallback ? '静帧模式' : activity}
      </div>
      <span className={styles.tip}>
        {fallback ? '拖动平移 · 滚轮缩放' : panel ? 'Esc 收起 · 滚轮缩放' : hint}
      </span>
      {fallback ? (
        <span>GENESIS / 04</span>
      ) : (
        <div className={styles.right}>
          {!teaching && <button onClick={() => open(3)}>{gravity}</button>}
          <button
            title="撤销编辑 · Ctrl + Z"
            aria-label="撤销编辑"
            onClick={() => lab.commands?.action('undo')}
          >
            <svg viewBox="0 0 24 24">
              <path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3" />
            </svg>
          </button>
        </div>
      )}
    </footer>
  )
}
