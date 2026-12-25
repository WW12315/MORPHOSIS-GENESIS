import * as T from 'three'
import { Strand } from './strand'
import { Geometry, v, mat as M, cos, sin } from './surface'
import { TAU, mix, type Frame } from '../state'
import studio from '../shaders/studio.glsl?raw'
import fluid from '../shaders/fluid.frag.glsl?raw'

function pos(r: number, a: number, h: number) {
  return v(cos(a) * r, sin(a) * r, h)
}
export function reverseSide() {
  const g = new Geometry()
  for (let j = 0; j < 5; j++) {
    const rad = [1.32, 1.57, 2.28, 2.59, 3.53][j]
    const count = [45, 64, 38, 48, 76][j]
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count,
        dx = TAU / count
      const r = j === 2 ? 0.66 : j === 4 ? 0.96 : 0.25
      const surface = (s: number, w: number, h: number) =>
        pos(
          rad + w * r,
          a + dx * s * 0.904 + w * (j % 2 ? -0.095 : 0.13),
          -0.15 * w + 0.12 * sin(w * 3.14) - 0.1 * j + h + (j === 2 ? 0.14 * pow2(s) : 0),
        )
      g.panel(
        surface,
        0.085,
        i % 7 === 1 ? M.edge : M.wall,
        () => (j % 2 ? -j * 0.42 : j * 0.34 + 0.08),
        v(),
        3,
        5,
        0.01,
      )
      if (i % 2 === 1)
        g.sphere(
          surface(0.5, 0.36, 0.009),
          v(0, 0, 1),
          0.019,
          0.01,
          M.edge,
          j % 2 ? -j * 0.42 : j * 0.34 + 0.08,
          v(),
          7,
          4,
        )
    }
    for (let b = 0; b < 4; b++)
      g.tube(
        (s) => pos(rad + b * 0.044 - 0.1, s * TAU, 0.016 - 0.1 * j),
        b === 0 ? 0.04 : 0.009,
        b === 3 ? M.edge : M.wall,
        170,
        6,
        () => (j % 2 ? -j * 0.42 : j * 0.34 + 0.08),
      )
  }
  for (let j = 0; j < 26; j++) {
    const a = (TAU * j) / 26 + sin(7 * j) * 0.145
    for (let i = 0; i < 6; i++) {
      const ctr = (s: number) =>
        pos(
          1.53 + 7 * s,
          a + 0.25 * sin(s * 5 + j * 0.32) + 0.03 * i * (1 - s) + 0.12 * s,
          -0.4 + 0.26 * sin(9 * s + i * 0.3) - 0.1 * i,
        )
      g.tube(ctr, i === 3 ? 0.096 : 0.019 + 0.013 * (i % 3), i === 0 ? M.edge : M.wall, 40, 7, () => 0.15)
    }
  }
  // Suspended signal organ. Nested folded ribbons encircle a void, not an eyeball.
  for (let i = 0; i < 28; i++) {
    const a = (i * TAU) / 28
    const cable = (s: number) =>
      pos(
        0.33 + 1.23 * s + 0.048 * sin(11 * s + i),
        a - 0.42 * (1 - s) + 0.04 * sin(i * 5 + 6 * s),
        0.24 - 0.23 * cos(s * 5.1 + i * 0.17),
      )
    g.tube(cable, i % 4 === 0 ? 0.014 : 0.006, i % 5 === 0 ? 15 : 13, 24, 7, () => 0.08)
  }
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7
    const contour = (s: number, w: number, h: number) => {
      const p = a + 3.24 * s + 0.45 * (w - 0.5) + 0.17 * sin(8 * s + a)
      const r = 0.26 + 0.12 * sin(6 * s + a + 2 * w) + 0.27 * Math.sin(s * 3.14) + 0.014 * cos(3 * a) + h
      return pos(r, p, 0.41 + 0.29 * sin(a + s * 6) + 0.045 * sin(6 * w + a))
    }
    g.panel(contour, 0.02, i % 2 === 0 ? 14 : 16, () => 0.08, v(), 34, 10, 0.006)
    g.tube(
      (s) => contour(s, 0.095, 0.011),
      0.009,
      15,
      52,
      6,
      () => 0.08,
    )
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24,
      b = 0.68 + 0.265 * sin(i * 18.3),
      r = 0.013 + 0.031 * (0.5 + 0.5 * sin(i * 3.8))
    g.sphere(pos(b, a, 0.45 * sin(i * 0.713)), v(0, 0, 1), r, r, i % 4 === 0 ? 15 : 16, 0.08, v(), 9, 7)
  }
  return g.build()
}
function clampFluid(x: number) {
  return Math.min(1, Math.max(0.001, x))
}
function pow2(x: number) {
  return x * x
}

