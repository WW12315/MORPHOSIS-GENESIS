import type { Point } from '../symbiosis/learning'
import { TAU, lerp, limit, unit, type Drawing, type MimicFrame, type MimicKind, type XY } from './types'

// B-06. The only screen coordinates are the ink and the direction of attention.
// Motion uses a centred, aspect-correct shape and an independent pen clock.
const { abs, atan2, cos, exp, floor, hypot, max, min, sin, PI } = Math
const sq = (x: number) => x * x
const bell = (x: number) => exp(-sq(x))
const smooth = (lo: number, hi: number, x: number) => unit((x-lo)/(hi-lo))
const segments = 80, bands = 160, inkLimit = 2800, dustLimit = 1460
const noShape: XY[] = []
export const particleLimit = 4 * inkLimit + 2 * dustLimit
export const stride = 5 // normalised x, y; diameter (CSS pixels); opacity; palette index
const names = { body: '身体模仿', dust: '忆质复现', probe: '局部试探', watch: '安静观察' }

export function study(raw: readonly Point[], width: number, height: number) {
  if (raw.length < 3 || raw.length > 960 || !(width > 0 && height > 0)) return
  let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity, length=0
  const arc = [0], origin = raw[0].t
  for (let i=0; i<raw.length; i++) {
    const p=raw[i], q=raw[i-1]
    if (!Number.isFinite(p.x+p.y+p.t) || (q && p.t < q.t)) return
    left=min(left,p.x); right=max(right,p.x); top=min(top,p.y); bottom=max(bottom,p.y)
    if (q) { length+=hypot(p.x-q.x,p.y-q.y); arc.push(length) }
  }
  const w=right-left, h=bottom-top, size=max(w,h), cx=(left+right)/2, cy=(top+bottom)/2
  const elapsed=raw.at(-1)!.t-origin
  if (size<16 || length<22 || elapsed<.045) return
  const points: XY[]=[], clock: number[]=[]
  let j=1
  for (let i=0; i<=segments; i++) {
    const d=length*i/segments
    while (j<raw.length-1 && arc[j]<d) j++
    const a=raw[j-1], b=raw[j], f=limit((d-arc[j-1])/max(1e-9,arc[j]-arc[j-1]))
    points.push({x:2*(lerp(a.x,b.x,f)-cx)/size, y:2*(lerp(a.y,b.y,f)-cy)/size})
    const t=(lerp(a.t,b.t,f)-origin)/elapsed
    clock.push(i===segments ? 1 : .94*limit(t)+.06*i/segments)
  }
  // Keep tremor in the pen, but not in the surface of the organism.
  const shape=points.map((p,i)=> i===0 || i===segments ? p : {
    x:.5*p.x+.25*(points[i-1].x+points[i+1].x), y:.5*p.y+.25*(points[i-1].y+points[i+1].y),
  })
  let turns=0, area=0, bend=0, old=0, accent=0
  for (let i=2; i<=segments; i+=2) {
    const p=shape[i-2], q=shape[i], angle=atan2(q.y-p.y,q.x-p.x)
    const delta=atan2(sin(angle-old),cos(angle-old))
    if (i>2) { turns+=abs(delta); bend+=delta }
    old=angle; area+=p.x*q.y-q.x*p.y
    accent+=abs(clock[i]-clock[i-2]-2/segments)
  }
  const dx=shape[segments].x-shape[0].x, dy=shape[segments].y-shape[0].y, gap=hypot(dx,dy)*.5
  const enclosing=(1-smooth(.075,.435,gap))*smooth(.55,3.64,abs(area))*smooth(.20,.59,min(h,w)/size)
  const direct=limit(gap*size/length), complexity=.52*smooth(5,18,turns)+.48*smooth(2.9,7.1,length/size)
  const dir=(abs(dx)>.20 ? dx : abs(dy)>.16 ? dy : area || bend)>=0 ? 1 : -1
  const signature=[w/size,h/size,gap*.73,min(1,turns/14),enclosing,min(1,length/size/5),abs(area)/8]
  for (let i=0; i<=segments; i+=10) signature.push(shape[i].x,shape[i].y)
  return { shape, clock, cx:cx/width, cy:cy/height, size:size/height, length:length/height, aspect:width/height,
    w:w/size, h:h/size, seconds:limit(elapsed,.07,90), dir, complexity, enclosing, direct, accent:limit(accent),
    signature, turn:area>=0 ? 1 : -1, side:raw[0].x>width*.5 ? 1 : -1 }
}

