import * as T from 'three'
import type { Frame } from '../state'
import { defineJoint, follow, lerp, limit, unit, spineCount, type JointDefinition } from '../runtime/types'

// B-04 / B-06: cosine-spaced longitudinal stations, periodic transverse sections.
// The fourth component is intrinsic occlusion, not a homogeneous coordinate.
export const U = 144, V = 104, count = (U + 1) * V
const { sin, cos, exp, sqrt, PI, abs } = Math
const sq = (x: number) => x * x
const ring = (t: number) => Math.round(U * Math.acos(1 - 2 * limit(t)) / PI)
const gaussian = (x: number) => exp(-x * x)
const mixRate = (x: number, to: number, speed: number, dt: number) => follow(x, to, speed, dt)
export function decodeWave(buffer: ArrayBuffer) {
  if (buffer.byteLength !== count * 16) throw new Error('行波模型长度不正确')
  const data = new Float32Array(buffer)
  for (let i = 0; i < data.length; i++) {
    if (!Number.isFinite(data[i]) || abs(data[i]) > 2) throw new Error('行波模型包含无效坐标')
  }
  return data
}

export class WaveSurface {
  readonly positions = new Float32Array(3 * count)
  readonly normals = new Float32Array(3 * count)
  readonly glow = new Float32Array(count)
  readonly tissue = new Float32Array(4 * count)
  readonly faces = new Uint16Array(6 * (U - 1) * V)
  readonly anchors: JointDefinition[] = []
  readonly sites: number[] = []
  readonly base: Float32Array
  private cosPhase = new Float32Array(count)
  private sinPhase = new Float32Array(count)
  private curl = new Float32Array(count)
  private activation = new Float32Array(U + 1)
  private stimulus = new T.Vector3(0, 0, 0)
  private normal = new T.Vector3(0, 0, 1)
  private touched = -1
  private since = 10
  private ready = false
  private clock = 0
  get time() { return this.clock }
  private focus = 0
  private warm = 0
  private hearing = 0
  private extension = 0
  phase = 0.014
  breath = 0
  rest = 0
  constructor(data: ArrayBuffer) {
    this.base = decodeWave(data)
    let n = 0
    for (let i = 0; i <= U; i++) {
      const u = -cos(i * PI / U)
      for (let j = 0; j < V; j++) {
        const k = i * V + j, l = k * 4, a = j * 2 * PI / V
        const x = this.base[l], z = this.base[l + 2]
        const w = (0.21 + 0.79 * Math.max(0, 1 - x * x)) * (1 - 0.37 * z * z)
        const phi = 4.28 * x + 0.772 + 1.4 * z - 0.13 * sin(z * 4.5)
        this.cosPhase[k] = w * cos(phi)
        this.sinPhase[k] = w * sin(phi)
        this.curl[k] = sin(3.62 * x - 0.48) * z
        // Interpolate a unit circle instead of introducing a visible UV seam.
        this.tissue.set([u, cos(a), sin(a), this.base[l + 3]], l)
        this.positions.set(this.base.subarray(l, l + 3), 3 * k)
        if (i === U) continue
        const b = k + V, c = i * V + (j + 1) % V
        // Collapse the zero-area triangle at each pole, not its actual cap.
        if (i > 0) { this.faces[n++] = k; this.faces[n++] = c; this.faces[n++] = b }
        if (i < U - 1) { this.faces[n++] = c; this.faces[n++] = c + V; this.faces[n++] = b }
      }
    }
    // Preserve the v3 slot groups without allocating the old plates, limbs or skeleton.
    const add = (t: number, v: number, type: JointDefinition['organ']) => {
      const k = ring(t) * V + Math.round(v * V) % V
      this.sites.push(k)
      this.anchors.push(defineJoint(this.sites.length, type, new T.Vector3().fromArray(this.positions, 3*k), t))
    }
    const cuts = [.007, .051, .111, .212, .356, .471, .546, .627, .71, .776, .846, .898, .935, .961, .982]
    for (let i = 0; i < cuts.length - 1; i++) {
      for (let j = 0; j < (i === cuts.length - 2 ? 2 : 4); j++) add((cuts[i]+cuts[i+1])/2, .03+j*.25, 'shell')
    }
    for (let j = 0; j < 50; j++) add(.034 + .891*j/49, j % 2 ? .34 : .22, 'gill')
    for (let j = 0; j < 27; j++) add(.105 + j*.0233, j % 2 ? .66 : .8, 'vane')
    for (const t of [.26,.365,.596,.746]) add(t,.48,'shield')
    this.updateNormals()
  }
  touch(k: number, view: T.Vector3) {
    if (k < 0 || k >= count || !Number.isInteger(k)) return
    this.touched = k
    this.normal.copy(view).normalize()
    this.since = 0
  }
  advance(dt: number, frame: Frame, near: number, strength: number) {
    const r = frame.runtime
    const h = frame.reduced || r?.still ? 0 : limit(dt, 0, .075)
    if (!h && this.ready) return false
    this.ready = true
    this.clock += h
    const t = this.clock
    this.since += h
    if (this.since > 2.38) this.touched = -1
    const age = this.since, pulse = this.touched >= 0
    if (!Number.isInteger(near) || near >= count) near = -1
    if (near >= 0) {
      const k = 4 * near, f = this.focus < .02 ? 1 : 1-exp(-h*5)
      this.stimulus.x = lerp(this.stimulus.x, this.base[k], f)
      this.stimulus.y = lerp(this.stimulus.y, this.base[k+1], f)
      this.stimulus.z = lerp(this.stimulus.z, this.base[k+2], f)
    }
    this.focus = mixRate(this.focus, near < 0 ? 0 : limit(strength), 4, h)
    this.rest = mixRate(this.rest, r?.resting && !pulse ? 1 - .27 * this.focus : 0, 1.48, h)
    const rest = this.rest, beat = 1-.885*rest, awake = beat*(1-.61*this.focus)
    const rb = .945*t+.42*sin(.822*t-.2)+.36*sin(.46*t+1.31)
    const b = this.breath = .61*sin(rb)+.31*sin(.44*t+.05)+.095*sin(2*rb-.58)
    const pause = unit((sin(.493*t+.77*sin(.193*t)+.34*sin(1.62*t)-.71)-.56)/.37)*.92
    const pace = .65+.27*sin(.434*t+.49)+.22*cos(.937*t)+.28*sin(1.67*t+.76)
    this.phase += h*(1-.90*rest)*Math.max(.1, 1-.81*this.focus-.52*gaussian((age-.22)*2.72)) * Math.max(.017,pace*(1-pause))
    const sweep = cos(this.phase), roll = sin(this.phase), a = (.095+.022*sin(.634*t))*(1-.88*rest)
    const a1 = a*(sweep-1)-.092*rest+.017*b*beat, a2 = -a*roll
    const rebound = pulse ? (1-exp(-age*34))*exp(-age*2.5)*cos(7.49*age-.59) : 0
    const wake = pulse ? (1-exp(-age*22))*exp(-age*1.46) : 0, front=.061+.86*age
    // Existing open/fold cues feed one smooth tissue tension, never 54 plates.
    let tension = 0
    if (r?.drive) for (let id = 1; id <= 54; id++) tension += r.drive[id * 4] / 54
    this.extension = mixRate(this.extension, limit(tension,-.28,1), 5.4, h)
    const fill=1+.052*b*beat-.149*rest+.046*this.focus-.08*this.extension
    const side=.048*beat*sin(.874*t)*cos(.71*t), bow=.072*beat*sin(.54*t+.13)
    const sx=1-.219*rest+.024*b*beat+.067*this.extension, sz=1-.18*rest+.044*b*beat+.14*this.extension
    const stretch=.05*awake*sin(.84*t-.07), forward=.077*awake*sin(.579*t), twist=.071*beat*cos(.853*t-.4)
    const n=this.normal, tip=this.stimulus, out=this.positions, base=this.base
    const response=r?.mimic?.driven ? r.mimic.drive : undefined
    const bands=response ? response.length/6-1 : 0
    let hitX=0, hitY=0, hitZ=0
    // Smooth input across sections: one observation can never tear a ring apart.
    this.warm = mixRate(this.warm, limit(frame.impulse || 0), 6, h)
    const volume = limit(((r?.warmth ?? 0) - .1) * 2.4)
    this.hearing = mixRate(this.hearing, volume, volume > this.hearing ? 14 : 5, h)
    for (let i=0;i<=U;i++) {
      const u=.5+.5*this.tissue[i*V*4]
      const a = u*(spineCount-1), lo = Math.floor(a), hi = Math.ceil(a)
      const bend = r ? lerp(r.offsets[lo*4+1], r.offsets[hi*4+1], a-lo) : 0
      this.activation[i]=mixRate(this.activation[i], limit(bend,-1,1)*.044, 8,h)
    }
    // Project the impulse centre through the current pose before applying the ripple.
    for(let slot=pulse?-1:0;slot<count;slot++) {
      const k=slot<0?this.touched:slot, l=4*k, x=base[l],y=base[l+1],z=base[l+2]
      let dy=a1*this.cosPhase[k]+a2*this.sinPhase[k]+bow*this.curl[k]+forward*x*z+twist*z*z*x
      dy+=rest*(.24*x*x-.154-.221*x*x*x+.092*z*z)+side*(x-.86*x*x*x)+this.activation[Math.floor(k/V)]
      let Z=z*(sz+.032*x*beat*sweep)+stretch*(.66-x*x)+.056*y*rest
      let X=x*sx+.048*rest*Z+.039*beat*roll*Z*Z, Y=y*fill+dy, light=0
      if(this.focus>.001) {
        const ds=sq(x-tip.x)+.82*sq(z-tip.z)+.67*sq(y-tip.y), q=exp(-ds*4.52)*this.focus
        X+=q*.055*tip.x; Y+=q*.125; Z+=q*.053*tip.z
        light=q*q*(.37+.11*cos(4.83*t-5.9*ds))
      }
      // Twist the current cross-section, not the mesh or its centre. Apply before
      // touch so a press and the touched vertex always share the same pose.
      if(response) {
        const station=limit(.5+.47*X)*bands, j=Math.min(bands-1,Math.floor(station)), i=6*j, k=station-j
        const co=lerp(response[i],response[i+6],k), sn=lerp(response[i+1],response[i+7],k)
        const y1=Y*co-Z*sn, z1=Y*sn+Z*co
        Y=y1+lerp(response[i+2],response[i+8],k)+z1*.27*lerp(response[i+5],response[i+11],k)
        Z=z1+lerp(response[i+3],response[i+9],k)
        light+=lerp(response[i+4],response[i+10],k)*(.32+.68*limit(1-.72*x*x))
      }
      if(pulse) {
        if(slot<0) {hitX=X;hitY=Y;hitZ=Z;continue}
        const dx=X-hitX,dy=Y-hitY,dz=Z-hitZ,ds=dx*dx+dy*dy+dz*dz,q=exp(-ds*10.3),w=sqrt(ds+.0025)-front
        const trough=exp(-w*w*13)*wake*unit((age-.025)/.215)
        const press=-.123*q*rebound+.043*trough*cos(w*8), tight=-.174*rebound*q+.04*trough
        X+=n.x*press+tight*dx; Y+=n.y*press+tight*dy+.032*trough; Z+=n.z*press+tight*dz
        light+=wake*(.91*exp(-ds*33)+.72*exp(-w*w*61)+.15*q)
      }
      this.glow[k]=light+this.warm*.13+this.hearing*.30*limit(1-x*x)
      out[k*3]=X;out[k*3+1]=Y;out[k*3+2]=Z
    }
    this.updateNormals()
    return true
  }
  private updateNormals() {
    const p=this.positions,n=this.normals,span=V*3
    for(let k=0;k<count;k++) {
      const i=k*3,j=k%V, a=k<V?i:i-span,b=k>=count-V?i:i+span
      const m=k<V?b:k>=count-V?a:i, l=j===0?m+span-3:m-3,r=j===V-1?m-span+3:m+3
      const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
      const tx=p[r]-p[l],ty=p[r+1]-p[l+1],tz=p[r+2]-p[l+2]
      const x=ty*dz-tz*dy,y=tz*dx-tx*dz,z=tx*dy-ty*dx, s=1/sqrt(x*x+y*y+z*z+1e-25)
      n[i]=x*s;n[i+1]=y*s;n[i+2]=z*s
    }
  }
}

