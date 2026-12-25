// B-04 nacre. All light and film-response values here are in display units (0..255).
uniform float phase, breath;
uniform sampler2D fibers;
varying vec4 weave;
varying vec3 dir, base, local;
varying float ripple;
float sq(float a){return a*a;}
float g(float a){return exp(-a*a);}
float sat(float a){return clamp(a,0.,1.);}
float fold(float x){return 7.*g((x+.02)/.039)-11.*g((x-.028)/.041)+3.8*g((x-.11)/.079);}
void main(){
  float u=weave.x,a=weave.y,v=weave.z,ao=weave.w;
  float c=a+.094*v*sin(4.8*u+v)+.042*cos(6.*u-.1);
  float s=.5*((1.+v)*g((u+.27+.045*v)/.38)+.48*(1.-v)*g((u-.42)/.27));
  float h=(c+.125-.14*sin(4.55*u+1.15*v)-.038*sin(10.*u+2.*v))/(.224+.174*s+.05*g((u-.42)/.27));
  float top=smoothstep(-.5,.68,a),btm=1.-smoothstep(-.82,.1,a),fall=1.-smoothstep(.72,1.,abs(u));
  float ice=g((h-.19)*.59),side=g(h*.72),inner=g(h*1.46)*(.66+.64*s)*fall;
  float channel=(.58*s+.58*g((u+.399)/.161)*smoothstep(.38,.95,v))*(.89*g((h+.04)/.54)+.21*g((h-.03)/1.33));
  float sense=g((h+.06+.13*sin(u*12.-1.6*v)+.035*sin(31.*u+.5))/.14)*max(0.,s);
  float tint=3.15*(c-.075*sin(4.3*u-2.67*v)+.21*u)+2.5*sin(6.1*u-1.8*v)+sin(3.57*a+7.6*u);
  float m1=v-.656-.16*sin(4.85*u+.317)+.092*u,m2=-v-.532-.144*sin(4.17*u-1.28)+.078*u;
  float m3=v-.29*sin(3.94*u-.42)+.22*u+.04;
  float groove=fall*((fold(m1)+fold(m2))*top+fold(m3)*btm+13.*g((h-1.26)*3.35)+5.*g((h+1.19)*4.4)-6.*g((h-.65)/.19)-4.*g((h+1.28)/.13));
  vec3 n=normalize(dir);
  float nv=sat(n.z-.139*dot(local.xy,n.xy)),rim=1.-nv,rr=sq(sq(rim)),rho=rr*rr*rim;
  float key=sat(.50+.51*dot(n,vec3(-.670,.733,.134))),bounce=sat(dot(n,vec3(.46,-.74,.24)));
  vec3 r=2.*nv*n-vec3(0.,0.,1.);
  float glare=g((r.y-.675-.14*r.x)/.263)*g((r.x+.43)/.59)*smoothstep(-.6,.46,r.z);
  float gloss=g((r.x-.77)/.16)*g((r.y-.34)/.65)*smoothstep(-.3,.32,r.z);
  float reflected=g((r.y+.84-.14*r.x)/.115)*g((r.x-.07)/.78)*(1.-smoothstep(-.5,.07,r.z));
  float shine=sat(dot(n,vec3(-.345,.483,.804))),softbox=sat(dot(n,vec3(.66,.216,.717)));
  float ir=.5+.5*cos(11.*rim+tint),sheen=(.12+.86*rim+.32*side)*ir*(1.-.35*top);
  float L=87.+144.*key+8.*nv+15.*sq(bounce)+10.*top-10.*btm-104.*ao-9.*sq(1.-key);
  L+=11.*ir*rim+38.*rr-32.*rho+groove;
  L=mix(L,161.+key*37.+11.*top-49.*ao+19.*smoothstep(.15,.96,nv)+11.*ir,side*.26);
  L-=inner*(24.+13.*rim);
  float highlight=(14.*pow(shine,14.)+65.*pow(shine,80.)+50.*glare+28.*gloss+56.*reflected+23.*pow(softbox,13.))*(.72+.88*ice)+21.*rr+60.*rho;
  float opal=sin(9.6*nv+tint)*(.4+.65*rim+.5*ice)*(1.-.36*key),warm=(.95+.5*top)*key-.52*side,deep=1.-key;
  float pulse=min(.86,ripple)*(.45+.41*ice);
  float lit=channel*breath*(.69+.27*cos(phase*1.27-6.3*base.x))+.78*pulse;
  float core=.46*sense*breath+min(pulse,.8)*.52;
  float glaze=highlight+L+13.*smoothstep(.73,1.,abs(u))+6.*rim;
  vec3 col=vec3(glaze)+vec3(
    6.*warm-10.*deep-14.*sheen+9.*btm+6.*opal+6.*rim*sin(9.*base.x+base.z*4.)+4.*ir*top+1.+153.*lit+105.*core,
    2.*warm+4.*deep+4.*sheen-2.5*opal+1.-14.*lit+16.*core+46.*sq(core)+15.*sq(pulse)-32.*pulse,
    -9.*warm+11.*deep+12.*sheen+5.*side-6.*opal+2.-109.*lit-55.*core+17.*sq(pulse));
  // Use continuous derivatives at the wrap seam for the fine layers in the skin.
  vec2 tc=vec2(.5+.5*u,atan(v,a)/6.2831853);
  vec2 dx=vec2(.5*dFdx(u),dot(vec2(-v,a),dFdx(weave.yz))/6.2831853);
  vec2 dy=vec2(.5*dFdy(u),dot(vec2(-v,a),dFdy(weave.yz))/6.2831853);
  vec3 tex=textureGrad(fibers,tc,dx,dy).rgb*255.;
  float detail=(tex.r*.52-tex.g*.38)*(.71-.34*top+.43*ice+.29*side);
  float fire=tex.b*(.12*ice+.89*channel*breath+.72*ripple),spark=fire*fire*.00217;
  col+=vec3(detail)+vec3(.81*fire,spark-.049*fire,-.37*fire+spark*1.32);
  col=min(col,vec3(232.))+23.*(1.-exp(-max(col-232.,vec3(0.))/23.));
  gl_FragColor=vec4(col/255.,1.);
}
