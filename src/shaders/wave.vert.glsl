attribute vec4 tissue;
attribute vec3 restPosition;
attribute float impulse;
varying vec4 weave;
varying vec3 dir, base, local;
varying float ripple;
void main(){
  vec4 p = modelViewMatrix * vec4(position,1.);
  local = p.xyz + vec3(0.,0.,1./.139);
  dir = normalMatrix * normal;
  base = restPosition;
  weave = tissue;
  ripple = impulse;
  gl_Position = projectionMatrix * p;
}
