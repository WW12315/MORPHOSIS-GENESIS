uniform float picking, cut, highlight, deposit, trial;
uniform vec2 pointer;
uniform vec3 keyLamp;
varying vec2 idWear;
varying float sectionId;
varying float selection;
varying vec4 parts;
varying vec3 N;
varying vec3 world;
varying vec3 local;
varying float ao,wave;
uniform sampler2D decal;
uniform float melting,time,back,contact,focus,focusT,drift,opening;
void main(){
  float lens=length(world.xy-pointer);
  if(cut>.001 && sectionId<.5 && lens<cut && fract(gl_FragCoord.x*.5+gl_FragCoord.y*.25)>.09) discard;
  if(picking>.5){gl_FragColor=vec4((sectionId+1.)*.125,idWear.x/255.,.8,1.);return;}
  vec3 n=normalize(N);
  if(n.z<0.)n*=-1.;
  vec2 tex=parts.xy;
  float m=floor(parts.z+.5);
  float rough=m==4.||m==10.?.58:.19;
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  vec3 env=studio(r,rough,world,back);
  float fres=pow(1.-n.z,3.0);
  float key=dot(n,normalize(keyLamp));
  float rimLight=dot(n,normalize(vec3(.965,.12,.26)));
  float keywrap=clamp((key+.52)*.72,0.,1.);
  float noise=hash21(gl_FragCoord.xy)-.5;
  vec3 color;
  float gloss=.096+.21*fres;
  if(m==1.||m==9.){
    // Thin pearl glaze over the warm, diffuse ceramic body.
    float diffuse=.332+.53*keywrap+.134*n.z+.24*pow(max(rimLight,0.),5.);
    diffuse+=.08*max(-n.y,0.);
    color=vec3(1.,.998,.981)*(diffuse-.07);
    color+=vec3(-.02,-.005,.013)*(1.-keywrap);
    color+=gloss*env+.062*pow(max(0.,dot(r,normalize(vec3(-.6,.8,.56)))),14.);
    color+=noise*.014; color*=.89+.11*smoothstep(.0,.032,min(tex.x,1.-tex.x));
    color=mix(color,color*vec3(.58,.61,.68)+env*.176*fres,back);
    if(m==9.){
      vec2 uv=vec2(tex.x,tex.y);
      float paint=texture2D(decal,uv).a;
      color=mix(color,vec3(.08,.082,.085)+.085*env,paint*.92);
    }
  }else if(m==2.||m==6.){
    color=mercury(n,world,back);
  }else if(m==4.||m==10.){
    float brushed=sin((tex.y*900.+120.*sin(tex.x))*2.1)*.016;
    color=(.069+.278*keywrap+.085*fres)*vec3(.98,1.,1.04)+.455*env+brushed;
    if(m==10.)color=color*.75+.25*env;
  }else if(m==3.||m==7.){
    color=(.05+.105*keywrap)*vec3(.88,.94,1.)+env*(.33+.22*fres);
  }else if(m==5.){
    color=vec3(.039+.083*keywrap)+env*.043;
  }else if(m>=14.){
    float reflectance=pow(1.-n.z,1.8);
    float edgeLight=.29+.48*keywrap+.11*cos(5.*local.y+time*3.);
    color=vec3(.72,.044,.006)*(edgeLight+env.r*.5)+env*env*.34;
    if(m==15.)color=vec3(.99,.22,.09)*(.82+wave*.3)+env*.38;
    if(m==16.)color=env*.77+vec3(.39,.045,.02)*(.45+reflectance);
    color+=vec3(.48,.052,.023)*reflectance;
  }else if(m==12.||m==13.){
    color=vec3(.045,.051,.057)+(.04+.13*keywrap)*vec3(.93,.98,1.1)+(.23+.15*fres)*env;
    if(m==13.)color*=1.92;
    float track=abs(length(local.xy)-2.568);
    color+=vec3(.92,.123,.058)*(1.-smoothstep(.008,.019,track))*(.51+.49*sin(atan(local.y,local.x)*7.+time));
    color+=vec3(.84,.156,.034)*wave;
    color*=1.-.35*clamp((length(local.xy)-1.65)/3.,0.,1.);
  }else{
    color=vec3(.042+.033*keywrap)+env*.107;
  }
  color*=ao;
  if(m<11.5){
    if(melting>.005){
      float seam=smoothstep(.18,.59,melting+.22*sin(parts.w*5.28+1.3));
      vec3 distortion=vec3(.241*sin(local.y*8.+time),.31*cos(local.z*9.+time*1.8+local.x*3.),.05);
      color=mix(color,mercury(normalize(n+distortion),world,back),seam);
      if(melting>.82+.157*cos(parts.w*5.28))discard;
    }
    float nerve=m==7.?1.:m==3.?.30:m==4.?.18:0.;
    float signal=pow(max(0.,cos(parts.w*17.-time*3.2)),10.)*contact+wave*1.8;
    color+=vec3(.97,.116,.03)*nerve*signal;
    if(m==7.)color=mix(color,vec3(.99,.29,.112)+env*.13,.86);
    if(m==1.||m==9.){
      float etch=pow(max(0.,sin(82.*tex.x+4.*sin(tex.y*7.))),12.);
      color-=deposit*.19*etch*smoothstep(.58,.95,tex.y);
      color+=vec3(.02,-.22,-.24)*trial*smoothstep(.89,.96,tex.x);
    }
    color+=wave*vec3(.14,.018,.007);
    color*=1.-focus*.54*(1.-selection);color+=focus*selection*vec3(.095,.082,.064);
  }
  if(idWear.y>.001){
    float scratch=pow(max(0.,sin(tex.y*890.+8.*sin(tex.x*21.))),16.);
    color=mix(color,color*.91+env*.22+scratch*.11,idWear.y);
  }
  if(highlight>.5&&abs(idWear.x-highlight)<.1)color+=vec3(.25,.061,.023)*(.25+fres);
  if(cut>.001&&sectionId<.5)color+=vec3(.76,.13,.028)*(1.-smoothstep(.0,.022,abs(lens-cut)));
  color+=noise*.018;
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}
