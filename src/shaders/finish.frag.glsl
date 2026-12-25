// Diffused light, with no floor plane, horizon, or contact disc.
varying vec2 screenUV;
uniform vec2 center;
uniform vec2 size;
uniform float radius;
float bell(vec2 d) {return exp(-dot(d,d));}
void main(){
  vec2 uv=vec2(screenUV.x,1.-screenUV.y);
  vec2 p=(uv-center)*size/radius;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  vec3 bg=vec3(250.,249.,247.);
  bg-=vec3(33.,34.,34.)*bell((uv-vec2(.56,.426))/vec2(.57,.288));
  bg-=vec3(23.,17.,12.)*bell((uv-vec2(.355,.53))/vec2(.265,.215));
  bg+=vec3(8.,1.,-6.)*bell((uv-vec2(.82,.34))/vec2(.31,.26));
  bg+=vec3(13.,12.,11.)*bell((uv-vec2(.62,.747))/vec2(.36,.16));
  float band=uv.y+.57*uv.x+.044*sin(uv.x*4.6+1.2);
  bg+=vec3(8.,8.,9.)*bell(vec2((band-.847)*14.,(uv.x-.49)*2.1));
  bg=mix(bg,vec3(248.,247.,244.),.61*(1.-smoothstep(.09,.40,uv.x)));
  vec2 d=p-vec2(.025,.817);
  float shadow=bell(d/vec2(.63,.067))*24.+bell(d/vec2(.39,.035))*16.+bell(d/vec2(.83,.14))*6.;
  bg-=shadow*vec3(.94,1.,1.02);
  gl_FragColor=vec4((bg+2.4*grain)/255.,1.);
}