type Study = NonNullable<ReturnType<typeof study>>
type Reply = { s: Study; kind: MimicKind; start: number; duration: number; power: number; known: number;
  confidence: number; begun: boolean; cut?: number }
// A conversation can refer to one response after its particles fade. Share only
// a read-only view, so a switch to reduced motion is reflected in the answer.
export type Impression = Readonly<Pick<Reply, 'kind' | 'confidence' | 'begun'>> & {
  readonly s: Readonly<Pick<Study, 'enclosing' | 'direct' | 'complexity'>>
}
type Grain = XY & { born: number; lift: number; life: number; dx: number; dy: number; angle: number;
  jitter: number; distance: number; size: number; shade: number }
type Trace = { dots: Grain[]; last: XY; end: number; carry: number; step: number }
type Cloud = { dots: Grain[]; reply: Reply; center: XY; radius: number }

function sample(s: Study, u: number): XY {
  const f=limit(u)*segments, i=min(segments-1,floor(f)), a=s.shape[i], b=s.shape[i+1]
  return {x:lerp(a.x,b.x,f-i), y:lerp(a.y,b.y,f-i)}
}
function beat(s: Study, t: number) {
  let lo=0, hi=segments
  while (hi-lo>1) {
    const i=(lo+hi)>>1
    if (s.clock[i]>t) hi=i; else lo=i
  }
  return (lo+limit((t-s.clock[lo])/(s.clock[hi]-s.clock[lo])))/segments
}

// Six values per station: rotation (cos/sin), two transverse offsets, warmth and shear.
// No longitudinal displacement or camera transform is part of this protocol.
function muscles(r: Reply, now: number, drive: Float32Array) {
  const { s, duration, cut }=r, partial=r.kind==='probe', age=(cut??now)-r.start
  const p=limit(age/duration), peak=sin(PI*p)
  const power=r.power*smooth(0,.45,age)*(1-smooth(duration-.06,duration+.88,age))
    *(cut===undefined ? 1 : 1-smooth(0,.48,now-cut))
  if (power<.0001) return false
  const u=beat(s,p), v=sample(s,u), first=sample(s,.39*u), circle=s.enclosing, front=2*u-1
  const relief=min(2.15,1/max(.1,s.h))
  for (let j=0,i=0; j<=bands; j++,i+=6) {
    const a=2*j/bands-1, d=(1+a*s.dir)*.5
    let twist, bend, depth, heat, shear
    if (partial) {
      const q=bell((a-s.side*.7)/.37)
      twist=.26*q*first.x; bend=q*(.154*peak-.107*first.y); depth=.08*q*first.x; heat=.22*q; shear=0
    } else {
      const knot=sample(s,beat(s,limit((p-.24*d)*1.24))), profile=sample(s,d)
      const reach=smooth(-.24,.08,u-d), crest=bell((front-a*s.dir)/.36), back=bell((front-.46-a*s.dir)/.44)
      const curlAt=bell((a-.76*v.x)/.44), arch=a*a-.265
      const rise=.20*crest-.129*back-.235*profile.y*reach*relief-.132*knot.y*relief-.12*s.direct*(1-s.h)*arch*peak
      const curl=.32*arch*(.59+.41*peak)-.139*a+.115*(curlAt-.38)-.147*curlAt*v.y
      const sway=.146*(knot.x*s.h+.43*profile.x*reach)+.10*(crest-back)
      const loopDepth=.398*arch*s.turn*peak+.133*(curlAt-.27)*v.y
      bend=lerp(rise,curl,circle); depth=lerp(sway,loopDepth,circle)
      twist=lerp(.31*(crest-back)*s.dir-.27*profile.y*reach+.125*knot.x,.61*s.turn*a*peak+.32*v.y*curlAt,circle)
      heat=lerp(crest*.29,.31*curlAt,circle); shear=circle*curlAt*v.y
    }
    drive[i]=cos(twist*power); drive[i+1]=sin(twist*power)
    drive[i+2]=power*bend; drive[i+3]=power*depth; drive[i+4]=power*heat; drive[i+5]=power*shear
  }
  return true
}

