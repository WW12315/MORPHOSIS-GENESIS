// Analytic strip softboxes, dark flags and a horizon. Reflected in view space.
float stripe(float x,float lo,float hi,float blur){
  return smoothstep(lo-blur,lo+blur,x)*(1.-smoothstep(hi-blur,hi+blur,x));
}
vec3 studio(vec3 r,float rough,vec3 p,float dark){
  float t=.009+rough*.16;
  vec3 d=normalize(r+p*.074);
  float x=d.x+.18*d.y-.08*d.z,y=d.y+.13*d.x;
  float c=.115+.24*smoothstep(-.25,.75,y)+.44*smoothstep(.1,.9,-y);
  c*=1.-.85*stripe(y,-.34,.09,t);
  c+=.65*stripe(y,.27,.78,t*1.5)*stripe(x,-.96,.1,t);
  c+=.54*stripe(y,-.8,-.52,t)*smoothstep(-.69,.19,x);
  c*=1.-.84*stripe(x,.36,.61,t);
  c+=.84*stripe(x,.698,.847,t)*stripe(y,-.38,.71,t);
  c+=.91*stripe(x,-.83,-.747,t)*stripe(y,-.88,.5,t);
  c+=.86*stripe(y,.862,1.35,t);
  c+=.47*stripe(x,-.26,-.24,t)*smoothstep(.04,.44,y);
  c+=.79*stripe(y,.014,.057,t)*stripe(x,-.82,-.15,t*2.);
  c+=.11*smoothstep(.17,.89,d.z);
  c*=1.-dark*.4;
  return c*mix(vec3(.94,.985,1.04),vec3(1.,.988,.958),smoothstep(.12,.78,c));
}
float hash21(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 mercury(vec3 n,vec3 pos,float deep){
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float fr=pow(1.-max(n.z,0.),3.);
  vec3 c=studio(r,.084,pos,deep);
  c+=vec3(.17,.205,.24)*fr;
  c+=vec3(.035,.04,.045)*max(n.y+.7,0.);
  c=mix(c,c*vec3(.72,.81,1.),deep*.34);
  return c;
}
