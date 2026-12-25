import { useBridge, useLab } from '../../app/hooks'
import type { Controls } from '../../bridge/workbench'
import { Action, Copy, Group } from '../Laboratory/Controls'
import styles from '../Laboratory/Laboratory.module.css'

export function Timeline({ c }: { c: Controls }) {
  const { lab } = useBridge()
  const { frozen, limit, pos } = useLab((s) => s.timeline)
  return (
    <>
      <Group title="时间">
        <Action action="freeze" pressed={frozen}>
          {frozen ? '从这里继续' : '冻结时间'}
        </Action>
        <Action action="rewind">倒回 3 秒</Action>
        <Action action="ghost" pressed={c.ghosts}>
          时间切片
        </Action>
      </Group>
      <input
        aria-label="时间回溯"
        id="scrub"
        className={styles.scrub}
        type="range"
        min="0"
        max={limit}
        value={Math.max(0, pos)}
        onChange={(e) => lab.commands?.action('scrub', e.currentTarget.valueAsNumber)}
      />
      <Copy>拖动时间轴回看。冻结期间可旋转观察；继续后，未来将从此处重新发生。</Copy>
      <Group title="另一扇窗">
        {c.other ? (
          <Action action="viewMode">切换同步 / 背面 / 剖视</Action>
        ) : (
          <>
            <Action action="window">{c.linked ? '定位观察窗' : '打开观察窗'}</Action>
            <Action action="disconnect">断开</Action>
          </>
        )}
      </Group>
    </>
  )
}
