import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
registerHooks({ resolve(s,c,next) { return next(s.startsWith('.') && c.parentURL?.endsWith('.ts') && !s.endsWith('.ts') ? s + '.ts' : s,c) } })
const { MimicryController, study, particleLimit, stride } = await import('../src/runtime/mimicry.ts')
const { WaveSurface, U, V, count } = await import('../src/scene/waveBody.ts')
const { resample } = await import('../src/symbiosis/learning.ts')
const { MemoryField } = await import('../src/scene/memoryField.ts')
const { initialFrame } = await import('../src/state.ts')
const W=1440,H=900
const path=(fn,n=81,duration=1.2)=>Array.from({length:n},(_,i)=>{
  const t=i/(n-1),[x,y]=fn(t)
  return {x,y,t:t*duration}
})
const wave=path(t=>[360+680*t,660+70*Math.sin(3*Math.PI*t)])
const circle=path(t=>[1130+112*Math.cos(2*Math.PI*t),620+112*Math.sin(2*Math.PI*t)])
const small=path(t=>[820+53*t,220+6*t])
const scribble=path(t=>[720+150*Math.cos(13*t),420+115*Math.sin(33*t)])
const ink=(c,raw)=>raw.forEach((p,i)=>c.track(p,i===0,W,H))
const offer=(c,raw)=>{ ink(c,raw); c.release(); return c.present(raw,W,H) }
const advance=(c,dt)=>c.advance(dt,W,H)
const data=readFileSync(new URL('../src/scene/wave04.bin',import.meta.url))
const surface=()=>new WaveSurface(data.buffer.slice(data.byteOffset,data.byteOffset+data.length))
const frame=mimic=>({...initialFrame(),runtime:{offsets:new Float32Array(324),mimic}})

test('shape is centred, equal-arc and aspect correct; changing the pen clock preserves only the shape',()=>{
  const a=study(circle,W,H)
  const b=study(circle.map(p=>({x:2*p.x-330,y:2*p.y+7,t:p.t*p.t+2})),W*2,H*2)
  assert(a && a.shape.length===81 && a.clock.length===81)
  for(let i=0;i<81;i++){
    assert(Math.hypot(a.shape[i].x-b.shape[i].x,a.shape[i].y-b.shape[i].y)<1e-10)
    if(i)assert(b.clock[i]>b.clock[i-1])
  }
  assert(Math.abs(a.clock[40]-b.clock[40])>.16)
  assert(a.enclosing>.8 && a.complexity<.2 && a.direct<.01)
  assert(study(scribble,W,H).complexity>.9)
})

test('invalid, short, backwards-time or nonfinite gestures never elicit a reply',()=>{
  const c=new MimicryController()
  for(const raw of [[],circle.slice(0,2),path(t=>[20+t,35],3),path(t=>[20+t*99,35],4,.02),
    [...wave].reverse(),[...wave,{x:Infinity,y:4,t:2}]]) {
    assert.equal(c.present(raw,W,H),undefined)
    assert(!advance(c,.3).active)
  }
})

test('four responses are chosen by gesture, attention and recent effort, not by a fixed cycle',()=>{
  for(const [raw,kind] of [[wave,'body'],[circle,'dust'],[small,'probe'],[scribble,'watch']]){
    const c=new MimicryController()
    assert.equal(offer(c,raw),kind)
    const waiting=advance(c,.3)
    assert(waiting.listening && !waiting.driven && !waiting.dustCount && waiting.focus)
    const active=advance(c,1.8)
    assert.equal(active.driven,kind==='body'||kind==='probe')
    assert.equal(active.dustCount>0,kind==='dust')
    assert.equal(!!active.focus,kind==='watch')
    assert(!advance(c,10).active)
  }
  const c=new MimicryController()
  assert.equal(offer(c,circle),'dust'); advance(c,5.5)
  assert.equal(offer(c,circle),'body'); advance(c,2.3)
  assert(c.frame.driven)
  c.reset(); assert.equal(offer(c,circle),'dust')
  assert.equal(new MimicryController().present(wave,W,H,true),'probe')
})

test('user ink and echo accumulate and scatter grain by grain, in different locations and colours',()=>{
  const c=new MimicryController()
  offer(c,circle)
  const waiting=advance(c,.3), initial=waiting.inkCount
  assert(initial>200 && !waiting.dustCount)
  const both=advance(c,1.15), early=both.dustCount
  assert(early>0 && both.inkCount===initial)
  const mid=advance(c,1.35)
  assert(mid.inkCount>0 && mid.inkCount<initial && mid.dustCount>early)
  const alpha=new Set()
  for(let i=0; i<mid.inkCount+mid.dustCount; i++) {
    const off=i*stride, x=mid.particles[off], a=mid.particles[off+3], shade=mid.particles[off+4]
    if(i<mid.inkCount){assert(x>.6 && shade<4); alpha.add(Math.round(100*a))}
    else assert(x<.56 && shade>=4)
  }
  assert(alpha.size>12)
  const echo=advance(c,1.6), full=echo.dustCount
  assert(echo.fading && echo.inkCount===0 && full>900)
  const later=advance(c,1.72)
  assert(later.dustCount>0 && later.dustCount<full)
  advance(c,1.8);assert(!c.active && !c.frame.dustCount)
})

