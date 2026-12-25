import { type Concept, type Cue, type Meaning, type Mind, experience } from '../runtime/archive'
import type { MorphosisRuntime } from '../runtime/director'
import type { Mission } from '../adaptation/goals'
import { gravityText, type Operation } from '../runtime/operations'
import { dist, limit, type Drawing } from '../runtime/types'
import type { Impression } from '../runtime/mimicry'
import type { Cue as AcousticCue } from './learning'
const controls: Record<string, Operation> = {
  失重: 'zeroG',
  关闭重力: 'zeroG',
  零重力: 'zeroG',
  反转重力: 'flipG',
  翻转重力: 'flipG',
  恢复重力: 'normalG',
  恢复默认重力: 'normalG',
  正常重力: 'normalG',
  增强重力: 'strongG',
  加倍重力: 'strongG',
  清空物体: 'clearWorld',
  清除物体: 'clearWorld',
  清空空间物体: 'clearWorld',
  删除它: 'deleteObject',
  删除物体: 'deleteObject',
  删除选中物体: 'deleteObject',
  生成液滴: 'ball',
  凝聚液滴: 'ball',
  恢复力场: 'clearField',
}
const names: Record<string, Meaning> = {
  membrane: '薄膜',
  rail: '轨道',
  wire: '纤维',
  barrier: '屏障',
  field: '流场',
  ring: '轨道',
}
// Report the current result, not just the name of the requested action.
function describeTask(task: Mission, assisted: boolean) {
  switch (task.status) {
    case '重试':
      return '我正在重试。'
    case '维持':
      return assisted ? '我们正一起托着它。' : '我在稳住它。'
    case '已达成':
      return {
        运送: '我把它送到了。',
        穿环: '我穿过来了。',
        让路: '我让开了。',
        避开: '我避开了。',
        隐藏: '我藏好了。',
        追踪: '我跟上了。',
        保护: '我护住它了。',
        接住: '我接住了。',
        平衡: '我稳住了。',
      }[task.kind]
    case '尝试中':
      return '我在尝试' + task.kind + '。'
  }
}
// A compact equality cue, not a transcript, never routes to destructive actions.
export function cueKey(s: string) {
  let n = 0
  for (const v of s) n = (Math.imul(n, 131) + v.codePointAt(0)!) >>> 0
  return n
}
export function associate(m: Mind, key: number, kind: Cue['kind'], time: number) {
  const match = m.cues.find((c) => c.key === key && c.kind === kind)
  for (const c of m.cues) if (c.key === key && c.kind !== kind) c.strength *= 0.65
  if (match) {
    match.strength = limit(match.strength + 0.23)
    match.count = Math.min(1000, match.count + 1)
    match.last = time
  } else {
    if (m.cues.length >= 64) m.cues.sort((a, b) => a.strength - b.strength || a.last - b.last).shift()
    m.cues.push({ key, kind, count: 1, strength: 0.22, last: time })
  }
}
// Read old archives without reviving interactions from the previous body.
export function supportsWaveMeaning(meaning: Meaning) {
  return ['轨迹', '靠近', '展开', '收拢', '旋转'].includes(meaning)
}
// Deictic questions are read-only. In particular, “你能模仿吗” must not
// restart an in-flight response, or fall through to the motion parser.
function waveQuestion(s: string) {
  const q = s.replace(/[？?呢吗啊呀]+$/, '').replace(/^(?:你知道|你觉得)/, '')
  if (/^(?:你)?刚才(?:在|是怎么)?(?:做了什么|做什么|回应的|学的|模仿的)$/.test(q)) return 'previous'
  if (/^(?:你)?(?:能不能|会不会|能否|可以|会|能)?(?:看懂|看明白|明白|理解|懂|学会)(?:了|了吗|没有)?(?:这一笔|这条轨迹|它)?$/.test(q))
    return /(?:能|可以|会)学会/.test(q) ? 'try' : 'understand'
  if (/^(?:你)?(?:能不能|会不会|能否|可以|会|能)(?:学|模仿|画|重画|复现|再画|再来)(?:一下|一次|一遍|这个|它|出来)?$/.test(q)) return 'try'
  if (/^(?:你)?(?:还)?(?:记得|记住了?)(?:它|这个|这一笔|刚才那个)?$/.test(q) || /^(?:它|这个|这一笔)叫什么(?:名字)?$/.test(q)) return 'name'
  if (/^(?:这|这个|那个|它|这一笔|那一笔|这条(?:线|轨迹)?|这个图案|哪一个|哪个|你说哪个|(?:我)?刚才(?:我)?(?:画的)?(?:这个|那个|那一笔|那条线|那条轨迹|的轨迹|的动作)?|我画的)(?:是什么(?:东西|形状|图案)?)?$/.test(q) || /^(?:我)?(?:刚才)?画了什么$/.test(q)) return 'refer'
}
function describeTrace({ s }: Impression) {
  if (s.complexity > 0.75) return '这一笔……转了好多次。'
  if (s.enclosing > 0.62) return '……绕回来了。'
  if (s.direct > 0.94) return '……一条直直的线。'
  return '你画的那一笔……弯过去了。'
}
function understanding(response: Impression, attempt: boolean) {
  if (response.kind === 'watch') return '我看见了……还没看懂。'
  if (response.kind === 'probe' || response.confidence < 0.48) return '……只有一部分。'
  if (attempt) return '我试试。'
  return response.begun ? '好像跟上了。' : '我还在看。'
}

