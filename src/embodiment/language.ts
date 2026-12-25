import {
  type Selection,
  type Organ,
  type Side,
  type FormName,
  emptySelection,
} from '../runtime/types'
import { forms } from './forms'
import { type Goal } from '../adaptation/goals'
import { type Rule, teachRule } from '../adaptation/rules'
import { type Variant, variants } from './motion'
export type Verb =
  | 'open'
  | 'fold'
  | 'faster'
  | 'slower'
  | 'stop'
  | 'hold'
  | 'resume'
  | 'restore'
  | 'form'
  | 'undo'
  | 'again'
  | 'take'
  | 'reverse'
  | 'turn'
  | 'spin'
  | 'wave'
  | 'come'
  | 'away'
  | 'watch'
  | 'look'
  | 'track'
  | 'hideTip'
  | 'mimic'
  | 'save'
  | 'record'
  | 'finish'
  | 'lock'
  | 'goal'
  | 'solid'
  | 'shadow'
  | 'grow'
  | 'make'
  | 'maintain'
  | 'freeze'
  | 'rewind'
  | 'rule'
  | 'correct'
  | 'remember'
  | 'stretch'
  | 'still'
  | 'liquid'
  | 'sleep'
  | 'awake'
  | 'neutral'
  | 'transfer'
  | 'peer'
  | 'cut'
  | 'light'
  | 'reset'
  | 'recycle'