// Leave the title/control column and the centre of the organism free. Put echoes on
// the opposite side of the available space, not at the hand or the camera target.
function place(s: Study) {
  const wide=s.w>2*s.h
  // Reserve the lower centre for the input even if it opens midway through
  // an echo. Never relocate a cloud that has already started to form.
  const slots=wide ? [[.56,.64],[.46,.153]] : [[.38,.20],[.32,.64],[.825,.735],[.767,.225]]
  let score=-Infinity, x=0, y=0
  for (const [ax,ay] of slots) {
    const dx=max(0,abs(s.cx-ax)*s.aspect-s.w*s.size/2), dy=max(0,abs(s.cy-ay)-s.h*s.size/2)
    const gap=hypot(dx,dy)
    if (gap>score) { x=ax; y=ay; score=gap }
  }
  return { center:{x,y}, radius:wide ? min(.20*s.aspect,.24) : min(.075*s.aspect,.105) }
}

export class MimicryController {
  private time=0
  private seed=64142
  private stamina=1
  private loadBody=0
  private loadDust=0
  private traces: Trace[]=[]
  private clouds: Cloud[]=[]
  private recent: { at: number; signature: number[] }[]=[]
  private pen?: Trace
  private reply?: Reply
  private tail?: Reply
  readonly frame: MimicFrame={active:false, listening:false, progress:0, confidence:0, points:[], fading:false,
    drive:new Float32Array((bands+1)*6), driven:false, particles:new Float32Array(particleLimit*stride),
    inkCount:0, dustCount:0}