// Pigment, relief and light are independent channels. Bake them only once, at startup.
function fiberMap() {
  const canvas = document.createElement('canvas')
  const w=canvas.width=2048, h=canvas.height=1024
  const ctx=canvas.getContext('2d',{alpha:false})!
  ctx.globalCompositeOperation='lighter'
  ctx.lineCap='round'
  let seed=213889
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const rr=(a:number,b:number)=>lerp(a,b,rnd()),bell=()=>rnd()+rnd()+rnd()-1.5
  const color=(a:number,b=0,c=0)=>`rgb(${Math.round(a)},${Math.round(b)},${Math.round(c)})`
  type Curve = (t:number)=>number[]
  const line=(f:Curve,n:number,width:number,tint:string,dy=0)=>{
    ctx.beginPath();ctx.strokeStyle=tint;ctx.lineWidth=width
    for(let i=0;i<=n;i++){
      const [x,y]=f(i/n)
      if(i) ctx.lineTo(x,y+dy); else ctx.moveTo(x,y+dy)
    }
    ctx.stroke()
  }
  const dot=([x,y]:number[],r:number,k:number,a=0)=>{
    ctx.beginPath();ctx.fillStyle=color(k,0,a);ctx.arc(x,y,r,0,2*PI);ctx.fill()
  }
  for (const s of [1,-1]) {
    const peak=s>0?-.359:.39,mid=s>0?PI/2:1.5*PI
    const point=(u:number,t:number)=>[(u+1)*w*.5,(mid-s*t)*h/(2*PI)]
    const loc=(u:number,v:number)=>-.125+.14*sin(4.55*u+1.15*s)+.038*sin(10*u+2*s)-.094*s*sin(4.8*u+s)-.042*cos(6*u-.1)
      +v*(.224+.174*(s>0?gaussian((u+.315)/.38):.48*gaussian((u-.42)/.27))+.05*gaussian((u-.42)/.27))
    for(let i=0;i<480;i++){
      const u0=rr(-1,.94),extent=rr(.06,.73),a=rr(-1.48,1.47),v=rr(-.24,.24),phase=rr(0,PI*2),l=rr(4,37)
      const f=(t:number)=>{const u=u0+extent*t;return point(u,a+.14*sin(4.7*u+.91*s)+.18*sin(3*u-.49)+v*t+.057*sin(2.5*t+phase))}
      line(f,27,.72,color(l));line(f,27,1,color(0,l*.76),1)
      if(i%8===0)for(let n=0;n<14;n++)dot(f(rnd()),rr(.19,1.26),rr(19,105))
    }
    for(let i=0;i<650;i++){
      const u0=rr(-1,1),th=loc(u0,rr(-.84,.88)),r=rr(-1.1,1.3),d=.15*sin(2.43*u0+1.1*r)-.051*s+.056*bell(),phase=rr(0,6.28),l=rr(11,60)
      const f=(t:number)=>point(u0+d*t+.025*(sin(3.48*t+phase)-sin(phase)),th+r*t+.017*sin(t*6+7*u0))
      line(f,18,.74,color(l));line(f,18,.71,color(0,.79*l),.95)
      if(i%4===1)for(let j=0;j<6;j++)dot(f(rnd()*.64),rr(.2,1.35),rr(29,108))
    }
    for(let i=0;i<42;i++){
      const u0=peak+bell()*.19,span=rr(-.59,.55),start=bell()*.23,end=bell()*.84,phase=rr(0,6.28)
      const f=(t:number)=>{const u=u0+span*t;return point(u,loc(u,lerp(start,end,t*t)+.12*sin(t*4.7+phase)-.04+.037*sin(9.2*t+phase)))}
      line(f,42,rr(.31,1.27),color(10,0,rr(38,166)))
      for(let n=0;n<10;n++) dot(f(rnd()),rr(.35,1.33),rr(28,120),rr(37,150))
    }
    for(let i=0;i<3200;i++){
      const active=i<620,u=active?peak+.27*bell():rr(-1,1),t=loc(u,bell()*(active?.55:2.09))
      dot(point(u,t),active?rr(.29,1.26)+sq(sq(rnd()))*2.38:rr(.28,1.16),rr(41,active?197:124),active?rr(42,210):0)
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY=false
  map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}

export class WaveBody {
  readonly surface: WaveSurface
  readonly mesh: T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  readonly fibers = fiberMap()
  private readonly uniforms = {phase:{value:0},breath:{value:1},fibers:{value:this.fibers}}
  constructor(buffer:ArrayBuffer,vertexShader:string,fragmentShader:string) {
    const surface = this.surface = new WaveSurface(buffer)
    const geometry = new T.BufferGeometry()
    for (const [name,data,size] of [['position',surface.positions,3],['normal',surface.normals,3],['impulse',surface.glow,1]] as const)
      geometry.setAttribute(name,new T.BufferAttribute(data,size).setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('restPosition',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(surface.base,4),3,0))
    geometry.setAttribute('tissue',new T.BufferAttribute(surface.tissue,4))
    geometry.setIndex(new T.BufferAttribute(surface.faces,1))
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),2)
    this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:this.uniforms}))
    this.mesh.name='NØA / 04'
  }
  update(f:Frame,near:number,strength:number) {
    const s=this.surface
    if (!s.advance(f.dt,f,near,strength)) return
    for(const key of ['position','normal','impulse']) this.mesh.geometry.attributes[key].needsUpdate=true
    this.uniforms.phase.value=s.phase
    this.uniforms.breath.value=(1-.95*s.rest)*(.73+.16*cos(s.time*1.23)+.10*s.breath)
  }
}
