import * as T from 'three'
import type { Frame } from '../state'
import { limit, type Pick } from '../runtime/types'
import { WaveBody, U, V } from './waveBody'
import { MemoryField } from './memoryField'
import { ImprintField } from './ImprintField'
import waveURL from './wave04.bin?url&inline'
import vertex from '../shaders/wave.vert.glsl?raw'
import fragment from '../shaders/wave.frag.glsl?raw'
import plane from '../shaders/plane.vert.glsl?raw'
import finish from '../shaders/finish.frag.glsl?raw'

function embeddedBuffer(url:string){
  if (!url.startsWith('data:') || !url.includes(';base64,')) throw Error('未内嵌行波数据')
  const bytes = atob(url.slice(url.indexOf(',')+1))
  const out = new Uint8Array(bytes.length)
  for(let i=0;i<bytes.length;i++)out[i]=bytes.charCodeAt(i)
  return out.buffer
}

// An off-axis camera preserves the B-06 perspective even with the identity block on
// the left. The same projection is used for drawing, picking and runtime anchors.
export class Studio {
  readonly kind = 'wave'
  readonly gl: T.WebGLRenderer
  private room = new T.Scene()
  private scene = new T.Scene()
  private overlay = new T.Scene()
  private camera = new T.PerspectiveCamera(40,1,.1,20)
  private screen = new T.OrthographicCamera(-1,1,1,-1,0,2)
  private planeCam = new T.OrthographicCamera(-1,1,1,-1,.1,32)
  private body = new WaveBody(embeddedBuffer(waveURL),vertex,fragment)
  private field = new MemoryField()
  private imprint = new ImprintField()
  private point = new T.Vector3()
  private projection = new T.Matrix4()
  private ray = new T.Raycaster()
  private fx = { size:{value:new T.Vector2()}, center:{value:new T.Vector2()}, radius:{value:1} }
  readonly joints = this.body.surface.anchors
  private w=1
  private h=1
  private span=1
  cx=0
  cy=0
  factor=1
  zoom=1
  quality=1
  failed=''
  constructor(canvas:HTMLCanvasElement){
    const gl=this.gl=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'})
    gl.debug.onShaderError=(ctx,prog,v,f)=>{
      this.failed=`${ctx.getProgramInfoLog(prog)} ${ctx.getShaderInfoLog(v)} ${ctx.getShaderInfoLog(f)}`
      console.error(this.failed)
    }
    gl.autoClear=false
    this.camera.position.z=1/.139
    this.planeCam.position.z=14
    this.camera.updateMatrixWorld()
    const atmosphere = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      vertexShader:plane,fragmentShader:finish,uniforms:this.fx,depthTest:false,depthWrite:false,
    }))
    atmosphere.frustumCulled=false
    this.room.add(atmosphere,this.field.back)
    this.scene.add(this.body.mesh)
    this.overlay.add(this.imprint.mesh)
    this.resize()
  }
  dispose(){
    for(const root of [this.scene,this.room,this.overlay,this.field.trail]){
      root.traverse(node=>{
        if(node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line){
          node.geometry.dispose()
          for(const mat of [node.material].flat())mat.dispose()
        }
      })
    }
    this.body.fibers.dispose()
    this.gl.dispose()
  }
  resize(q=this.quality){
    const w=this.w=Math.max(1,innerWidth),h=this.h=Math.max(1,innerHeight)
    this.quality=q
    const px=Math.min(q===2?Math.max(1.6,devicePixelRatio):q===1?Math.max(1.36,devicePixelRatio):1.09,
      Math.sqrt([1800000,3400000,8300000][q]/(w*h)))
    // Resolve antialiasing by supersampling rather than blitting the default
    // multisample framebuffer while the browser resizes or captures a frame.
    this.gl.setDrawingBufferSize(w,h,px)
    this.fx.size.value.set(w,h)
    this.field.resize(w,h,px,q)
    this.factor=Math.min(h,w/1.46)/6.56
    const a=h/(2*this.factor),b=w/(2*this.factor)
    Object.assign(this.planeCam,{left:-b,right:b,top:a,bottom:-a})
    this.planeCam.updateProjectionMatrix()
  }
  private screenPoint(k:number){
    const p=this.point.fromArray(this.body.surface.positions,3*k).applyMatrix4(this.body.mesh.matrixWorld)
    const z=p.z*this.span/this.factor
    p.project(this.camera)
    return {x:(1+p.x)*this.w*.5,y:(1-p.y)*this.h*.5,z}
  }
  project(t:number){return this.screenPoint(Math.round(U*Math.acos(1-2*limit(t))/Math.PI)*V+V/4)}
  locate(id:number){
    const k=this.body.surface.sites[id-1]
    return k===undefined?{x:this.cx,y:this.cy,z:0}:this.screenPoint(k)
  }
  pick(x:number,y:number){return this.pickPart(x,y)?.category??-1}
  pickPart(x:number,y:number){return this.hit(x,y,false)}
  touchAt(x:number,y:number){return this.hit(x,y,true)}
  private hit(x:number,y:number,touch:boolean):Pick|undefined {
    this.ray.setFromCamera(new T.Vector2(2*x/this.w-1,1-2*y/this.h),this.camera)
    const mesh=this.body.mesh,s=this.body.surface
    const hit=this.ray.intersectObject(mesh,false)[0]
    if(!hit?.face)return
    const p=mesh.worldToLocal(hit.point)
    const d=(k:number)=>this.point.fromArray(s.positions,3*k).distanceToSquared(p)
    let anchor=0,dist=Infinity
    for(let i=0;i<s.sites.length;i++){
      const v=d(s.sites[i])
      if(v<dist){anchor=i;dist=v}
    }
    if(touch){
      const {a,b,c}=hit.face
      const vertex=[a,b,c].sort((a,b)=>d(a)-d(b))[0]
      s.touch(vertex,this.ray.ray.direction.clone().negate().applyQuaternion(mesh.quaternion.clone().invert()))
    }
    const joint=this.joints[anchor]
    return {category:['shell','gill','vane','shield'].indexOf(joint.organ),joint:joint.id}
  }
  // Sparse, depth-biased proximity samples; full triangle raycasts only on actual taps.
  private nearby(f:Frame){
    const focus=f.runtime?.mimic?.focus
    const x=focus ? focus.x*this.w : f.x, y=focus ? focus.y*this.h : f.y
    let best=focus ? Infinity : .031,index=-1
    if((focus || f.wake>.001) && !f.reduced && !f.runtime?.still){
      const p=this.point,positions=this.body.surface.positions
      for(let i=0;i<=U;i+=4)for(let j=0;j<V;j+=4){
        const k=i*V+j
        p.fromArray(positions,3*k).applyMatrix4(this.projection)
        const dx=(.5*(p.x+1)*this.w-x)/this.span,dy=(.5*(1-p.y)*this.h-y)/this.span
        const score=dx*dx+dy*dy+(p.z-.975)*.63
        if(score<best){best=score;index=k}
      }
    }
    // Only the closest tissue attends to distant ink; never steer the camera.
    return {index,strength:focus ? .43+.25*limit(1-best) : limit(f.wake*4.1)*limit(1-best/.031)}
  }
  draw(f:Frame){
    const {w,h,gl,camera,body,fx}=this,r=f.runtime,s=body.surface
    const near=this.nearby(f)
    body.update(f,near.index,near.strength)
    const t=s.time,beat=1-.885*s.rest,b=s.breath
    const bob=(.016*Math.sin(1.018*t)+.008*Math.sin(.46*t-.26)+.009*b)*beat
    this.cx=w*.615+f.panX
    this.cy=h*.475+f.panY
    this.zoom=f.zoom
    const side=.15*limit((Math.abs(f.pitch)-.21)/1.03)*(.31+.69*Math.abs(Math.sin(f.yaw)))
    const span=this.span=Math.min(w*.247,h*.444)*Math.max(.05,f.zoom)*(1-side)
    const x=this.cx,y=this.cy+h*(.035*s.rest-bob)-(r?.suspension??0)*this.factor
    body.mesh.rotation.set(
      .384+f.pitch+(.067*Math.sin(.86*t)+.064*b)*beat+.073*s.rest,
      -.144+f.yaw+(.095*Math.sin(.413*t)+.098*Math.sin(.815*t+.14))*beat,
      .102+f.roll-(.056*Math.sin(.67*t-.78)+.041*Math.sin(.417*t+.9))*beat,'ZXY')
    body.mesh.updateMatrixWorld(true)
    const p=camera.projectionMatrix
    camera.aspect=w/h
    camera.fov=2*Math.atan(.5*h/(span*camera.position.z))*180/Math.PI
    camera.updateProjectionMatrix()
    p.elements[8]=1-2*x/w
    p.elements[9]=2*y/h-1
    camera.projectionMatrixInverse.copy(p).invert()
    this.projection.multiplyMatrices(p,camera.matrixWorldInverse).multiply(body.mesh.matrixWorld)
    fx.center.value.set(x/w,y/h)
    fx.radius.value=span*(1-.17*s.rest)
    this.field.update(f,t,w,h)
    if(r)this.imprint.update(r,this.point.set((this.cx-w*.5)/this.factor,(h*.5-this.cy)/this.factor,0))
    else this.imprint.mesh.visible=false
    gl.clear()
    gl.render(this.room,this.screen)
    // Environmental ripples stay behind the continuous skin; ink and echo particles share one foreground pass.
    if(this.imprint.mesh.visible)gl.render(this.overlay,this.planeCam)
    gl.render(this.scene,this.camera)
    if(this.field.trail.visible)gl.render(this.field.trail,this.screen)
    if(this.failed)throw Error(this.failed)
  }
}