  get active() { return !!(this.pen || this.reply) }
  get impression(): Impression | undefined { return this.reply }
  get activity() {
    if (this.pen || (this.reply && !this.reply.begun)) return '观察笔迹'
    return this.reply ? names[this.reply.kind] : undefined
  }
  private random() { return (this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0)/4294967296 }
  private grain(x: number, y: number, born: number, lift: number, life: number, warm: boolean): Grain {
    const angle=this.random()*TAU, k=this.random(), c=this.random()
    return {x,y,born,lift,life,angle,dx:cos(angle),dy:sin(angle),jitter:(this.random()-.5)*(warm?3.7:2.2),
      size:1.55+2.5*k*k, distance:warm?18+this.random()*60:11+this.random()*26,
      shade:(warm?4:0)+(c<.38?0:c<.81?1:c<.93?2:3)}
  }
  private familiarity(s: Study) {
    let matches=0
    for (const {at,signature:v} of this.recent) {
      let error=0
      for (let i=0; i<v.length; i++) error+=sq(v[i]-s.signature[i])
      const loop=min(v[4],s.enclosing)*exp(-7*sq(v[1]-s.signature[1])-5*sq(v[3]-s.signature[3]))
      matches+=max(exp(-.98*error),loop)*exp(-(this.time-at)/175)
    }
    return 1-exp(-.93*matches)
  }
  private choose(s: Study, resting: boolean): Reply {
    const known=this.familiarity(s), rush=smooth(.62,2.85,s.length/s.seconds), rest=resting ? .85 : 0
    const attention=limit(.12+.84*this.stamina-.63*rest+.17*known-.19*s.complexity)
    const kinetic=.52+.23*s.direct+.14*rush+.10*s.accent+.15*(1-s.enclosing)-.32*s.complexity
    const graphic=.37+.34*s.enclosing+.19*(1-rush)+.10*known+.19*s.complexity-.16*s.direct
    const muscle=kinetic+.11*this.stamina+.17*known*s.enclosing-.66*this.loadBody-.19*rest+.046*sin(.78*this.time+.38)
    const grains=graphic+.09*attention-.88*this.loadDust+.045*cos(.61*this.time)
    const hard=s.complexity+.30*rush-.34*known
    let kind: MimicKind=muscle>=grains?'body':'dust'
    if (attention<.32 || s.size<.041 || hard>1.1) kind='watch'
    else if (hard>.82 || s.size<.093 || attention<.53 || max(muscle,grains)<.39) kind='probe'
    const wait=.82+.48*s.complexity+.25*(1-attention)+.31*(1-known)+.23*rest
    const duration=kind==='watch'?1.36:kind==='probe'?1.78:limit(1.5+s.seconds*.63+.44*s.complexity,2.25,5.1)
    return {s,kind,known,start:this.time+wait,duration,begun:false,power:.74+.26*attention,
      confidence:limit(attention-.51*hard+.15*known)}
  }
  private begin(r: Reply) {
    r.begun=true
    if (r.kind==='body' || r.kind==='probe') {
      this.loadBody=min(1.4,this.loadBody+(r.kind==='body' ? .86 : .16))
      this.stamina=max(.13,this.stamina-(r.kind==='body' ? .21 : .045))
    } else if (r.kind==='dust') {
      this.loadDust=min(1.4,this.loadDust+.94); this.stamina=max(.13,this.stamina-.165)
      const {s}=r, dots: Grain[]=[], n=Math.round(limit(395*s.length/s.size,400,dustLimit))
      const rough=(1-.76*r.known)*(.034+.026*s.complexity), offset=1.4*s.dir+s.length
      for (let i=0; i<n; i++) {
        const u=i/(n-1), p=sample(s,u), l=TAU*u, k=min(segments-1,floor(u*segments))
        const x=p.x+rough*(sin(2*l+offset)+.57*cos(5*l)), y=p.y+rough*(.76*cos(3*l+offset)-.62*sin(2*l))
        const t=lerp(s.clock[k],s.clock[k+1],u*segments-k)*.81+u*.19, lag=.18*this.random()
        dots.push(this.grain(x,y,t*(r.duration-.24)+lag, r.duration+1.05+.38*sin(5*t+.7)+2*lag,1.14+.46*this.random(),true))
      }
      this.clouds.push({reply:r,dots,...place(s)})
      if (this.clouds.length>2) this.clouds.shift()
    }
  }
  release() {
    if (this.pen) this.pen.end=this.time
    this.pen=undefined
  }
  interrupt() {
    this.release()
    const r=this.reply
    if (r?.begun) {
      r.cut=this.time
      if (r.kind==='body' || r.kind==='probe') this.tail=r
    }
    this.reply=undefined
  }
  reset() {
    this.interrupt(); this.tail=undefined
    this.stamina=1; this.loadBody=this.loadDust=0
    this.time=0; this.seed=64142
    this.traces=[]; this.clouds=[]; this.recent=[]
    this.advance(0,1,1,false,false)
  }
  track(p: Point, first: boolean, width: number, height: number) {
    if (!Number.isFinite(p.x+p.y) || !(width>0 && height>0)) return
    const end={x:limit(p.x/width,-1,2), y:limit(p.y/height,-1,2)}
    if (first || !this.pen) {
      this.interrupt()
      this.pen={dots:[],last:end,carry:0,end:Infinity,step:max(1.25/height,.00175)}
      this.traces.push(this.pen)
      if (this.traces.length>4) this.traces.shift()
      return
    }
    const m=this.pen, dx=end.x-m.last.x, dy=end.y-m.last.y, d=hypot(dx*width/height,dy)
    if (!d) return
    // Thin the whole line, never truncate the latest segment of a long gesture.
    while (m.dots.length+Math.ceil(d/m.step)>inkLimit) {
      m.dots=m.dots.filter((_,i)=>!(i&1)); m.step*=2
    }
    let i=m.carry
    for (; i<d && m.dots.length<inkLimit; i+=m.step) {
      const k=m.dots.length, chaos=.5+.22*sin(.039*k)+.17*cos(.117*k)+.10*sin(.008*k+1.1)
      m.dots.push(this.grain(m.last.x+dx*i/d,m.last.y+dy*i/d,this.time,.85+chaos*.8+.34*this.random(),1.1+.9*this.random(),false))
    }
    m.carry=i-d; m.last=end
  }
  present(raw: readonly Point[], w: number, h: number, resting=false) {
    this.interrupt()
    const s=study(raw,w,h)
    if (!s) return
    this.reply=this.choose(s,resting)
    this.recent.unshift({at:this.time,signature:s.signature})
    if (this.recent.length>5) this.recent.pop()
    return this.reply.kind
  }
  replay(d: Drawing, w: number, h: number, resting=false) {
    // Archives store a unit shape, not the original desktop or a camera position.
    const raw=d.points.map(p=>({x:w*.61+p.x*h*.14, y:h*(.47+p.y*.14), t:p.t*d.duration}))
    return this.present(raw,w,h,resting)
  }
  private put(p: Grain, x: number, y: number, size: number, alpha: number, warm: boolean) {
    const frame=this.frame, out=frame.particles, i=(frame.inkCount+frame.dustCount)*stride
    if (alpha<=.001 || i>=out.length) return
    out[i]=x; out[i+1]=y; out[i+2]=size*p.size; out[i+3]=alpha; out[i+4]=p.shade
    if (warm) frame.dustCount++; else frame.inkCount++
  }
  private ink(m: Trace, w: number, h: number, scale: number, reduced: boolean) {
    const elapsed=this.time-m.end
    for (const p of m.dots) {
      const f=limit((elapsed-p.lift)/p.life)
      if (f>=1) continue
      const g=reduced?0:sq(1-unit((this.time-p.born)/.22)), fade=f*f, drift=reduced?0:fade
      const spread=p.jitter+g*8+(reduced?0:p.distance*(.46*f+.78*fade))
      const x=p.x+scale*(p.dx*spread+drift*9*sin(4.4*f+p.angle))/w
      const y=p.y+scale*(p.dy*spread-drift*31+6*drift*cos(p.angle*3+f*3))/h
      this.put(p,x,y,scale*(1-.51*f),(1-fade)*(.96-.53*g),false)
    }
  }
  private dust(c: Cloud, w: number, h: number, scale: number) {
    const r=c.reply, t=(r.cut??this.time)-r.start
    for (const p of c.dots) {
      const age=t-p.born
      if (age<-.46) continue
      const cut=r.cut===undefined ? 0 : limit((this.time-r.cut)/(.28+.25*p.life))
      const f=max(cut,limit((t-p.lift)/p.life))
      if (f>=1) continue
      const join=unit((age+.46)/.51), loose=1-join, fade=f*f, spread=p.jitter+(loose*loose+fade*.57)*p.distance
      const x=c.center.x+(c.radius*h*p.x+scale*(p.dx*spread+loose*10*p.dy+1.08*sin(p.angle+2*t)))/w
      const y=c.center.y+c.radius*p.y+scale*(p.dy*spread-loose*13*p.dx-fade*24+.91*cos(p.angle+t))/h
      this.put(p,x,y,scale*(.72+.42*join-.38*f),(1-fade)*(.21+.76*join)*smooth(-.46,-.28,age),true)
    }
  }
  advance(dt: number, w: number, h: number, resting=false, reduced=false): MimicFrame {
    const f=this.frame, step=max(0,dt), recovery=step*(resting?1.9:1)
    w=max(w,1); h=max(h,1)
    this.time+=step
    this.stamina=lerp(this.stamina,1,1-exp(-recovery*.026))
    this.loadBody*=exp(-recovery*.049); this.loadDust*=exp(-recovery*.055)
    if (this.tail?.cut!==undefined && this.time-this.tail.cut>=.48) this.tail=undefined
    if (this.reply) {
      const r=this.reply, t=this.time-r.start
      // Reduced-motion mode keeps the captured ink but suppresses dynamic body drive.
      if (reduced && r.kind !== 'watch') { r.kind='watch'; r.duration=1.36 }
      if (t>=0 && !r.begun) this.begin(r)
      if (t>r.duration+(r.kind==='dust'?3.48:r.kind==='watch' ? .12 : .94)) this.reply=undefined
    }
    const r=this.reply, t=r ? this.time-r.start : 0
    f.active=this.active; f.listening=!!this.pen || !!r && !r.begun
    f.kind=r?.kind; f.progress=r ? limit(t/r.duration) : 0; f.confidence=r?.confidence??0
    f.points=r?.s.shape??noShape; f.fading=!!r && t>=r.duration
    f.focus=this.pen?.last ?? (r && (!r.begun || r.kind==='watch') ? {x:r.s.cx,y:r.s.cy} : undefined)
    const motion=r?.begun ? r : this.tail
    f.driven=!reduced && !!motion && (motion.kind==='body' || motion.kind==='probe') && muscles(motion,this.time,f.drive)
    f.inkCount=f.dustCount=0
    const scale=limit(h/900,.92,1.45)
    for (let i=this.traces.length-1; i>=0; i--) if (this.time-this.traces[i].end>=4.4) this.traces.splice(i,1)
    for (const m of this.traces) this.ink(m,w,h,scale,reduced)
    for (let i=this.clouds.length-1; i>=0; i--) {
      const {reply:r}=this.clouds[i]
      if (reduced || this.time>r.start+r.duration+3.48 || (r.cut!==undefined && this.time-r.cut>.7)) this.clouds.splice(i,1)
    }
    for (const c of this.clouds) this.dust(c,w,h,scale)
    return f
  }
}
