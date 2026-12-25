import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Vector3 } from 'three'

registerHooks({
  resolve(s,c,next) {
    return next(s.startsWith('.') && c.parentURL?.endsWith('.ts') && !s.endsWith('.ts') ? s+'.ts' : s,c)
  },
})
const { WaveSurface, decodeWave, U, V, count } = await import('../src/scene/waveBody.ts')
const { initialFrame } = await import('../src/state.ts')
const { spineCount } = await import('../src/runtime/types.ts')
const source = readFileSync(new URL('../src/scene/wave04.bin', import.meta.url))
const data = source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength)
const frame = () => ({ ...initialFrame(), runtime: { offsets: new Float32Array(spineCount * 4) } })
const surface = () => new WaveSurface(data)

test('04 uses the approved mesh, not a procedurally substituted primitive', () => {
  assert.equal(createHash('sha256').update(source).digest('hex'), 'f38440994e28f1c8b10fb9da886cf9107c93f5bcf9b50fe0c4b0d226a30e22f8')
  assert.equal(decodeWave(data).length, 15080 * 4)
  assert.throws(() => decodeWave(data.slice(0,-4)))
  const corrupt = data.slice(0)
  new Float32Array(corrupt)[7] = NaN
  assert.throws(() => decodeWave(corrupt))
})

test('all 135 compatibility slots point to distinct valid vertices in archive order', () => {
  const wave=surface()
  assert.equal(wave.anchors.length,135)
  assert.equal(new Set(wave.sites).size,135)
  for (const [i,j] of wave.anchors.entries()) {
    const k=wave.sites[i]
    assert.equal(j.id,i+1)
    assert.equal(j.organ, i<54?'shell':i<104?'gill':i<131?'vane':'shield')
    assert(k>=0 && k<count)
    assert.deepEqual([j.x,j.y,j.z],Array.from(wave.positions.subarray(3*k,3*k+3)))
  }
})

test('closed, outward-facing manifold after welding only the two texture poles', () => {
  const {faces,positions:p}=surface(), edges=new Map()
  const weld=k=>k<V?0:k>=U*V?U*V:k
  assert.equal(faces.length/3,29744)
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),cross=new Vector3()
  let volume=0
  for (let i=0;i<faces.length;i+=3) {
    const x=weld(faces[i]),y=weld(faces[i+1]),z=weld(faces[i+2])
    for(const [u,v] of [[x,y],[y,z],[z,x]]){
      assert.notEqual(u,v)
      const key=Math.min(u,v)*count+Math.max(u,v)
      const entry=edges.get(key)??[0,0]
      entry[0]++; entry[1]+=u<v?1:-1
      edges.set(key,entry)
    }
    a.fromArray(p,x*3);b.fromArray(p,y*3);c.fromArray(p,z*3)
    volume+=a.dot(cross.crossVectors(b,c))/6
    assert(cross.crossVectors(b.sub(a),c.sub(a)).length()>1e-10)
  }
  assert(volume>0)
  for (const [number,balance] of edges.values()) assert(number===2 && balance===0)
  assert.equal((U-1)*V+2-edges.size+faces.length/3,2)
})

test('breathing, approach, touch and rest preserve normals and closed ends', () => {
  const wave=surface(),f=frame(),start=wave.positions.slice()
  for(let tick=0;tick<124;tick++){
    f.runtime.resting=tick>=65
    if(tick===10)wave.touch(52*V+26,new Vector3(0,0,1))
    for(let i=0;i<spineCount;i++)f.runtime.offsets[i*4+1]=.55*Math.sin(.1*tick+i*.25)
    wave.advance(.05,f,tick<30?54*V+24:-1,1)
    if(tick%12===0){
      assert(wave.positions.every(Number.isFinite) && wave.glow.every(Number.isFinite))
      for(let i=0;i<count;i++){
        const n=wave.normals,p=wave.positions,l=i*3
        assert(Math.abs(Math.hypot(n[l],n[l+1],n[l+2])-1)<1e-5)
        if (i<V || i>=U*V) for(let j=0;j<3;j++)assert.equal(p[l+j],p[l-(i%V)*3+j])
      }
    }
  }
  assert(wave.rest>.9 && wave.phase>.01)
  assert.notDeepEqual(wave.positions,start)
})

test('a press yields local light and displacement, not a whole-body translation', () => {
  const a=surface(),b=surface(),f=frame(),k=67*V+26
  a.touch(k,new Vector3(0,0,1))
  a.advance(.063,f,-1,0);b.advance(.063,f,-1,0)
  const delta=i=>new Vector3().fromArray(a.positions,i*3).distanceTo(new Vector3().fromArray(b.positions,i*3))
  assert(a.glow[k]>.3 && a.glow[0]<.001)
  assert(delta(k)>.025 && delta(0)<.001)
  for(let i=0;i<40;i++)a.advance(.07,f,-1,0)
  assert.equal(Math.max(...a.glow),0)
})

test('time freeze, still capture and reduced motion are stable and resume cleanly', () => {
  const w=surface(),f=frame()
  w.advance(.03,f,-1,0)
  const snapshot=w.positions.slice(),phase=w.phase,clock=w.time
  f.runtime.still=true
  w.advance(.3,f,144,1)
  f.runtime.still=false; f.reduced=true
  w.advance(.05,f,48,1)
  f.reduced=false
  w.advance(0,f,-1,0)
  assert.equal(w.time,clock);assert.equal(w.phase,phase);assert.deepEqual(snapshot,w.positions)
  w.advance(3,f,-1,0)
  assert(w.time>clock && w.time-clock<.076)
})

test('camera shifts and Shift samples never become wave mesh coordinates', () => {
  const a=surface(),b=surface(),f=frame()
  for(let i=0;i<9;i++){
    a.advance(.04,f,-1,0)
    b.advance(.04,{...f,panX:316,panY:-127,yaw:1.52,trail:[{x:770,y:231},{x:410,y:610}]},-1,0)
  }
  assert.deepEqual(a.positions,b.positions)
})
