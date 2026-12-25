import * as T from 'three'
import { Kinetics } from './kinetics'
import type { RuntimeFrame } from '../runtime/types'
export class Afterimages {
  root = new T.Group()
  layers: { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; bank: Kinetics }[] = []
  shadow: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(private source: T.Mesh) {
    const orig = source.material as T.ShaderMaterial
    const mat = new T.ShaderMaterial({
      vertexShader: orig.vertexShader
        .replace(
          'gl_Position=projectionMatrix*viewMatrix*q;',
          `q.xy-=lightAngle.xy*(.46+.17*q.z)/max(.23,lightAngle.z);q.z=-2.;gl_Position=projectionMatrix*viewMatrix*q;`,
        )
        .replace('uniform vec2 pointer;', 'uniform vec2 pointer;uniform vec3 lightAngle;'),
      fragmentShader: 'void main(){gl_FragColor=vec4(.122,.14,.15,.35);}',
      defines: orig.defines,
      uniforms: { ...orig.uniforms, lightAngle: orig.uniforms.keyLamp },
      transparent: true,
      depthWrite: true,
      depthFunc: T.LessDepth,
      side: T.DoubleSide,
    })
    this.shadow = new T.Mesh(source.geometry, mat)
    this.shadow.frustumCulled = false
    this.shadow.visible = false
    source.add(this.shadow)
  }
  update(r: RuntimeFrame, base: T.Group, quality: number) {
    this.shadow.visible = r.shadow > 0.01
    const count = Math.min(r.ghosts.length, quality === 0 ? 2 : 4)
    for (let i = 0; i < count; i++) {
      if (!this.layers[i]) {
        const orig = this.source.material as T.ShaderMaterial,
          bank = new Kinetics()
        const mat = new T.ShaderMaterial({
          vertexShader: orig.vertexShader,
          fragmentShader: `varying vec3 N;void main(){float edge=pow(1.-abs(normalize(N).z),3.);gl_FragColor=vec4(.42,.51,.56,${(1 / (i + 2)).toFixed(2)}*(.05+.53*edge));}`,
          defines: orig.defines,
          uniforms: { ...orig.uniforms, ...bank.uniforms },
          transparent: true,
          depthWrite: false,
        })
        const mesh = new T.Mesh(this.source.geometry, mat)
        mesh.frustumCulled = false
        this.root.add(mesh)
        this.layers.push({ mesh, bank })
      }
      const { mesh, bank } = this.layers[i],
        echo = r.ghosts[i]
      mesh.visible = true
      bank.upload({ ...r, drive: echo.drive, offsets: echo.offsets })
      mesh.position.copy(base.position)
      mesh.position.z -= 0.13 * (i + 1)
      mesh.position.x += echo.shift - r.bodyOffset.x - 0.085 * (i + 1)
      mesh.position.y += echo.lift - r.bodyOffset.y
      mesh.rotation.copy(base.rotation)
      mesh.rotation.z += echo.turn - r.orbit
      mesh.rotation.y += echo.yaw - r.yaw
      mesh.scale.copy(base.scale).multiplyScalar(echo.zoom / Math.max(0.1, r.scale))
    }
    for (let i = count; i < this.layers.length; i++) this.layers[i].mesh.visible = false
  }
}