export function fluidCore(uniforms: Record<string, T.IUniform>, quality: T.IUniform) {
  const drops = Array.from({ length: 18 }, () => new T.Vector4())
  const local = new T.Vector2()
  const mesh = new T.Mesh(
    new T.PlaneGeometry(6.7, 6.7),
    new T.ShaderMaterial({
      uniforms: {
        ...uniforms,
        pointerLocal: { value: local },
        lobes: { value: drops },
        scatter: { value: 0 },
        quality,
      },
      vertexShader: `varying vec2 screenUV; void main(){screenUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: studio + fluid,
    }),
  )
  mesh.frustumCulled = false
  function update(f: Frame, x: number, y: number, scale: number) {
    const core=f.runtime?.core??0
    mesh.visible = f.liquid > 0.003 || core>.01
    if (!mesh.visible) return
    const size = scale * (f.liquid > 0.003 ? 0.91 + 0.09 * f.liquid : 0.255 + 0.22 * core)
    mesh.scale.setScalar(size)
    mesh.position.set(
      x + (f.runtime?.coreBias.x ?? 0),
      y + (f.runtime?.coreBias.y ?? 0),
      0.78 + 0.97 * f.liquid,
    )
    local.copy(uniforms.pointer.value).sub(new T.Vector2(x, y)).divideScalar(size)
    local.clampLength(0, 2.38)
    mesh.material.uniforms.scatter.value = f.scatter
    const contraction = f.impulse * (1 - f.scatter)
    const time = f.time+(f.runtime?.coreFlux??0),
      r = Math.max(f.liquid,core)
    for (let i = 0; i < 18; i++) {
      const isCore = i < 10
      const a = (i * TAU) / 10 + time * 0.174 + f.yaw,
        b = a * 2.3 + time * (isCore ? 0.54 : 1.28) + f.pitch
      const R = 1.38 - contraction * 0.32 + (1 - f.vitality) * 0.08 + 0.22 * sin(b) + 0.15 * sin(a * 3.23 + time * 0.73) + f.scatter * (i % 3 ? -0.24 : 0.45)
      const z = (0.29 + 0.28 * Math.sin(f.pitch)) * sin(2 * a + 1.1 * f.yaw) + 0.21 * cos(b)
      let rad =
        (0.6 + 0.182 * sin(a * 2 + time * 0.24) + 0.1 * cos(b + time * 0.5)) *
        (0.51 + 0.49 * r) *
        (1 - f.scatter * 0.61) *
        (1 + contraction * 0.14)
      const radial = f.liquid > 0.003 ? R : R * (0.358 + 0.128 * Math.sin(time * 0.9))
      let dx = radial * cos(a),
        dy = radial * sin(a) * (0.97 - 0.14 * Math.sin(f.pitch))
      if (!isCore) {
        const alt = i * 0.29 + time * 0.11
        rad = 0.058 + 0.127 * (0.5 + 0.5 * cos(i * 1.24))
        const orbit = (f.liquid > 0.003 ? 2.13 : 1.65) + 0.33 * sin(alt + time * 0.46)
        dx = orbit * cos(a * 1.47 + alt)
        dy = orbit * sin(a * 1.47 + alt)
      }
      if (i === 9 && f.liquid <= 0.003) {
        dx = 0
        dy = 0.034
        rad = 0.77
      }
      const near = Math.exp(-0.69 * ((dx - local.x) ** 2 + (dy - local.y) ** 2))
      dx = mix(dx, local.x, (f.pressure * 0.77 + (f.x >= 0 ? 0.078 : 0)) * near)
      dy = mix(dy, local.y, (f.pressure * 0.77 + (f.x >= 0 ? 0.078 : 0)) * near)
      drops[i].set(dx, dy, z, rad * clampFluid(r * (1.6 + 0.21 * cos(3 * i)) - 0.029))
    }
    const pull = f.pressure * r
    if (pull > 0.01) {
      drops[17].set(local.x, local.y, 0.13, pull * 0.325)
      const a = Math.atan2(local.y, local.x)
      drops[16].set(mix(local.x, 1.37 * cos(a), 0.49), mix(local.y, 1.37 * sin(a), 0.49), 0.04, pull * 0.273)
    }
  }
  return { mesh, update }
}

// A dynamically swept filament with a true 3D radius, not a cursor overlay.
export function filament(width = 1, side = 1) {
  const sections = 60,
    sides = 10
  const strand = new Strand(sections)
  const path = new T.LineCurve3(v(), v(1, 0, 0))
  const geo = new T.TubeGeometry(path, sections, 0.02, sides, false)
  const end = v(),
    toward = v(),
    right = v(),
    up = v(),
    tmp = v(),
    cz = v(0, 0, 1),
    cy = v(0, 1, 0)
  const mat = new T.ShaderMaterial({
    uniforms: { red: { value: 0 }, back: { value: 0 } },
    vertexShader: `varying vec3 n;varying vec2 st; void main(){n=normal;st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      studio +
      `varying vec3 n; varying vec2 st; uniform float red,back;void main(){ vec3 c=mercury(normalize(n),vec3(0.),back); c+=vec3(.95,.132,.047)*red*(.38+.62*st.x);gl_FragColor=vec4(c,1.);}`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  const pos = geo.getAttribute('position'),
    norm = geo.getAttribute('normal')
  function update(f: Frame, from: T.Vector3, to: T.Vector3, reach = f.reach) {
    mesh.visible = reach > 0.003
    if (!mesh.visible) {
      strand.reset()
      return
    }
    mat.uniforms.red.value = Math.max(f.flare, f.impulse * 0.78)
    mat.uniforms.back.value = f.under
    end.copy(from).lerp(to, reach)
    strand.update(from, end, f.dt, f.time, side)
    for (let i = 0; i <= sections; i++) {
      const u = i / sections,
        r =
          reach * width *
          (0.011 + 0.064 * (1 - u) ** 5 + 0.021 * Math.exp(-((u - 0.97) ** 2) / 0.0007)) *
          (i === sections ? 0.08 : 1)
      const center = strand.points[i]
      strand.tangent(i, toward)
      if (!i) right.crossVectors(toward, Math.abs(toward.z) > 0.99 ? cy : cz).normalize()
      else {
        right.addScaledVector(toward, -right.dot(toward))
        if (right.lengthSq() < 1e-6) right.crossVectors(toward, Math.abs(toward.z) > 0.99 ? cy : cz)
        right.normalize()
      }
      up.crossVectors(right, toward).normalize()
      for (let j = 0; j <= sides; j++) {
        const idx = i * (sides + 1) + j,
          k = (j * TAU) / sides
        tmp.copy(right).multiplyScalar(-cos(k)).addScaledVector(up, sin(k)).normalize()
        norm.setXYZ(idx, tmp.x, tmp.y, tmp.z)
        tmp.multiplyScalar(r).add(center)
        pos.setXYZ(idx, tmp.x, tmp.y, tmp.z)
      }
    }
    norm.needsUpdate = pos.needsUpdate = true
  }
  return { mesh, update }
}
