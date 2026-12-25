import * as T from 'three'
import { type Sculpture, artwork } from './creation'
import { sculpture } from '../scene/artifact'
import { disposeTree } from '../scene/detail'
export function download(name: string, data: string | Blob, type = 'application/json') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data)
  a.download = name
  a.href = url
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export function model(g: Sculpture) {
  const m = sculpture(g)
  m.updateMatrixWorld()
  let offset = 1
  const lines = ['# NØA / ' + g.code]
  m.traverse((c) => {
    if (!(c instanceof T.Mesh)) return
    const a = c.geometry.getAttribute('position'),
      indices = c.geometry.getIndex(),
      v = new T.Vector3()
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(c.matrixWorld)
      lines.push(
        'v ' +
          v
            .toArray()
            .map((x) => x.toFixed(6))
            .join(' '),
      )
    }
    for (let i = 0; i < (indices?.count ?? a.count); i += 3)
      lines.push('f ' + [0, 1, 2].map((j) => offset + (indices ? indices.getX(i + j) : i + j)).join(' '))
    offset += a.count
  })
  disposeTree(m)
  return lines.join('\n')
}
export function still(g: Sculpture) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: false }),
    s = new T.Scene(),
    camera = new T.OrthographicCamera(-1.65, 1.65, 1.65, -1.65, 0.1, 16),
    mesh = sculpture(g)
  r.setSize(2560, 2560)
  camera.position.z = 5
  mesh.rotation.set(0.28, g.angle, 0.2)
  s.add(mesh)
  r.setClearColor(0xf1f1ed)
  r.render(s, camera)
  r.domElement.toBlob((b) => {
    if (b) download('NOA-' + g.code + '.png', b)
    disposeTree(mesh)
    r.dispose()
    r.forceContextLoss()
  })
}
export function edition(g: Sculpture) {
  // Inline a geometry-only viewer. It has no access to the parent app or the profile.
  const points = JSON.stringify(artwork(g)).replaceAll('<', '\\u003c')
  return `<!doctype html><meta charset="UTF-8"><title>NØA / OBJECT ${g.code}</title><style>body{margin:0;background:#f3f3ef;color:#181a1b;font:13px monospace;overflow:hidden}canvas{cursor:grab;width:100vw;height:100vh}p{position:fixed;left:5vw;top:5vh;letter-spacing:2px}small{position:fixed;bottom:5vh;left:5vw}</style><canvas></canvas><p>MORPHOSIS　 /　 NØA　 ${g.code}</p><small>拖动旋转　 ·　 滚轮缩放　 ·　 双击暂停</small><script>
const g=${points},c=document.querySelector('canvas'),p=c.getContext('2d');let a=0,b=.4,z=1,d=false,auto=true,t=0;
onresize=()=>{c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio};onresize();c.onpointerdown=e=>{d=true;c.setPointerCapture(e.pointerId)};c.onlostpointercapture=c.onpointerup=()=>d=false;c.onpointermove=e=>{if(d){a+=e.movementX*.008;b+=e.movementY*.008}};c.ondblclick=()=>auto=!auto;c.onwheel=e=>z=Math.max(.25,Math.min(3,z*Math.exp(-e.deltaY*.001)));
function draw(){if(auto&&!d){a+=.005;t+=.01}const r=Math.min(c.width,c.height)*.32*z;p.setTransform(r,0,0,-r,c.width/2,c.height/2);p.clearRect(-10,-10,20,20);p.lineCap='round';let rows=[];function rot(x,y,w){let u=x*Math.cos(a)-w*Math.sin(a),q=x*Math.sin(a)+w*Math.cos(a);return [u,y*Math.cos(b)-q*Math.sin(b),y*Math.sin(b)+q*Math.cos(b)]}
for(let i=0;i<160;i++){const v=g.points[i],u=i*Math.PI/80;for(let j=0;j<3;j++){const f=k=>{let w=g.points[k%160],h=k*Math.PI/80,q=j*2.094+h*g.petals,s=.054*Math.cos(q);return rot(w.x+s*Math.cos(h),w.y+s*Math.sin(h),w.z+.054*Math.sin(q))};rows.push([f(i),f(i+1),j===0?.086:.046,j])}if(i%Math.floor(160/g.petals)===0){let q=rot(v.x,v.y,v.z);rows.push([[0,0,0],q,.022,1],[q,q,.13,0],[q.map(x=>x*.43),q.map(x=>x*.92),.142+.023*Math.sin(t+i),0])}}
rows.sort((a,b)=>a[0][2]-b[0][2]);for(const [v,w,k,j] of rows){for(const [m,l] of [[1,23],[.87,j===1?44:146],[.68,j===0?208:92],[.34,249],[.09,255]]){p.strokeStyle='rgb('+l+','+l+','+(l+1)+')';p.lineWidth=k*m;p.beginPath();p.moveTo(v[0],v[1]+(1-m)*k*.18);p.lineTo(w[0],w[1]+(1-m)*k*.18);p.stroke()}}requestAnimationFrame(draw)}draw();<\/script>`
}
