// Smooth-min union of chrome drops. The smaller boughs are pulled from the same volume.
uniform float time, back, press, flare, contact, pulse, scatter, quality, twist, incline, drift;
uniform vec2 pointerLocal;
uniform vec4 lobes[18];
uniform float solid;
varying vec2 screenUV;
float joinDrops(float d,float e,float k){
  float h=max(k-abs(d-e),0.)/k;
  return min(d,e)-h*h*k*.25;
}
float mapFluid(vec3 p){
  vec3 q=p;
  q.xy+=.065*vec2(sin(p.y*3.2+time*1.3+p.z*2.4),cos(p.x*3.1-time*1.1+p.z*2.3));
  float d=10.;
  for(int i=0;i<18;i++){
    vec4 ball=lobes[i];
    float h=length(q-ball.xyz)-ball.w;
    d=joinDrops(d,h,i<10?.47-.27*scatter:.183);
  }
  float z=distance(pointerLocal,p.xy);
  d+=.014*sin(q.x*10.+q.z*3.)*cos(q.y*8.+q.z*4.+time);
  d+=flare*.081*sin(z*14.-pulse*7.5)/(1.+z*1.7);
  if(press>.001){
    float m=exp(-z*z*1.26);
    d+=m*press*(.072*sin(p.x*29.)*cos(p.y*31.)*sin(p.z*11.)-.064);
  }
  return d;
}
vec3 getNormal(vec3 p){
  vec2 k=vec2(.002,-.002);
  return normalize(k.xyy*mapFluid(p+k.xyy)+k.yyx*mapFluid(p+k.yyx)+k.yxy*mapFluid(p+k.yxy)+k.xxx*mapFluid(p+k.xxx));
}
void main(){
  vec2 v=(screenUV-.5)*6.7;
  if(dot(v,v)>10.)discard;
  vec3 pos=vec3(v,2.85);
  float dist=2.;
  for(int i=0;i<54;i++){
    dist=mapFluid(pos);
    if(dist<.0023||pos.z < -2.7|| (i>31 && quality<.8)) break;
    pos.z-=dist*.81;
  }
  if(dist>.004||pos.z < -2.7)discard;
  vec3 normal=getNormal(pos);
  vec3 reflection=reflect(vec3(0.,0.,-1.),normal);
  vec3 c=mercury(normal,pos,back);
  float occ=.84+.16*smoothstep(.016,.36,mapFluid(pos+normal*.37));
  c=(c-.09)*1.11+.057;
  float line=stripe(reflection.y+.17*reflection.x+.1*sin(2.*pos.x+time),-.138,-.111,.015);
  c+=vec3(.65,.065,.018)*line*(.33+flare)*contact;
  c*=occ;
  c+=.011*(hash21(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}
