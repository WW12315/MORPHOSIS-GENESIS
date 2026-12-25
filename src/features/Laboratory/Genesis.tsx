import { organs } from '../../genesis/growth'
import { modes } from '../../genesis/peer'
import type { Controls } from '../../bridge/workbench'
import { Action, Copy, Group, Options } from './Controls'

const code = (id: number) => String(id).padStart(6, '0')
const percent = (value: number) => `${Math.round(value * 100)}%`
export function Genesis({ page, c }: { page: number; c: Controls }) {
  switch (page) {
    case 0:
      return (
        <>
          <Group title="生长 · 消耗液态材料">
            <Options action="grow" items={organs} />
          </Group>
          <Group title="材料与维护">
            <Action action="recycle">回收末端</Action>
            <Action action="repair">自我修复</Action>
            <Action action="chamber" pressed={c.door}>
              {c.door ? '闭合地面' : '打开地面'}
            </Action>
          </Group>
          <Copy>点选甲片作为生长点。新器官会继承最近一笔的形状。</Copy>
        </>
      )
    case 1:
      return (
        <>
          <Group title="第二个体">
            <Action action="peer" pressed={!!c.peer}>
              {c.peer ? '送别同伴' : '邀请同伴'}
            </Action>
            <Action action="readGuest">载入访客</Action>
          </Group>
          {c.peer && (
            <Group title="互动">
              <Options action="pair" items={modes} value={c.peer} />
            </Group>
          )}
          <Group title="选择性分享">
            <Action action="share">仅个性</Action>
            <Action action="shareDraw">个性、最新姿态与轨迹</Action>
          </Group>
          <Copy>访客不覆盖自己的记忆。分享文件不包含声音样本或行为规则。</Copy>
        </>
      )
    case 2:
      return (
        <>
          <Group title="共同创作">
            <Action action="make">凝结作品</Action>
            <Action action="put">收纳作品</Action>
          </Group>
          {c.gift !== undefined && (
            <Group title={`导出 · ${code(c.gift)}`}>
              <Options action="export" items={['高清图', '三维 OBJ', '交互网页', '参数']} />
            </Group>
          )}
          <Group title="作品集">
            {c.gifts.map((id, i) => (
              <Action action="piece" index={i} key={id} pressed={id === c.gift}>
                {code(id)}
              </Action>
            ))}
            <Action action="importGift">载入参数</Action>
          </Group>
        </>
      )
    case 3:
      return (
        <>
          <Group title="成长记录">
            <Copy>
              互动 {c.traits.experience} 次 · 记下 {c.drawings} 笔轨迹
              <br />
              舒展 {percent(c.traits.openness)} · 节律 {percent(c.traits.rhythm)} · 安静{' '}
              {percent(c.traits.calm)}
            </Copy>
          </Group>
          <Group title="保存与迁移">
            <Action action="backup">完整档案</Action>
            <Action action="load">载入档案</Action>
            <Action action="newborn">重置成长</Action>
          </Group>
          <Copy>完整档案包含本地声音特征、动作和规则，请只保存在可信的位置。</Copy>
        </>
      )
  }
}
