import { Fragment } from 'react'
import { goals } from '../../adaptation/goals'
import type { Controls } from '../../bridge/workbench'
import { Timeline } from '../Timeline/Timeline'
import { Action, Copy, Examples, Group, Options, Tools } from './Controls'

export function Adaptation({ page, c }: { page: number; c: Controls }) {
  switch (page) {
    case 0:
      return (
        <>
          <Tools items={['wire', 'rail', 'membrane', 'barrier', 'field', 'drop', 'hand']} current={c.tool} />
          <Group title="由上一笔生成">
            <Action action="seal">陶瓷纤维</Action>
            <Action action="ring">机械环</Action>
            <Action action="solidRail">轨道</Action>
          </Group>
          <Group title="空间">
            <Action action="demo">架起弧轨</Action>
            <Action action="ball">释放水银</Action>
            <Action action="clearWorld">清空物体</Action>
          </Group>
        </>
      )
    case 1:
      return (
        <>
          <Tools items={['gravity', 'magnet', 'light', 'shadow']} current={c.tool} />
          <Group title="空间实验">
            <Action action="zeroG">失重</Action>
            <Action action="flipG">翻转重力</Action>
            <Action action="normalG">恢复重力</Action>
            <Action action="strongG">增强重力</Action>
            <Action action="circle" pressed={c.shadow}>
              影子画圆
            </Action>
            <Action action="clearField">恢复力场</Action>
          </Group>
          <Copy>快速划过空间可以掀起气流，旋转手势会带起涡流。</Copy>
        </>
      )
    case 2:
      return (
        <>
          <Group title="目标">
            <Options action="goal" items={goals} />
            <Action action="stopGoal">结束任务</Action>
          </Group>
          <Group title="教它一条规则">
            <Examples items={['当鼠标靠近就闭合', '声音越大转得越快', '每当敲三次就反向']} />
          </Group>
          <Group title="已学规则">
            {c.rules.length ? (
              c.rules.map((rule, i) => (
                <Fragment key={`${i}:${rule.name}`}>
                  <Action action="rule" index={i} pressed={rule.enabled}>
                    {rule.name}
                  </Action>
                  <Action action="removeRule" index={i} label={`移除${rule.name}`}>
                    移除
                  </Action>
                </Fragment>
              ))
            ) : (
              <Copy>输入“当鼠标在左边，就让右边展开”。</Copy>
            )}
          </Group>
        </>
      )
    case 3:
      return <Timeline c={c} />
  }
}