export interface Command extends Selection {
  verb: Verb
  amount: number
  relative: boolean
  order: number
  rate: number
  degrees?: number
  takeName?: string
  repeat?: number
  reverse?: boolean
  // 用三秒展开 is travel time; 展开三秒 is a temporary pose.
  over?: number
  duration: number
  wait?: number
  parallel?: boolean
  form?: FormName
  goal?: Goal
  rule?: Rule
  variant?: Variant
  correct?: boolean
  text: string
}
const organs: [RegExp, Organ][] = [
  [/触角|神经丝|银丝|触须|触手/, 'filament'],
  [/护羽|翅膀|羽片/, 'vane'],
  [/感知|鳃|腮|内层|内侧|里面|里边/, 'gill'],
  [/背甲|背板/, 'shield'],
  [/外骨|甲片|甲壳|外壳|外甲|陶瓷|外层|骨骼/, 'shell'],
  [/脊柱|脊椎|骨架/, 'spine'],
  [/液态|水银|核心|心脏|液体/, 'core'],
  [/全身|所有器官|整个身体/, 'all'],
  [/身体|主体/, 'body'],
]
const sides: [RegExp, Side][] = [
  [/旁边|隔壁|相邻/, 'next'],
  [/这里|这里面|这个地方|这块|这片|这一片|这边/, 'here'],
  [/左/, 'left'],
  [/右/, 'right'],
  [/上面|上侧|上半/, 'top'],
  [/下面|下侧|下半/, 'bottom'],
  [/全部|两边|两侧|所有/, 'both'],
]
const goals: [RegExp, Goal][] = [
  [/别让.*掉|不要让.*掉|保持.*平衡|平衡|稳住/, '平衡'],
  [/接住|接球/, '接住'],
  [/保护/, '保护'],
  [/送到|送过来|移到|搬到/, '运送'],
  [/别碰|不要碰|避开/, '避开'],
  [/让.*过去|让路/, '让路'],
  [/跟上|追踪|跟着我/, '追踪'],
  [/穿过|钻进/, '穿环'],
  [/藏起来|隐藏核心/, '隐藏'],
]
const verbs: [RegExp, Verb][] = [
  [/取消冻结|恢复时间|继续|接着动|解除保持/, 'resume'],
  [/倒回|回溯|时光倒流/, 'rewind'],
  [/冻结|时间暂停/, 'freeze'],
  [/停止录制|结束录制|录好了/, 'finish'],
  [/录制|录下来/, 'record'],
  [/记住|保存|记下来/, 'save'],
  [/回到刚才|恢复上一|撤销|撤回|退一步/, 'undo'],
  [/恢复原状|恢复原样|复原|重置|还原|放松|原来的样子/, 'restore'],
  [/保持|就这样|别动|定住|锁住/, 'hold'],
  [/^停|停止|暂停|停下|够了/, 'stop'],
  [/醒醒|起床|苏醒/, 'awake'],
  [/睡觉|睡吧|休息/, 'sleep'],
  [/反过来|反向|反转|换个方向/, 'reverse'],
  [/再来|重复|重来|再做|刚才.*动作/, 'again'],
  [/影子|投影/, 'shadow'],
  [/做出来|变成|实体|凝结|做成/, 'solid'],
  [/跟着它|学一下|跟着画|模仿|学我|照着|镜像|倒放|变奏|混合|立体|接着画|补完/, 'mimic'],
  [/打开|展开|张开|舒展|撑开|掀开|张大|开一点|再开|开大|竖起|抬起/, 'open'],
  [/合上|闭合|合拢|收起|收回|收拢|关上|关闭|闭上|伏下|压低|再合/, 'fold'],
  [/翻身|转过去|翻个身|转过来|转[一个]圈|翻转/, 'turn'],
  [/旋转|转动|转起来/, 'spin'],
  // Bound the colloquial single-character verb: 转账 / 转发 are not motions.
  [
    /^(?:给我|先|再)?让?(?:身体|主体|全身)?(?:(?:向|往)?[左右]边?|[顺逆反]时针)?转(?:一转|一下|一会儿?|圈)?(?:(?:\d+|[一二三四五六七八九十])秒)?[吧啊呀]?$/,
    'spin',
  ],
  [/波浪|摆动|动起来|震颤|抖动|跳动|振动|扇动/, 'wave'],
  [/靠近|过来|近一点/, 'come'],
  [/远一点|退后|远离/, 'away'],
  [/看这里|看我|看过来/, 'watch'],
  [/向[左右上下]|往[左右上下]/, 'look'],
  [/伸出|延长|拉伸|弯曲|扭转|卷曲/, 'stretch'],
  [/分裂|聚集|融合|分开|散开/, 'liquid'],
  [/回收|收回材料/, 'recycle'],
  [/生长|长出|生成器官/, 'grow'],
  [/送我|礼物|雕塑|创作|作品/, 'make'],
  [/维护|修复|自检/, 'maintain'],
  [/传球|传给/, 'transfer'],
  [/同伴|伙伴/, 'peer'],
  [/剖视|透视/, 'cut'],
  [/光源/, 'light'],
]
const adverb = /(?:慢慢|缓缓|缓慢|慢速|轻轻|快速|迅速|马上|立刻)(?:地|的)?/
const adjustment = /(?:稍微|稍稍)?(?:[快慢]一?[点些]儿?|加速|减速|更快|更慢)/
function splitTempo(text: string) {
  const change = text.match(adjustment)?.[0]
  const pace = change ?? text.match(adverb)?.[0]
  if (!pace) return { action: text }
  const slow = /慢|缓|轻|减/.test(pace)
  const adjust: Verb | undefined = change ? (slow ? 'slower' : 'faster') : undefined
  // Remove the entire phrase so the 一点 in 慢一点 is never read as a small opening.
  const action = text.replace(pace, '').replace(/(转|转动)得$/, '$1')
  return { action, rate: slow ? 0.43 : 1.85, adjust }
}
const compact = (s: string) =>
  s.normalize('NFKC')
    .replace(/[\s！!]/g, '')
    .replace(/秒钟/g, '秒')
    .replace(/轉/g, '转')
    .replace(/順/g, '顺')
    .replace(/時針/g, '时针')
    .replace(/[，。]/g, ',')
    .replace(/,+$/, '')
const polite = /^(?:请你?|帮我|能不能)/
const matchVerb = (action: string) => verbs.find(([re]) => re.test(action))?.[1]

