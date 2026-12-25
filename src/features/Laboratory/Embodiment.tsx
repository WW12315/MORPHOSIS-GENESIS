import { Fragment } from 'react'
import type { Controls } from '../../bridge/workbench'
import { forms } from '../../embodiment/forms'
import { variants } from '../../embodiment/motion'
import { events } from '../../embodiment/events'
import { targets } from '../../runtime/input'
import { Action, Copy, Examples, Group, Options, Tools } from './Controls'

export function Embodiment({ page, c }: { page: number; c: Controls }) {
  switch (page) {
    case 0:
      return (
        <>
          <Group title="身体构型">
            <Options action="form" items={forms} value={c.form} />
          </Group>
          <Tools items={['hand', 'orbit', 'cut']} current={c.tool} />
          {c.pins > 0 && (
            <Group title={`已固定 ${c.pins} 处`}>
              <Action action="unpin">全部释放</Action>
            </Group>
          )}
          <Group title="试试对它说">
            <Examples
              items={[
                '展开',
                '慢慢旋转',
                '只展开左边',
                '右边也一样',
                '慢一点',
                '保持',
                '恢复原状',
                '转半圈再展开到七成',
              ]}
            />
          </Group>
        </>
      )
    case 1:
      return (
        <>
          <Tools items={['draw', 'hand']} current={c.tool} />
          <Group title="用哪里模仿">
            <Options action="organ" items={targets} value={c.organ} />
          </Group>
          <Group title="如何回应">
            <Options action="variant" items={variants} value={c.variant} />
          </Group>
          <Group title="示范之后">
            <Action action="imitate">重新表演</Action>
            <Action action="seal">凝成银线</Action>
            <Action action="freezePose" pressed={c.hold}>
              {c.hold ? '释放姿态' : '固定关节'}
            </Action>
          </Group>
        </>
      )
    case 2:
      return (
        <>
          <Group title="现场编排">
            <Action action="save">保存姿态</Action>
            <Action action="record" pressed={c.recording}>
              {c.recording ? '结束录制' : '录制动作'}
            </Action>
            <Action action="undo">撤销</Action>
          </Group>
          <Group title="动作记忆">
            {c.takes.length ? (
              c.takes.map((take, i) => (
                <Fragment key={take.name}>
                  <Action action="take" index={i}>
                    {take.name} · {take.duration}
                  </Action>
                  <Action action="deleteTake" index={i} label={`移除${take.name}`}>
                    移除
                  </Action>
                </Fragment>
              ))
            ) : (
              <Copy>拖动关节摆好姿势，再保存为自己的动作。</Copy>
            )}
          </Group>
          {c.words.length > 0 && c.takes.length > 0 && (
            <Group title="将最新动作关联至">
              {c.words.map((id) => (
                <Action key={id} action="bind" index={id} pressed={c.bindings.includes(id)}>
                  信号 {id}
                </Action>
              ))}
            </Group>
          )}
        </>
      )
    case 3:
      return (
        <>
          <Group title="邀请它开始">
            <Options action="event" items={events} />
          </Group>
          <Copy>你也可以停下来，让它决定接下来发生什么。红色神经信号会指向下一个动作。</Copy>
          <Group title="交互">
            <Examples items={['停', '继续', '恢复原状']} />
          </Group>
        </>
      )
  }
}