test('new input interrupts the previous interpretation, not its ink or its already visible dust',()=>{
  const c=new MimicryController()
  offer(c,circle);advance(c,1.75)
  const before=c.frame.inkCount, dust=c.frame.dustCount
  ink(c,small); const fresh=advance(c,.05)
  assert(fresh.listening && !fresh.kind && fresh.inkCount>before && fresh.dustCount>0 && fresh.dustCount<=dust)
  c.release();advance(c,.78)
  assert(!c.active && !c.frame.dustCount && c.frame.inkCount>0)
  advance(c,5);assert(!c.frame.inkCount)
})

test('each long stroke is thinned, only four survive; the GPU range shrinks back to zero',()=>{
  const c=new MimicryController(), field=new MemoryField()
  const many=path(t=>[260+900*t,650+Math.sin(t*80)*120],960,12)
  for(let i=0;i<12;i++){
    ink(c,many);c.release();const f=advance(c,.01)
    assert(f.inkCount>1000 && f.inkCount<=2800*Math.min(i+1,4))
    assert.equal(f.particles.length,particleLimit*stride)
    assert(f.particles.every(Number.isFinite))
    field.update(frame(f),0,W,H)
    assert(field.trail.isPoints && field.trail.visible)
    assert.equal(field.trail.geometry.drawRange.count,f.inkCount)
  }
  field.update(frame(advance(c,5)),0,W,H)
  assert(!field.trail.visible && field.trail.geometry.drawRange.count===0)
})

test('body drive varies across sections; camera, total mesh position and welded poles are independent',()=>{
  const a=surface(),b=surface(),base=surface(),c=new MimicryController()
  offer(c,wave);const m=advance(c,2.2)
  assert(m.driven && m.drive.length===161*6 && m.drive.every(Number.isFinite))
  const f=frame(m), shifted={...frame(m),panX:386,panY:-143,yaw:1.6,pitch:-.4,zoom:1.8}
  a.advance(.04,f,-1,0);b.advance(.04,shifted,-1,0);base.advance(.04,frame(),-1,0)
  assert.deepEqual(a.positions,b.positions)
  assert.deepEqual([shifted.panX,shifted.panY,shifted.zoom],[386,-143,1.8])
  let low=Infinity,high=-Infinity
  for(let k=0;k<count;k++){
    assert.equal(a.positions[3*k],base.positions[3*k])
    const change=a.positions[3*k+1]-base.positions[3*k+1]
    low=Math.min(low,change);high=Math.max(high,change)
    if(k<V||k>=U*V)for(let j=0;j<3;j++)assert.equal(a.positions[3*k+j],a.positions[3*(k-k%V)+j])
  }
  assert(low<-.025 && high>.025 && Math.max(...a.glow)>.1)
})

test('probe affects one side only; watch does not drive the tissue or reproduce a shape',()=>{
  const c=new MimicryController();offer(c,small);const f=advance(c,2.12)
  assert(f.driven && f.drive[6*135+4]>.1 && f.drive[6*24+4]<.001)
  c.reset();offer(c,scribble)
  for(let i=0;i<90;i++){
    const v=advance(c,.05);assert(!v.driven && !v.dustCount)
  }
})

test('freezing holds every particle; resuming, reducing motion and cancellation have bounded tails',()=>{
  const c=new MimicryController();offer(c,circle);const f=advance(c,1.68), before=f.particles.slice(), p=f.progress
  advance(c,0);assert.deepEqual(c.frame.particles,before);assert.equal(c.frame.progress,p)
  advance(c,.2);assert(c.frame.progress>p)
  c.advance(.08,W,H,false,true);assert.equal(c.frame.kind,'watch');assert(!c.frame.driven&&!c.frame.dustCount)
  advance(c,6);assert(!c.active&&!c.frame.inkCount)
  offer(c,wave);advance(c,2);assert(c.frame.driven)
  c.interrupt();advance(c,.05);assert(c.frame.driven);advance(c,.5);assert(!c.frame.driven)
})

test('archive replay uses the normalised gesture once; it cannot create another user stroke',()=>{
  const c=new MimicryController(), d=resample(wave), original=structuredClone(d)
  assert.equal(c.replay(d,1920,1080),'body')
  const f=c.advance(2,1920,1080)
  assert(f.driven && !f.inkCount && f.points.length===81)
  c.advance(9,1920,1080);assert(!c.active&&!c.frame.driven)
  assert.deepEqual(d,original)
})