// Parse a whole quantity, never just the last digits of an out-of-range value.
const numberToken = '[+负-]?[0-9.零〇一二两三四五六七八九十百千万点]+'
const delayToken = new RegExp(`(${numberToken}|半)秒(?:之后|后)再?,?`, 'g')
const timeToken = new RegExp(`(用时|用|耗时|在)?(${numberToken}|半)秒(内)?`)
const repeatToken = new RegExp(`(${numberToken})次`)
const angleToken = new RegExp(`(${numberToken}|半|个)(度|°|个?圈)(半?)`)
const fractionToken = new RegExp(`百分之(${numberToken})|(${numberToken})(%|成)`)
const digits = '零一二三四五六七八九'

function splitClauses(phrase: string, learned: readonly string[]) {
  return phrase
    .replace(/不是[^,]*,?是/, '不对')
    .replace(/(不对|错了),/, '$1')
    .replace(/(不要|不用|别)用?触角,?用/, '改用')
    .replace(/(?:同时|并且|(?<!另)一边)/g, ',&')
    .replace(delayToken, ',@$1:')
    .split(/[,；;]/)
    .flatMap((raw) => {
      const part = raw.replace(polite, '')
      // Keep a negation or a name intact. An initial 再 is a correction, not a separator.
      if (/别|不|禁止|勿|保存|记住|记下来/.test(part)) return [part]
      if (learned.length && findTake(modifiers(part).action, learned)) return [part]
      return part.split(/(?<=[^&:])再(?=[^次])|(?<=[度°圈成%次]|圈半)后再?(?=.)/)
    })
    .filter(Boolean)
}

function modifiers(text: string) {
  const { action: paced, rate, adjust } = splitTempo(text)
  const timing = paced.match(timeToken)
  const repetitions = paced.match(repeatToken)
  const action = paced.replace(timeToken, '').replace(repeatToken, '')
  return { action, timing, repetitions, rate, adjust }
}

function quantity(raw: string): number {
  if (raw === '半') return 0.5
  const text = raw.replace(/两/g, '二').replace(/〇/g, '零')
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text)
  if (!/^[零一二三四五六七八九十百千]+(?:点[零一二三四五六七八九]+)?$/.test(text)) return NaN
  const [whole, decimal] = text.split('点')
  const translate = (s: string) => Array.from(s, (ch) => digits.indexOf(ch)).join('')
  const fraction = decimal ? Number('0.' + translate(decimal)) : 0
  if (!/[十百千]/.test(whole)) return Number(translate(whole)) + fraction
  let total = 0
  let rest = whole
  for (const [unit, scale] of [['千', 1000], ['百', 100], ['十', 10]] as const) {
    const at = rest.indexOf(unit)
    if (at < 0) continue
    const prefix = rest.slice(0, at)
    const digit = !prefix && !total && unit === '十' ? 1 : digits.indexOf(prefix)
    if (digit < 1 || prefix.length > 1) return NaN
    total += digit * scale
    rest = rest.slice(at + 1).replace(/^零/, '')
  }
  if (rest.length > 1 || !digits.includes(rest)) return NaN
  return total + digits.indexOf(rest) + fraction
}

function readDegrees(action: string) {
  if (!action.includes('转')) return
  const match = action.match(angleToken)
  if (!match) {
    if (/°|(?<!速|幅|力)度|转动?到?[+负\d零一二两三四五六七八九十百千万.-]+$|[^转]圈/.test(action)) return NaN
    return
  }
  const [token, value, unit, half] = match
  const remaining = action.replace(token, '')
  if (/[°度圈]/.test(remaining) || !/转(?:动)?(?:到|过)?$/.test(action.slice(0, match.index))) return NaN
  const revolutions = unit.endsWith('圈')
  if (!revolutions && (half || value === '个')) return NaN
  const number = value === '个' ? 1 : quantity(value)
  return revolutions ? (number + (half ? 0.5 : 0)) * 360 : number
}