type RecentTrace = { until: number; draw: Drawing; response: Impression; sample?: number }
export class Dialogue {
  private recent?: RecentTrace
  private pending?: { key: number; until: number }
  private context?: { target: number; until: number; meaning: Meaning; sample?: number }
  private last?: Concept
  private clarification?: { word: string; until: number } & ({ id: number } | { trace: RecentTrace })
  private question = 0
  private serial = 0
  private reference = new Map<string, number>()
  invitationUntil = 0
  // This reference lives for one conversation, not in the persisted v3 archive.
  observe(clock: number, draw: Drawing, response: Impression, sample?: number) {
    this.recent = { until: clock + 45, draw, response, sample }
    this.context = undefined
    this.clarification = undefined
  }
  recentTrace(clock: number) {
    if (this.recent && this.recent.until <= clock) this.recent = undefined
    return this.recent
  }
  private contactAfterTrace(r: MorphosisRuntime) {
    return this.context?.meaning === '靠近' && this.context.until > r.clock
  }
  private answerWave(s: string, r: MorphosisRuntime) {
    const intent = waveQuestion(s)
    if (!intent) {
      const memory = s.match(/^(?:你)?还记得(.{1,24}?)(?:吗|么|呢|[？?])+$/)
      if (!memory) return false
      const known = r.profile.mind.words.find((w) => w.word === memory[1] && w.meaning === '轨迹')
      r.express(known && known.confidence >= 0.42 ? '……' + known.word + '。' : '这个名字……我不记得。')
      return true
    }
    this.question = 0
    this.last = undefined
    const trace = this.recentTrace(r.clock)
    if (intent === 'refer' && this.contactAfterTrace(r) && !/笔|画|线|轨迹|图案/.test(s)) {
      r.express(trace ? '你指那一笔，还是刚碰到的地方？' : '……你碰到我了。')
    } else if (!trace) {
      r.express(intent === 'refer' ? '可以指给我看吗？' : '能再示范一次吗？')
    } else if (intent === 'previous') {
      const a = trace.response
      r.express(!a.begun ? '我在看你的笔迹。' : {
        body: '我用身体试了一遍。',
        dust: '我让微粒跟着走了。',
        probe: '我只试了一小段。',
        watch: '我只是看着。',
      }[a.kind])
    } else if (intent === 'refer' || intent === 'name') {
      if (intent === 'refer') this.context = undefined
      const named = r.profile.mind.words.slice().reverse().find((w) =>
        w.meaning === '轨迹' && w.sample === trace.sample && w.confidence >= 0.42)
      r.express(named ? '……' + named.word + '。' : intent === 'name' ? '它还没有名字。' : describeTrace(trace.response))
    } else if (r.blocksInput) r.express('我停着。')
    else r.express(understanding(trace.response, intent === 'try'))
    return true
  }
  event(r: MorphosisRuntime, kind: Cue['kind'], id = 0, sample?: number) {
    if (!r.learning) return
    const m = r.profile.mind
    if (r.view?.kind === 'wave') {
      this.last = undefined
      this.clarification = undefined
      this.question = 0
    }
    if (kind === 'stroke' && sample === undefined) {
      this.context = undefined
      return
    }
    this.context = {
      target: id,
      until: r.clock + 45,
      meaning: kind === 'stroke' ? '轨迹' : kind === 'offer' ? '接力' : '靠近',
      sample,
    }
    if (this.pending && this.pending.until > r.clock) {
      associate(m, this.pending.key, kind, Date.now())
      r.persist()
    }
    this.pending = undefined
    if (r.clock < this.invitationUntil) {
      experience(m, 'signal', 1)
      experience(m, 'initiative', 1)
      this.invitationUntil = 0
    }
  }
  private bind(r: MorphosisRuntime, word: string, meaning: Meaning, sample?: number, rename?: Concept) {
    if (!r.learning) {
      r.note('请先恢复活动并离开回溯区间，再进行教学')
      return
    }
    const m = r.profile.mind
    if (meaning === '轨迹' && !m.traces.some((t) => t.id === sample)) {
      if (m.traces.length >= 48) return r.note('轨迹记忆已满，未保存这次命名。可先忘记一个旧名字，再画一笔。')
      return r.express('这一笔没能留下。能再画一次吗？')
    }
    if (
      !word ||
      (r.view?.kind === 'wave' && (waveQuestion(word) || /^(?:你好|嗨|在吗|你在做什么|再来|重复|模仿|暂停|冻结|慢一点|快一点)/.test(word))) ||
      word.length > 24 ||
      Object.hasOwn(controls, word) ||
      /^(?:停|继续|保持|撤销|展开|收拢|旋转|不要|别|取消|靠近一点|过来|慢慢旋转)|重力|删除|清空|[？?]/.test(
        word,
      )
    )
      return r.note('请换一个不与控制指令重叠的名字（1–24 字）')
    const conflict = m.words.find((v) => v.word === word)
    if (rename && conflict && rename !== conflict) return r.note('这个名字已在使用，原来的关联没有改变。')
    const old = rename ?? conflict
    if (!old && m.words.length >= 96) return r.note('命名已满，本次没有覆盖旧记忆')
    if (
      old &&
      (old.meaning !== meaning || old.sample !== sample) &&
      !confirm('替换「' + word + '」原来的关联？')
    )
      return r.note('保留了原来的关联')
    const item = { word, meaning, confidence: 0.8, ...(sample === undefined ? {} : { sample }) }
    if (old) m.words.splice(m.words.indexOf(old), 1, item)
    else m.words.push(item)
    this.last = item
    this.question = r.clock + 18
    const serial = this.serial
    r.persist()
    void r.store.commit(r.profile).then((ok) => {
      if (this.serial === serial && this.last === item && m === r.profile.mind && this === r.dialogue) {
        if (ok) r.express('我记住了。' + word + '。')
        else r.note('本次会话可用，但未写入本地档案。')
      }
    })
    return true
  }
  private use(r: MorphosisRuntime, c: Concept) {
    if (r.view?.kind === 'wave' && !supportsWaveMeaning(c.meaning)) {
      this.last = undefined
      r.express('这个名字……能再教我一次吗？')
      return
    }
    this.last = c
    if (c.confidence < 0.42) {
      r.express('可以再教我一次吗？')
      return
    }
    if (c.meaning === '接力' || c.meaning === '邀请') {
      r.together(c.word)
      return
    }
    if (c.meaning === '轨迹') {
      const t = r.profile.mind.traces.find((t) => t.id === c.sample)
      if (r.view?.kind === 'wave' && r.blocksInput) r.express('我停着。')
      else if (t) r.reenact(t.path, t.id)
      else r.express('能再画一次吗？')
      return
    }
    if (c.meaning === '靠近') {
      r.guide.say('靠近一点')
      return
    }
    if (['展开', '收拢', '旋转'].includes(c.meaning)) {
      r.guide.say(c.meaning)
      return
    }
    const s = r.world.state,
      list = c.meaning === '液滴' ? s.drops : s.curves.filter((v) => names[v.kind] === c.meaning)
    const one =
      list.find((v) => v.id === this.reference.get(c.word)) ??
      list.find((v) => v.id === r.objectId) ??
      list[0]
    if (one) {
      r.select(one.id)
      r.express('这个吗？', one.id)
    } else if (c.meaning === '外甲') r.rig.contact[r.lastJoint || 12] = 1
    else r.express('我现在没看到它。')
  }
  handle(raw: string, r: MorphosisRuntime) {
    const s = raw
      .replace(/[「」“”《》"\s]/g, '')
      .replace(/[，。！!]+$/, '')
      .replace(/^(?:请你|请|麻烦你)/, '')
    const m = r.profile.mind,
      w = r.world.state,
      task = r.planner.task
    if (!s) return false
    this.pending = undefined
    this.serial++
    r.ui.store.setState({ thought: undefined })
    const q = this.clarification
    if (q && 'trace' in q) this.clarification = undefined
    if (/^(?:不对|错了|不是这样|不是这个|对|对了|就是这样|对，就是这样|没错|是的)$/.test(s) ||
        (q && 'trace' in q && /^(?:是|嗯|那一笔|不是|不)$/.test(s))) {
      const yes = !/^(?:不|错)/.test(s)
      this.clarification = undefined
      if (q && 'trace' in q) {
        if (!yes) r.express('好，先不取名字。')
        else if (q.until <= r.clock || q.trace !== this.recentTrace(r.clock)) r.express('能再示范一次吗？')
        else {
          this.context = undefined
          this.bind(r, q.word, '轨迹', q.trace.sample)
        }
      } else if (q && q.until > r.clock) {
        const known = w.drops.find((b) => b.id === q.id) ?? w.curves.find((v) => v.id === q.id)
        if (yes && known) {
          if (this.bind(r, q.word, 'kind' in known ? names[known.kind] : '液滴'))
            this.reference.set(q.word, q.id)
        } else r.express('指给我看，好吗？')
      } else if (this.last && this.question > r.clock && r.learning) {
        this.last.confidence = limit(this.last.confidence + (yes ? 0.16 : -0.48))
        r.persist()
        r.express(yes ? '好。' : '可以再教我一次吗？')
      } else if (r.agency.intent && r.learning) {
        experience(m, 'initiative', yes ? 1 : 0)
        if (!yes) r.cancelGoal()
        r.persist()
        r.express(yes ? '再来一次？' : '我停下了。')
      } else r.express('你指的是哪一次？')
      return true
    }
    if (
      /(?:别|不要|不用|不想|禁止|先不|不许|无需|不能|不可以|不要再)/.test(s) &&
      /重力|清空|删除|液滴|力场/.test(s)
    ) {
      r.note('未改变当前环境')
      return true
    }
    if (/重力/.test(s) && /[吗呢么？?]|是不是|是否|多少|怎样|如何/.test(s)) {
      r.note(gravityText(w.fields.gravity))
      return true
    }
    if (/^(?:你好|嗨|你好呀|在吗|在不在|NØA|NOA)[啊呀？?]*$/i.test(s)) {
      r.imprint.pulse(r.cursor, 0.65, 'memory')
      r.express('我在。')
      return true
    }
    const wave = r.view?.kind === 'wave'
    if (wave && this.answerWave(s, r)) return true
    if (/^(?:你)?(?:现在|正在|想)?(?:在)?(?:做什么|干什么|干嘛)[呢吗？?]*$/.test(s)) {
      this.question = 0
      this.last = undefined
      r.express(
        r.blocksInput ? '我停着。' : task ? describeTask(task, r.assisted) : r.activityText(),
        task?.ball,
      )
      return true
    }
    if (/^(哪一个|哪个|你说哪个|这个|刚才那个|它呢)[啊呢？?]*$/.test(s)) {
      const id =
        task?.ball || r.objectId || (this.context && this.context.until > r.clock ? this.context.target : 0)
      if (id && r.objectPoint(id)) {
        r.select(id)
        r.express('这个。', id)
      } else r.express('可以指给我看吗？')
      return true
    }
    if (/^(现在呢|接住了吗|好了吗)[？?]*$/.test(s)) {
      if (r.blocksInput) {
        r.express('我停着。')
        return true
      }
      if (task && !s.startsWith('接住')) {
        r.express(describeTask(task, r.assisted), task.ball)
        return true
      }
      r.express(
        task && r.assisted
          ? '还需要一点帮助。'
          : task?.attached
            ? '我托住了。'
            : r.lastResult === '掉落'
              ? '我没有接住。'
              : r.activityText(),
        task?.ball,
      )
      return true
    }
    if (/^(我来帮你|我帮你|一起吧)$/.test(s)) {
      if (!task) r.together()
      r.express('托住它的下方。', r.planner.task?.ball)
      return true
    }
    if (/[?？]|吗$|是否|能不能|可不可以|想不想|^为什么|^怎么/.test(s) ||
        (wave && /什么|是不是|会不会|能否|如何|呢$/.test(s))) {
      r.express('可以示范给我看吗？')
      return true
    }
    if (Object.hasOwn(controls, s)) {
      r.guide.action(controls[s])
      return true
    }
    if (/重力|清空物体|删除物体|力场/.test(s)) {
      r.note('没有改变环境 · 请单独输入明确操作')
      return true
    }
    const teach = s.match(
      /^(?:我说|听到)(.{1,24}?)(?:的时候|时|，)(?:，)?(?:你可以|你就|就|你)?(靠近我?|过来|展开|收拢|旋转)$/,
    )
    const named = s.match(
      /^(?:我们|请你)?(?:把|将)?(刚才.{0,8}?|这次|这个动作|这个信号|这个图案|这个|它|这颗|这条轨迹|这条线|这条|这一笔|那一笔)(?:就)?(?:叫做|叫作|叫|称为|命名为)(.*)$/,
    )
    const rename = wave && s.match(/^(?:把|将)?(.{1,24}?)(?:改名为|改叫)(.{1,24})$/)
    if (rename) {
      const [, from, word] = rename
      const recent = this.recentTrace(r.clock)
      const byReference = /^(它|这个|这一笔|这条轨迹)$/.test(from)
      const choices = m.words.filter((w) => w.meaning === '轨迹' && (byReference
        ? recent && w.sample === recent.sample && !this.contactAfterTrace(r) : w.word === from))
      if (choices.length === 1) this.bind(r, word, '轨迹', choices[0].sample, choices[0])
      else r.express('你想改哪个名字？')
      return true
    }
    if (teach) {
      this.bind(r, teach[1], /靠近|过来/.test(teach[2]) ? '靠近' : (teach[2] as Meaning))
      return true
    }
    if (named) {
      const [, what, word] = named
      if (wave) {
        const recent = this.recentTrace(r.clock)
        if (!recent || what === '这个信号' || what === '这颗') r.express('能再示范一次吗？')
        else if (this.contactAfterTrace(r) && !/笔|线|画|轨迹|图案/.test(what)) {
          this.clarification = { word, trace: recent, until: r.clock + 14 }
          r.express('你指刚才那一笔吗？')
        } else {
          this.context = undefined
          this.bind(r, word, '轨迹', recent.sample)
        }
        return true
      }
      if (what === '这个信号') {
        if (this.invitationUntil > r.clock) this.bind(r, word, '邀请')
        else r.express('能再示范一次吗？')
      } else if (/刚才|这次|动作/.test(what)) {
        const a = this.context
        if (a && a.until >= r.clock) this.bind(r, word, a.meaning, a.sample)
        else r.express('能再示范一次吗？')
      } else {
        const objs = [...w.drops, ...w.curves].filter((o) => o.id > 0)
        const pick =
          objs.find((v) => v.id === r.objectId) ??
          objs.find((v) => dist(r.objectPoint(v.id)!, r.cursor) < 0.23)
        const obj = pick ?? objs[0]
        if (!obj) {
          if (r.lastJoint) this.bind(r, word, '外甲')
          else r.express('你指的是哪个？')
        } else if (!pick && objs.length > 1) {
          this.clarification = { id: obj.id, word, until: r.clock + 14 }
          r.select(obj.id)
          r.express('这个吗？', obj.id)
        } else if (this.bind(r, word, 'kind' in obj ? names[obj.kind] : '液滴'))
          this.reference.set(word, obj.id)
      }
      this.question = r.clock + 18
      return true
    }
    if (/^(?:停|停止|继续|保持|展开|收拢|旋转|撤销|慢慢旋转|靠近一点|过来)$/.test(s)) return false
    if (/^(?:请)?(?:别|不要|不用|不许|禁止|先不)/.test(s) && !/而是|改成|只|，|,/.test(s)) {
      r.note('未执行动作')
      return true
    }
    const concept = m.words.find((x) => x.word === s)
    if (concept) {
      this.question = r.clock + 18
      this.use(r, concept)
      return true
    }
    return false
  }
  unfamiliar(raw: string, r: MorphosisRuntime) {
    if (
      !r.learning ||
      raw.length > 32 ||
      /否|不|没|别|停止|删除|清空|重力|取消|恢复|然后|再|先|，|,|[？?]/.test(raw)
    )
      return false
    return this.notice(cueKey(raw.trim().replace(/[，。！!]+$/, '')), r, true)
  }
  sound(cue: AcousticCue, r: MorphosisRuntime) {
    if (!r.learning || (!cue.frames.length && cue.beats.length < 2)) return
    // Only keep a coarse signature of timing and spectral shape, never samples.
    const rhythm = cue.beats.slice(1, 9).map((b, i) => Math.round((b - cue.beats[i]) / 0.15))
    const bands = (cue.frames[0] ?? [])
      .slice(0, 8)
      .map((_, i) => Math.round((cue.frames.reduce((n, f) => n + (f[i] ?? 0), 0) * 3) / cue.frames.length))
    this.notice(cueKey('sound:' + rhythm.join(',') + '|' + bands.join(',')), r, false)
  }
  private notice(key: number, r: MorphosisRuntime, verbal: boolean) {
    const m = r.profile.mind
    this.pending = { key, until: r.clock + 5 }
    const c = m.cues.find(
      (v) => v.key === key && v.strength > 0.6 && v.count >= 3 && Date.now() - v.last < 30 * 86400000,
    )
    r.bond.life.perceive(0.26, !!c)
    r.imprint.pulse(r.cursor, 0.36, 'memory')
    if (c) {
      r.attend(c.kind)
      if (c.kind === 'offer') r.express('再来一次？')
    } else if (verbal && !m.cues.some((v) => v.key === key)) r.express('我还不明白。')
    return true
  }
}
