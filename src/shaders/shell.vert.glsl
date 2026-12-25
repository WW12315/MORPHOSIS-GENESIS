varying float sectionId;
attribute float category;
attribute float joint;
uniform sampler2D jointState, spineState, orientation, restRail;
varying vec2 idWear;
vec4 readJointState(float id){return texture2D(jointState,vec2((id+.5)/256.,.5));}
vec4 spineAt(float t){
  float f=clamp(t,0.,1.)*80.;
  vec4 a=texture2D(spineState,vec2((floor(f)+.5)/81.,.5));
  vec4 b=texture2D(spineState,vec2((ceil(f)+.5)/81.,.5));
  return mix(a,b,fract(f));
}
uniform vec4 pivots[JOINT_COUNT];
uniform vec2 reflex;
uniform float bands[8];
uniform float response;
varying float selection;
attribute vec4 spec;
attribute vec4 motion;
varying vec4 parts;
varying vec3 N;
varying vec3 local;
varying vec3 world;
varying float ao;
varying float wave;
uniform float melting, time, opening, spread, alertness, press, flare, focus, focusT, pulse, angleOffset, back, drift;
uniform vec2 pointer;
vec3 hinge(vec3 p,vec3 axis,float a){
  float c=cos(a),s=sin(a);
  return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c);
}
void main(){
  parts=spec; sectionId=category; idWear=vec2(joint,0.);
  float t=spec.w, typ=spec.z;
  float e=sin(6.283*t+time*1.3);
  float wake=opening*(.81+.17*cos(time*1.8-t*9.))+.14*alertness;
  float outwards=spread+wake*.35+.015*e*drift;
  selection=1.-step(.1,abs(category-focusT)); float selected=focus*selection;
  vec3 p=position,n=normal;
  float conduction=0.;
  bool rear=typ>11.5;
  if(!rear){
    if(joint>.5){
      vec4 cmd=readJointState(joint);
      idWear.y=cmd.w;
      vec4 pin=pivots[int(joint+.5)];
      vec3 base=pin.xyz+motion.xyz*(spread+.28*opening);
      vec2 at=(modelMatrix*vec4(base,1.)).xy;
      float ds=length(at-pointer)/max(.01,length(modelMatrix[0].xyz));
      float sense=reflex.x*(1.-smoothstep(.16,.82,ds));
      conduction=1.-smoothstep(.012,.14,abs(pin.w-reflex.y));
      float band=bands[int(clamp(floor(pin.w*8.),0.,7.))];
      float a=clamp(.42*sense+.57*conduction+.46*band,-.19,.78);
      if(category<.5)a*=.28;
      conduction+=band*.76+cmd.z;
      a=clamp(a+cmd.x,-.7,1.65);
      vec3 axis=vec3(motion.y,-motion.x,0.);
      vec2 radial=normalize(pin.xy+vec2(.00001));
      if(abs(cmd.x)>.0001) axis=mix(axis,vec3(radial.y,-radial.x,0.),min(1.,abs(cmd.x)*2.));
      axis=length(axis)>.0001?normalize(axis):vec3(0.,1.,0.);
      p=pin.xyz+hinge(p-pin.xyz,axis,a)+vec3(radial*cmd.y,cmd.y*.34);
      n=hinge(n,axis,a);
    }
    p+=motion.xyz*(outwards+selected*.16);
    vec4 offset=spineAt(t);
    if(dot(offset,offset)>.00000001){
      float f=clamp(t,0.,1.)*80.;
      vec4 rot=mix(texture2D(orientation,vec2((floor(f)+.5)/81.,.5)),texture2D(orientation,vec2((ceil(f)+.5)/81.,.5)),fract(f));
      vec4 rest=mix(texture2D(restRail,vec2((floor(f)+.5)/81.,.5)),texture2D(restRail,vec2((ceil(f)+.5)/81.,.5)),fract(f));
      vec2 radial=vec2(cos(rest.w),sin(rest.w));
      vec3 tangent=vec3(-radial.y,radial.x,0.);
      vec3 center=rest.xyz;
      vec2 pair=rot.xy/max(.001,length(rot.xy));
      mat2 turn=mat2(pair.x,pair.y,-pair.y,pair.x);
      p=hinge(hinge(p-center,tangent,offset.w),vec3(radial,0.),rot.z);
      n=hinge(hinge(n,tangent,offset.w),vec3(radial,0.),rot.z);
      p.xy=turn*p.xy; n.xy=turn*n.xy; p+=center;
    }
    p+=offset.xyz;
    if(melting>.001){
      float d=smoothstep(.01,.94,melting+.14*sin(t*6.28)-.1);
      float a=atan(p.y,p.x)+.65*d;
      vec3 stream=vec3(vec2(cos(a),sin(a))*(1.39+.087*sin(t*26.+time)),.18*sin(3.*a)-.19);
      p=mix(p,stream,d);
    }
    float fan=opening*opening*(.62+.38*sin(11.*t+time));
    p.z+=fan*.38*sin(t*13.);
    p.xy+=fan*.24*p.xy*sin(15.*t);
    p.xy+=vec2(.065*e,.065*cos(t*8.+time))*wake;
    p.z+=.105*e*wake;
    if(typ>5.5&&typ<7.5){
      p+=.018*vec3(sin(p.y*10.+2.*time),cos(p.x*8.+1.4*time),sin(t*7.+time))*drift;
      if(t>1.)p+=.075*vec3(cos(1.4*time+t*16.),sin(time*1.6+t*7.),cos(t+time))*drift;
    }
  } else {
    if(typ>=14.){
      float amount=.073*sin(3.6*time+1.1*p.z)+.024*sin(11.*time-p.y)+press*.14+flare*.21;
      p.xy*=1.+amount*(1.-smoothstep(.31,1.18,length(p.xy)));
      p.z+=.145*sin(time*1.51+4.*p.x);
    }
    float a=angleOffset*sign(t)+.04*drift*sin(time*.4+t*4.);
    p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
  }
  vec4 q=modelMatrix*vec4(p,1.);
  float d=length(q.xy-pointer);
  vec2 dir=(pointer-q.xy)/max(.001,d);
  if(!rear){
    float k=exp(-d*d*1.95);
    q.xy+=dir*min(d,.43)*k*(.053+press*.64+.22*opening);
    q.z+=press*k*.19;
    q.xy-=dir*sin(10.*d-pulse*6.28)*.072*flare/(.54+d);
    q.z+=.045*flare*cos(14.*d-pulse*6.28);
  }
  wave=(1.-smoothstep(.01,.26,abs(d-pulse*2.2)))*flare;
  wave+=conduction*.65;
  ao=motion.w;
  local=position;
  N=normalize(normalMatrix*n);
  world=q.xyz;
  gl_Position=projectionMatrix*viewMatrix*q;
}