function readFraction(action: string) {
  const match = action.match(fractionToken)
  if (!match) return /%|百分之|到.+成/.test(action) ? NaN : undefined
  if (fractionToken.test(action.replace(match[0], ''))) return NaN
  return quantity(match[1] ?? match[2]) / (match[3] === '成' ? 10 : 100)
}

const reserved = new Set<Verb>([
  'stop', 'resume', 'hold', 'restore', 'undo', 'freeze', 'record', 'finish', 'save',
])
function findTake(action: string, library: readonly string[]) {
  const name = action.replace(/^(?:先|再|做|播放|回放|重复|倒放|反向|反过来)+/, '')
  return library.find((title) => compact(title) === action) ?? library.find((title) => compact(title) === name)
}

// Only commit a sentence once every clause has valid units and bounds.
function applyMeasures(c: Command, values: ReturnType<typeof modifiers>, delay?: string) {
  const { action, timing, repetitions, rate } = values
  if (delay) {
    c.wait = quantity(delay)
    if (!(c.wait > 0 && c.wait <= 60)) return '等待时间应在 60 秒以内'
  }
  if (reserved.has(c.verb)) return
  if (!c.takeName && action.includes('秒')) return '请指定有效的动作时长，例如“用三秒旋转半圈”'
  if (repetitions) {
    c.repeat = quantity(repetitions[1])
    if (!Number.isInteger(c.repeat) || c.repeat < 1 || c.repeat > 10 || repeatToken.test(action))
      return '重复次数应为 1 至 10'
    if (!c.takeName && c.verb !== 'again' && !c.degrees) return '请指定要重复的录制动作或转角'
  }
  if (c.degrees !== undefined) {
    if (!(c.degrees > 0 && c.degrees * (c.repeat ?? 1) <= 3600)) return '请指定有效转角，最多 10 圈'
  } else if (!c.takeName && angleToken.test(action)) return '角度和圈数只用于旋转'
  if (/顺时针/.test(action) && /逆时针|反时针/.test(action)) return '请只指定一个旋转方向'

  const fraction = c.takeName ? undefined : readFraction(action)
  if (fraction !== undefined) {
    if (!['open', 'fold', 'stretch'].includes(c.verb)) return '请用度或圈指定旋转幅度，百分比用于开合或伸展'
    if (!(fraction >= 0 && fraction <= 1)) return '幅度应为 0% 至 100%'
    c.amount = fraction
  } else if (/一半|半开|半点/.test(action)) c.amount = 0.5
  else if (/一点|稍微|少许|一些/.test(action)) c.amount = 0.2
  c.rate = rate ?? c.rate
  if (timing) {
    const seconds = quantity(timing[2])
    if (!(seconds > 0 && seconds <= 60)) return '动作时长应在 60 秒以内'
    if (c.degrees || c.verb === 'spin' || c.verb === 'take') c.over = seconds
    else if (timing[1] || timing[3]) {
      if (!['open', 'fold'].includes(c.verb) || !['shell', 'shield', 'all', 'gill', 'vane'].includes(c.organ))
        return '指定用时支持关节开合、旋转和录制动作'
      c.over = seconds
    } else c.duration = seconds
  }
}

export const isRotation = (c: Command) => c.verb === 'spin' || (c.verb === 'turn' && c.degrees !== undefined)

function parallelConflict(commands: Command[], next: Command) {
  if (!next.parallel) return
  for (let i = commands.length - 1; i >= 0; i--) {
    const prior = commands[i]
    if (isRotation(next) && isRotation(prior)) return '两次旋转需要依次执行，请用“然后”连接'
    if ((next.verb === 'take' || prior.verb === 'take') && !isRotation(next) && !isRotation(prior))
      return '录制动作会控制全身，可以同时旋转，其他动作请用“然后”连接'
    if (!prior.parallel) break
  }
}

