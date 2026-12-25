import { type Tool, type Organ } from './types'

export const sections = ['身体', '环境', '创生']
export const labels = ['EMBODIMENT', 'ADAPTATION', 'GENESIS']
export const tabs = [
  ['构型', '动作', '记忆', '事件'],
  ['物质', '力场', '目标', '时间'],
  ['生长', '同伴', '作品', '档案'],
]
export const instruments: Record<Tool, string> = {
  hand: '牵引',
  orbit: '旋转',
  draw: '示范',
  wire: '纤维',
  membrane: '薄膜',
  rail: '轨道',
  field: '流场',
  barrier: '屏障',
  gravity: '重力',
  magnet: '磁极',
  light: '光源',
  shadow: '影子',
  drop: '水银',
  cut: '剖视',
}
export const instrumentHint: Record<Tool, string> = {
  hand: '拖动甲片，松手回弹。右击锁定或释放，双击聚焦。',
  orbit: '拖动旋转，滚轮缩放。按住 Shift 画一笔。',
  draw: '在它面前画一笔。保留停顿，试试突然反向。',
  wire: '画一根陶瓷纤维。首尾相接时凝成机械环。',
  membrane: '圈出薄膜的轮廓，再用「牵引」拉动边缘。',
  rail: '画一条轨道，再切换到「水银」放下一颗液滴。',
  field: '沿想让液滴流动的方向划线。',
  barrier: '画出一道不可穿过的边界。',
  gravity: '从任意位置向下拉动以加大重力，向上则反转。',
  magnet: '点击放置吸引点，右击排斥，再点一次移除。',
  light: '拖动光源，看影子和陶瓷上的反光一起移动。',
  shadow: '画一个轮廓，让它试着用影子复刻。',
  drop: '点一下放出液滴，也可以向某个方向抛出。',
  cut: '在甲片上移动，观察陶瓷下的传动结构。',
}

export const tools = Object.keys(instruments) as Tool[]
export const targets = ['全身', '外骨骼', '感知鳃', '护羽', '脊柱', '触角', '核心']
export const parts: Organ[] = ['all', 'shell', 'gill', 'vane', 'spine', 'filament', 'core']
export const commands = [
  '展开',
  '只展开左边',
  '右边也一样',
  '慢一点',
  '保持',
  '恢复原状',
  '停',
  '继续',
  '当鼠标靠近就闭合',
  '声音越大转得越快',
  '每当敲三次就反向',
  '慢慢旋转',
  '转半圈再展开到七成',
] as const
