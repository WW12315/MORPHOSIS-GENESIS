import * as T from 'three'
import type { Frame } from '../state'
import { particleLimit, stride } from '../runtime/mimicry'

// Ambient particles are in screen space: rotating NØA never rotates the entire room.
export class MemoryField {
  readonly back = new T.Group()
  private dots = new T.InterleavedBuffer(new Float32Array(particleLimit*stride),stride).setUsage(T.DynamicDrawUsage)
  readonly trail: T.Points<T.BufferGeometry,T.ShaderMaterial>
  private params = {
    clock:{value:0}, mouse:{value:new T.Vector2(-2,-2)}, aspect:{value:1}, px:{value:1},
    light:{value:0}, turn:{value:0},
  }
  private dust = new T.BufferGeometry()
  private threads = new T.BufferGeometry()
  constructor(){
    let seed=985537
    const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const points = new Float32Array(720*3)
    for(let i=0;i<points.length;i++)points[i]=rnd()
    this.dust.setAttribute('position',new T.BufferAttribute(points,3))
    const motes = new T.Points(this.dust,new T.ShaderMaterial({
      transparent:true, depthWrite:false, depthTest:false, uniforms:this.params,
      vertexShader:`uniform float clock,aspect,px,light,turn; uniform vec2 mouse;
        varying vec3 ink; varying float alpha,blur;
        void main(){
          float z=position.z,t=clock*(.075+.085*z),phase=112.*position.x+344.*z;
          vec2 p=position.xy+vec2(.016*sin(phase+t*1.2)+turn*.008*z,.034*cos(phase+t));
          vec2 delta=(p-mouse)*vec2(aspect,1.);
          float touch=light*exp(-dot(delta,delta)*55.);
          p+=.28*touch*vec2(-delta.y/aspect,delta.x);
          gl_Position=vec4(p*2.-1.,0.,1.);
          blur=smoothstep(.78,1.,z);
          gl_PointSize=px*(1.9+3.9*z*z+blur*25.);
          float warmth=step(.953,fract(phase))*.87+touch*.42;
          ink=mix(vec3(1.),vec3(.96,.57,.27),warmth);
          alpha=(.54+.34*sin(phase+clock*(.36+.38*z)))*smoothstep(.03,.23,p.y)*(1.-smoothstep(.79,.965,p.y));
        }`,
      fragmentShader:`varying vec3 ink; varying float alpha,blur;
        void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);
          gl_FragColor=vec4(ink,alpha*(exp(-r*(19.+390.*blur))*(1.-blur*.85)+.40*exp(-16.*r)));}`
    }))
    motes.frustumCulled=false
    const curves:number[]=[]
    for(let i=0;i<44;i++){
      const a=.09+rnd()*.23,b=.69+.22*rnd(),bend=rnd()*.2-.10,seed=rnd()
      for(let j=0;j<72;j++)for(const k of [j,j+1]){
        const u=k/72
        curves.push(u,a+(b-a)*u+bend*Math.sin(3.14159*u)+.022*Math.sin(6*u+seed),seed)
      }
    }
    this.threads.setAttribute('position',new T.Float32BufferAttribute(curves,3))
    const filaments = new T.LineSegments(this.threads,new T.ShaderMaterial({
      transparent:true,depthWrite:false,depthTest:false,uniforms:this.params,
      vertexShader:`uniform float clock; varying float opacity;
        void main(){vec2 p=position.xy;
          p.y+=.014*sin(clock*.13+position.z*6.28+3.*p.x);
          opacity=(.024+.074*position.z)*smoothstep(.06,.4,p.x)*(1.-smoothstep(.89,1.,p.x));
          gl_Position=vec4(2.*p-1.,0.,1.);}`,
      fragmentShader:`varying float opacity;void main(){gl_FragColor=vec4(1.,1.,1.,opacity);}`
    }))
    filaments.frustumCulled=false
    this.back.add(filaments,motes)
    // Ink and recall use different palettes, but no connecting lines or shared opacity.
    const foreground = new T.BufferGeometry()
      .setAttribute('position',new T.InterleavedBufferAttribute(this.dots,3,0))
      .setAttribute('pigment',new T.InterleavedBufferAttribute(this.dots,2,3))
    foreground.setDrawRange(0,0)
    this.trail = new T.Points(foreground,new T.ShaderMaterial({
      transparent:true, depthTest:false, depthWrite:false, uniforms:{px:this.params.px},
      vertexShader:`uniform float px; attribute vec2 pigment;
        varying vec3 colour; varying float alpha;
        void main(){
          gl_Position=vec4(position.x*2.-1.,1.-2.*position.y,0.,1.);
          gl_PointSize=max(1.,px*position.z*1.44);
          float c=mod(pigment.y,4.);
          bool warm=pigment.y>3.5;
          vec3 low=warm?vec3(.68,.255,.078):vec3(.132,.225,.302);
          vec3 mid=warm?vec3(.984,.486,.116):vec3(.334,.478,.565);
          colour=c<.5?low:c<1.5?mid:c<2.5?vec3(1.,.994,.935):mix(mid,vec3(1.),.38);
          alpha=pigment.x;
        }`,
      fragmentShader:`varying vec3 colour; varying float alpha;
        void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);
          gl_FragColor=vec4(colour,alpha*(1.-smoothstep(.032,.201,r)));}`
    }))
    this.trail.frustumCulled=false
    this.trail.renderOrder=4
  }
  resize(width:number,height:number,px:number,q:number){
    this.params.aspect.value=width/height
    this.params.px.value=px
    const density=Math.min(1,Math.max(.38,width*height/1600000))
    this.dust.setDrawRange(0,Math.round(density*[360,570,720][q]))
    this.threads.setDrawRange(0,144*[21,38,44][q])
  }
  update(f:Frame,clock:number,w:number,h:number){
    const u=this.params
    u.clock.value=clock
    if(!f.reduced && !f.runtime?.still){
      u.mouse.value.set(f.x/w,1-f.y/h)
      u.light.value=f.x>=0?1:0
      u.turn.value=Math.sin(f.yaw)
    }
    const m=f.runtime?.mimic, n=m ? m.inkCount+m.dustCount : 0
    this.trail.visible=n>0
    this.trail.geometry.setDrawRange(0,n)
    if(m && n>0){
      this.dots.array.set(m.particles.subarray(0,n*stride))
      this.dots.clearUpdateRanges()
      this.dots.addUpdateRange(0,n*stride)
      this.dots.needsUpdate=true
    }
  }
}