// Share pause handling between typed punctuation and separate ASR finals. A complete
// command (including 慢一点) must never wait for, or consume, the next command.
export function motionPrefix(raw: string) {
  const word = compact(raw).replace(/[,；;]/g, '').replace(polite, '')
  const tail = word.replace(/^先?(?:不要|别|禁止|不许|勿)再?/, '')
  const pace = tail.replace(/[顺逆反]时针/, '')
  if (!pace || pace.match(adverb)?.[0] === pace) return word
  // A negated adjustment cannot stand alone: 别，慢一点，旋转 must stay negated.
  return tail !== word && pace.match(adjustment)?.[0] === pace ? word : ''
}
export function joinMotion(prefix: string, raw: string, library: readonly string[] = []) {
  if (!prefix) return raw
  const head = compact(raw).split(/[,；;]/, 1)[0].replace(polite, '')
  if (motionPrefix(prefix + head)) return prefix + raw
  const { action } = modifiers(head)
  const verb = matchVerb(action)
  if (verb && reserved.has(verb)) return raw
  if (Number.isFinite(readDegrees(action)) || findTake(action, library)) return prefix + raw
  if (!verb || !['spin', 'turn', 'open', 'fold', 'wave', 'stretch', 'mimic'].includes(verb)) return raw
  return prefix + raw
}
export class Language {
  last?: Command
  issue = ''
  private number = 0
  private reject(reason: string): Command[] {
    this.issue = reason
    return []
  }
  parse(raw: string, learned: readonly string[] = []): Command[] {
    this.issue = ''
    const phrase = compact(raw)
      .replace(/(?<!秒)之后再?|再然后|然后|接下来|接着(?=让|再|把)|随后|再把/g, ',')
    if (
      !phrase ||
      phrase.length > 180 ||
      /为什么|是不是|能否|[?？]|说的是|假如|如果我说|怎么|要是我说|什么意思|你刚才|听到.*二字|我说过|有没有|吗$|呢$/.test(
        phrase,
      )
    )
      return []
    const template = phrase.split(/就|则/).at(-1)!,
      target = organs.find(([re]) => re.test(template))?.[1] ?? 'shell',
      region = sides.find(([re]) => re.test(template))?.[1] ?? 'both'
    const rule = teachRule(phrase, target, region, ++this.number)
    if (rule) return [{ ...this.base(raw), verb: 'rule', rule } as Command]
    if (/当.*时|如果|只要|每当|一旦|除非|就会/.test(phrase)) return []
    let context = this.last
    const out: Command[] = []
    const parts = splitClauses(phrase, learned)
    if (parts.length > 8) return this.reject('一次最多编排 8 个动作')
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const wait = part.match(/^@(.+?):/),
        parallel = part.startsWith('&')
      let text = part.replace(/^@.+?:|^&/, '').replace(polite, '')
      while (parts[i + 1] && !/^[@&]/.test(parts[i + 1])) {
        const next = parts[i + 1]
        const joined = joinMotion(motionPrefix(text), next, learned)
        if (joined === next) break
        text = joined
        i++
      }
      const goal = goals.find(([re]) => re.test(text))?.[1]
      if (/不要动其他|别动其他|别动其它/.test(text)) {
        out.push({
          ...this.base(text),
          verb: 'lock',
          ...(context ? { side: context.side, organ: context.organ } : {}),
        })
        continue
      }
      if (/不动外|不要动外|别动外|身体别动|不用模仿/.test(text) && !text.includes('影子')) continue
      // Only these negative constructions are actions in their own right.
      const protective = /^(别让|不要让).*掉|^(别碰|不要碰)/.test(text)
      if (
        !protective &&
        !/^(先)?别动$|^(只|让)?(影子|投影).*?(别动|不动)/.test(text) &&
        /别|不(?!对)|无需|取消展开|禁止|勿|没让/.test(text)
      )
        continue
      const order = /左.*到右|从左向右/.test(text) ? 1 : /右.*到左|从右向左/.test(text) ? -1 : 0
      const organ = organs.find(([re]) => re.test(text))?.[1],
        side = order ? 'both' : sides.find(([re]) => re.test(text))?.[1]
      const variant =
        variants.find((v) => text.includes(v)) ?? (/补完|接着画/.test(text) ? '互补' : undefined)
      const form = forms.find((v) => text.includes(v))
      const correction = /不对|错了|另一边|改成|换成|改用/.test(text)
      const values = modifiers(text)
      const { action, adjust } = values
      let verb: Verb | undefined = goal ? 'goal' : form ? 'form' : matchVerb(action) ?? adjust
      if (/改用|^用.+(表现|重复|来|模仿)$/.test(text)) verb = 'mimic'
      const takeName = verb && reserved.has(verb) ? undefined : findTake(action, learned)
      const degrees = takeName || (verb && reserved.has(verb)) ? undefined : readDegrees(action)
      if (takeName) verb = 'take'
      if (degrees !== undefined) verb = action.includes('圈') ? 'turn' : 'spin'
      // 再 between different motors means “then”, not “use the other motor's speed and side”.
      const rotates = verb === 'spin' || degrees !== undefined
      const sameMotor = !verb || rotates === (context?.verb === 'spin' || context?.degrees !== undefined)
      const inherited =
        correction ||
        /也|一样|那边|刚才|原来|旁边|继续/.test(text) ||
        (sameMotor && text.includes('再'))
      if (!verb && inherited && context && !action.includes('转') && context.verb !== 'take')
        verb = context.verb
      if (!verb && motionPrefix(text)) continue
      if (!verb) return this.reject('无法识别动作「' + text.slice(0, 28) + '」')
      if (/礼物|雕塑|作品/.test(text) && !goal) verb = 'make'
      if (/回收|收回材料/.test(text)) verb = 'recycle'
      if (/影子|投影/.test(text) && !goal) verb = 'shadow'
      if (/看这里|看过来/.test(text)) verb = 'watch'
      if (verb === 'open' && /打开光源|打开剖视/.test(text)) verb = text.includes('光源') ? 'light' : 'cut'
      const c: Command = {
        ...this.base(text),
        verb,
        form,
        goal,
        order,
        variant,
        correct: correction && verb !== 'mimic',
      }
      if (degrees !== undefined) c.degrees = degrees
      if (takeName) {
        c.verb = 'take'
        c.takeName = takeName
        c.reverse = /倒放|反过来|反向/.test(action)
      }
      if (parallel && out.length) c.parallel = true
      c.side = side ?? (inherited && context ? context.side : 'both')
      if (/另一边|另外一边/.test(text)) {
        if (!context || !['left', 'right'].includes(context.side)) continue
        c.side = context.side === 'left' ? 'right' : 'left'
      }
      c.organ =
        organ ??
        (inherited && context
          ? context.organ
          : verb === 'mimic'
            ? 'all'
            : verb === 'stretch'
              ? 'filament'
              : 'shell')
      if (!organ && /全部|所有/.test(text) && verb === 'fold') c.organ = 'all'
      if (inherited && context && !/再开|再合|一点|一些|大点|小点/.test(action)) {
        c.amount = context.amount
        c.rate = context.rate
      }
      c.relative = /再开|再合|再.*一点|再.*一些/.test(action)
      const issue = applyMeasures(c, values, wait?.[1]) ?? parallelConflict(out, c)
      if (issue) return this.reject(issue)
      if (['fold', 'open', 'wave', 'mimic', 'turn', 'spin', 'form', 'stretch', 'take'].includes(c.verb))
        context = c
      out.push(c)
    }
    this.last = context
    return out
  }
  private base(text: string): Command {
    return {
      ...emptySelection(),
      text,
      verb: 'neutral',
      amount: 1,
      rate: 1,
      relative: false,
      duration: 0,
      order: 0,
    }
  }
}
