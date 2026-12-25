import { Geometry, v, mat as M, cos, sin, abs, pow, sqrt, type Vec } from './surface'
import { ease, clamp, mix, TAU, PI } from '../state'

import { normalAngle as angle, centerline } from '../embodiment/bodyPlan'
export function point(t: number) {
  const p = centerline(t)
  return v(p.x, p.y, p.z)
}
const gauss = (x: number, s: number) => Math.exp((-x * x) / (s * s))
function radius(t: number) {
  return (
    (0.24 + 0.33 * gauss(t - 0.235, 0.148) + 0.23 * gauss(t - 0.69, 0.125) + 0.08 * gauss(t - 0.1, 0.106)) *
    (0.055 + 0.945 * sqrt(1 - pow(1 - clamp(t / 0.125), 2))) *
    (1 - 0.81 * pow(clamp((t - 0.71) / 0.29), 1.47))
  )
}
function radial(t: number, p: number) {
  const a = angle(t)
  return v(cos(a) * cos(p), sin(a) * cos(p), sin(p))
}
function body(t: number, p: number, h: number, add = 0) {
  return point(t).addScaledVector(radial(t, p), radius(t) * h + add)
}
function bolt(g: Geometry, P: Vec, n: Vec, d: Vec, r: number, t: number) {
  g.sphere(P, n, r, r * 0.23, M.rubber, t, d, 14, 4)
  g.sphere(P.clone().addScaledVector(n, r * 0.14), n, r * 0.76, r * 0.2, M.titanium, t, d, 12, 4)
  g.sphere(P.clone().addScaledVector(n, r * 0.3), n, r * 0.39, r * 0.087, M.gun, t, d, 6, 3)
}
function center(g: Geometry) {
  const K = 54
  for (let i = 0; i <= 154; i++)
    for (let j = 0; j < K; j++) {
      const t = i / 154,
        a = (TAU * j) / K
      g.vert(body(t, a, 0.683 + 0.008 * cos(226 * t)), t, j / K, M.bone, t, v(), 0.7)
      if (i) {
        const k = (i - 1) * K,
          l = (j + 1) % K
        g.quad(k + j, k + K + j, k + K + l, k + l)
      }
    }
  // Nickel bundles wound under the armor. Alternating socket, braid and ferrule.
  for (let i = 0; i < 34; i++) {
    const p = (i * TAU) / 34
    g.tube(
      (s) => body(s, 0.23 * sin(11 * s) + p + 0.04 * cos(11 * s + p), 0.697 + 0.026 * sin(42 * s + p)),
      (s) => radius(s) * (0.027 + 0.02 * (i % 4 === 0 ? 1 : 0)),
      [M.titanium, M.bone, M.brushed, M.gun, M.nerve][i % 5],
      95,
      6,
      (s) => s,
      undefined,
      0.75,
    )
  }
  for (let i = 0; i < 64; i++) {
    const f = 0.012 + i * 0.01525,
      a = 0.2 + 0.4 * sin(15 * f),
      span = i % 4 === 0 ? 0.006 : 0.0028
    const tt = (s: number, u: number) => f + span * (s - 0.5) + 0.005 * sin(u * TAU + a)
    g.panel(
      (s, u, h) => body(tt(s, u), u * TAU, i % 4 ? 0.766 : 0.79, h),
      0.022,
      i % 4 ? M.gun : M.titanium,
      tt,
      v(),
      3,
      22,
      0.004,
      0.79,
    )
  }
}
function shell(g: Geometry) {
  // Each longitudinal carapace plate has its own diagonal cut, crown, groove and lip.
  const sections = [
    0.007, 0.051, 0.111, 0.212, 0.356, 0.471, 0.546, 0.627, 0.71, 0.776, 0.846, 0.898, 0.935, 0.961, 0.982,
  ]
  for (let i = 0; i < sections.length - 1; i++) {
    const t0 = sections[i],
      t1 = sections[i + 1],
      mid = (t0 + t1) * 0.5,
      R = radius(mid)
    const cut = (at: number, j: number, w: number) =>
      at +
      sin(PI * clamp(at)) * (0.116 * (0.53 - w) + 0.025 * sin(PI * w) + 0.009 * sin(3.7 * j) * (w - 0.36))
    const twist = (t: number) => 0.12 + 0.36 * sin(7.1 * t - 0.9) + 0.066 * sin(14 * t)
    for (const [layer, begin, end, scale, material] of [
      [0, -0.6, -0.12, 1.017, M.pearl],
      [1, -0.01, 1.67, 1.09, i === 3 ? M.insignia : M.pearl],
      [2, 1.73, 2.02, 0.984, M.titanium],
      [3, 4.07, 5.59, 1.023, M.pearl],
    ]) {
      if (layer === 2 && i > 11) continue
      const wide = layer === 1,
        main = layer === 1 || layer === 3
      const tt = (u: number, w: number) => {
        const l = (mix(begin, end, w) + 0.6) / 2.64
        const ww = layer === 3 ? 1 - w * 0.67 : l
        return (
          mix(cut(t0, i, ww), cut(t1, i + 1, ww), u) +
          (0.5 - u) * (0.0025 + 0.006 * gauss(mid - 0.34, 0.207) + 0.003 * gauss(mid - 0.75, 0.131))
        )
      }
      const ang = (u: number, w: number) => {
        const t = tt(u, w)
        return (
          mix(begin, end, w) + twist(t) + (main ? 0.14 * sin(PI * u) * (0.4 + w * 0.6) : 0.015 * sin(u * PI))
        )
      }
      const shape = (u: number, w: number, h: number) => {
        const t = tt(u, w),
          a = ang(u, w),
          crown = 0.075 * sin(w * PI) * sin(PI * u)
        return body(
          t,
          a,
          scale + crown + 0.081 * (0.42 - u) + 0.025 * sin(u * PI) + 0.019 * cos(2 * w * PI) * sin(u * PI),
          h,
        )
      }
      const d = radial(mid, ang(0.5, 0.5)).multiplyScalar(main ? 1.06 : 0.82)
      d.x -= sin(angle(mid)) * 0.14
      d.y += cos(angle(mid)) * 0.14
      g.bindJoint(shape(0.5, 0.04, 0), mid, 'shell')
      g.panel(
        shape,
        Math.min(0.064, R * 0.21),
        material,
        tt,
        d,
        main ? 24 : 12,
        main ? 22 : 6,
        Math.min(R * 0.039, 0.014),
        layer === 2 ? 0.86 : 1,
      )
      if (!wide || i > 11) continue
      // Narrow metallic bearing edge that is visible when the shell opens.
      g.tube(
        (s) => shape(0.92 * s + 0.04, 0.995, -0.029),
        0.009,
        M.brushed,
        17,
        7,
        (s) => tt(s, 1),
        d,
      )
      if (i >= 1 && i <= 9) {
        const r = 0.015 + 0.023 * R
        for (const w of i === 3 || i === 5 || i === 1 ? [0.094, 0.895] : [0.875]) {
          bolt(g, shape(0.84, w, 0.001), radial(tt(0.84, w), ang(0.84, w)), d, r, mid)
        }
      }
      if ([2, 4, 6, 9].includes(i)) {
        for (let j = 0; j < (i < 5 ? 7 : 4); j++) {
          const u = 0.1 + 0.042 * j
          g.tube(
            (s) => shape(u + 0.02 * sin(PI * s), 0.1 + 0.148 * s, 0.0003),
            (s) => 0.009 * pow(Math.max(0.001, sin(s * PI)), 0.19),
            M.bone,
            7,
            6,
            (s) => tt(u, s * 0.14 + 0.1),
            d,
          )
        }
      }
    }
    g.joint = 0
    // Narrow, dark separators follow, rather than float above, the large plates.
    if (i > 0) {
      const tt = (u: number, w: number) => cut(t0, i, w) + 0.012 * (u - 0.5)
      g.panel(
        (u, w, h) => body(tt(u, w), mix(-0.6, 2.04, w) + twist(tt(u, w)), 1.002, h),
        0.04,
        M.gun,
        tt,
        radial(t0, 0.74).multiplyScalar(0.49),
        3,
        24,
        0.005,
        0.81,
      )
    }
  }
}
function branchiae(g: Geometry) {
  // A fan of crescent-shaped lamellae set into the inner edge of the spine.
  const count = 50
  for (let i = 0; i < count; i++) {
    const t = 0.034 + 0.891 * (i / (count - 1)),
      p = angle(t),
      R = radius(t)
    const amp = gauss(t - 0.285, 0.19) + 0.65 * gauss(t - 0.67, 0.115)
    const top = 1.96 + 0.33 * sin(t * 7.1 - 0.9)
    const tt = (u: number, w: number) =>
      t + (u - 0.5) * (0.0102 + 0.003 * w) + (0.022 + 0.032 * amp) * sin(w * PI * 0.91) - 0.007 * w
    const phi = (u: number, w: number) => mix(top, 4.21, w) + 0.046 * sin(PI * u)
    const scale = (u: number, w: number) =>
      0.862 + (0.155 + 0.53 * amp) * pow(sin(PI * w), 1.5) + 0.08 * sin(2 * PI * w) + 0.058 * (1 - u)
    const shape = (u: number, w: number, h: number) => body(tt(u, w), phi(u, w), scale(u, w), h)
    const d = radial(t, PI + 0.2 * sin(12 * t)).multiplyScalar(0.39 + 0.16 * amp)
    d.z += 0.16 * cos(12 * t)
    g.bindJoint(shape(0.5, 0.035, 0), t, 'gill')
    g.panel(shape, Math.min(0.06, R * 0.16), i % 6 === 0 ? M.brushed : M.titanium, tt, d, 4, 21, 0.009, 0.88)
    if (i > 1 && i < 45) {
      const lamina = (u: number, w: number, h: number) => shape(0.055 + u * 0.73, 0.03 + w * 0.66, h + 0.018)
      g.panel(lamina, 0.016, i % 4 === 3 ? M.gun : i < 20 ? M.brushed : M.titanium, tt, d, 4, 14, 0.004, 0.95)
      bolt(g, shape(0.44, 0.103, 0.021), radial(t, top + 0.22), d, 0.018 * R + 0.008, t)
    }
    if (i % 2 === 0) {
      const pt = body(t, 2.73, 1),
        K = point(t + 0.042)
      K.z += R * 0.45
      g.tube(
        (s) => K.clone().lerp(pt, s),
        0.023,
        M.gun,
        3,
        8,
        () => t,
        d,
      )
      g.sphere(pt, v(cos(p), sin(p), 0), 0.039, 0.07, M.titanium, t, d, 10, 6)
    }
  }
  g.joint = 0
}
function tendons(g: Geometry) {
  // Parallel wire runs spring from beneath the shell and dive back into it.
  for (let i = 0; i < 22; i++) {
    const a = i % 3,
      m = i % 6
    const start = a === 0 ? 0.013 : 0.085 + 0.03 * (m % 2),
      end = a === 0 ? 0.966 : 0.89 + 0.036 * sin(i)
    const path = (s: number) => {
      const t = mix(start, end, s)
      const phi =
        a === 0
          ? -0.23 + 0.147 * sin(11 * t + i * 0.1) + 0.022 * i
          : a === 1
            ? 2.1 + 0.16 * sin(9 * t) + i * 0.014
            : 5.78 + 0.18 * sin(21 * t) + i * 0.05
      const r =
        0.97 + 0.23 * sin(t * 13 + i * 0.17) + 0.12 * cos(t * 17 + i * 0.2) + 0.12 * gauss(t - 0.4, 0.2)
      return body(t, phi, r, 0.047 * pow(sin(PI * s), 2))
    }
    g.tube(
      path,
      (s) => (0.007 + 0.0035 * (m % 4)) * pow(Math.max(0, sin(PI * s)), 0.2),
      m === 1 ? M.nerve : m % 3 === 0 ? M.chrome : M.gun,
      136,
      7,
      (s) => mix(start, end, s),
      (s) => radial(s, a === 1 ? 2.75 : 0).multiplyScalar(0.2),
    )
  }
  // Tapered capillary bundles remain rooted in the moving ends of the rail.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.83,
      t = i < 4 ? 0.09 : 0.88,
      end = i < 4 ? 0.012 : 0.985
    const path = (s: number) =>
      body(mix(t, end, s), a + s, 0.76 + 0.3 * s).add(
        v(
          (i < 4 ? 1 : -1) * s * s * (0.14 + 0.19 * cos(i)),
          s * s * (i < 4 ? 0.11 : -0.13),
          0.12 * sin(PI * s),
        ),
      )
    g.tube(
      path,
      (s) => 0.014 * (1 - 0.9 * s),
      i === 1 ? M.nerve : M.chrome,
      26,
      6,
      (s) => mix(t, end, s),
    )
  }
}
// The guard is a continuous crescent made of individually hinged, swept porcelain feathers.
function vanes(g: Geometry) {
  for (let j = 0; j < 27; j++) {
    const t = 0.105 + j * 0.0233
    const strength = 0.45 + 0.55 * gauss(t - 0.295, 0.16) - 0.14 * gauss(t - 0.5, 0.1)
    const offset = radial(t, 2.38).multiplyScalar(0.38)
    offset.z += 0.19
    const tt = (s: number, w: number) =>
      t + 0.065 * strength * w - 0.027 * w * w + 0.017 * (s - 0.5) * (1 - 0.73 * w)
    const shape = (s: number, w: number, h: number) => {
      const base = tt(s, w)
      const phi = 1.86 + 0.31 * sin(base * 7.15 - 0.95) + w * (1.4 - 0.08 * cos(j * 0.4))
      const q = 0.908 + 0.135 * sin(PI * w) + strength * 0.64 * pow(w, 1.32) + 0.05 * (0.5 - s)
      return body(base, phi, q, h)
    }
    g.bindJoint(shape(0.5, 0.035, 0), t, 'vane')
    g.panel(shape, 0.035, j % 7 === 6 ? M.chrome : j < 16 ? M.pearl : M.brushed, tt, offset, 5, 21, 0.009)
    g.tube(
      (s) => shape(0.08, 0.09 + s * 0.86, -0.017),
      0.009,
      M.gun,
      18,
      5,
      (s) => tt(0.1, s),
      offset,
    )
    if (j % 3 === 1) bolt(g, shape(0.49, 0.13, 0), radial(t, 2.19), offset, 0.019, t)
  }
  g.joint = 0
  g.category = 0
  // Offset porcelain sails. Their four independent roots keep the saved hinge ABI.
  const sails = [
    [0.26, -1.92, 1.64, 0.45, 0.51, 0.23],
    [0.365, -1.97, -0.93, 0.34, 0.43, 0.47],
    [0.596, 2.03, 1.22, -0.19, 0.49, 0.1],
    [0.746, 1.61, -1.93, 0.13, 0.37, -0.53],
  ]
  for (const [index, [t, x, y, z, width, bank]] of sails.entries()) {
    const A = point(t),
      B = v(x, y, z),
      side = index < 2 ? -1 : 1
    const D = B.clone().sub(A).normalize(),
      N = v(-D.y, D.x, 0).normalize()
    const drift = v(side * 0.74, bank, 0.22)
    const travel = () => t
    const curve = (s: number) =>
      A.clone()
        .lerp(B, s)
        .addScaledVector(N, (index % 2 === 0 ? 0.37 : -0.29) * sin(PI * s))
        .add(v(0, 0, 0.24 * sin(2.8 * s)))
    const plate = (s: number, w: number, h: number) => {
      const tail = pow(Math.max(0, sin(PI * s)), 0.68),
        q = w * 2 - 1
      return curve(s)
        .addScaledVector(N, q * width * (0.13 + 0.86 * tail) * (1.06 - 0.39 * s))
        .addScaledVector(D, (-0.22 * q * q - 0.15 * q) * tail + 0.06 * q)
        .add(v(0, 0, 0.12 + 0.12 * s + tail * (0.29 - 0.32 * q * q + bank * q) + h))
    }
    g.bindJoint(A, t, 'shield')
    const tip = (s: number, w: number, h: number) => plate(0.19 + 0.81 * s, w, h)
    g.panel(tip, 0.073, index === 2 ? M.insignia : M.pearl, travel, drift, 42, 24, 0.018)
    g.panel(
      (s, w, h) => plate(0.08 + 0.86 * s, w, h - 0.099),
      0.067,
      M.titanium,
      travel,
      drift,
      28,
      14,
      0.012,
    )
    for (let k = 0; k < 6; k++) {
      const d = k * 0.14 + 0.12
      g.tube(
        (s) => plate(s * 0.92, d, -0.174),
        k % 2 ? 0.018 : 0.033,
        k === 3 ? M.nerve : M.chrome,
        36,
        7,
        travel,
        drift,
      )
    }
    for (const edge of [0.045, 0.97])
      g.tube((s) => tip(0.09 + s * 0.82, edge, 0.003), 0.008, M.gun, 36, 6, travel, drift)
    for (const u of [0.17, 0.81]) bolt(g, tip(u, 0.5, 0.008), v(0, 0, 1), drift, 0.028, t)
    g.sphere(A, D, 0.145, 0.31, M.titanium, t, drift, 24, 14)
    // Recessed louvers, orange capillaries and separate ceramic lip.
    for (let j = 0; j < 11; j++) {
      const u = 0.11 + 0.018 * j
      g.tube(
        (s) => tip(u + 0.031 * s, 0.16 + s * (0.14 + 0.004 * j), 0.008),
        0.009,
        j === 2 ? M.nerve : M.rubber,
        7,
        6,
        travel,
        drift,
      )
    }
    g.tube(
      (s) => tip(0.18 + 0.69 * s, 0.84 - 0.11 * sin(s * PI), 0.011),
      0.007,
      M.rubber,
      36,
      6,
      travel,
      drift,
    )
    g.tube(
      (s) => tip(0.36 + 0.36 * s, 0.84 - 0.11 * sin((0.26 + 0.52 * s) * PI), 0.019),
      0.008,
      M.nerve,
      26,
      7,
      travel,
      drift,
    )
    const leaf = (u: number, w: number, h: number) =>
      plate(0.076 + 0.72 * u, 0.01 - 0.19 * w - 0.16 * sin(u * PI), h - 0.09 * w)
    g.panel(leaf, 0.039, index % 2 === 0 ? M.brushed : M.pearl, travel, drift, 30, 9, 0.009)
    for (let k = 0; k < 13; k++) {
      const u = 0.12 + k * 0.041
      g.tube(
        (s) => plate(u + 0.038 * s, 0.93 + s * (0.26 + 0.35 * sin(u * PI)), -0.075 - 0.19 * s),
        0.012,
        k % 5 === 0 ? M.nerve : M.gun,
        12,
        6,
        travel,
        drift,
      )
    }
  }
  g.joint = 0
}
export function specimen() {
  const g = new Geometry()
  g.category = 2
  center(g)
  g.category = 0
  shell(g)
  g.category = 1
  branchiae(g)
  g.category = 3
  tendons(g)
  g.category = 1
  vanes(g)
  return { geometry: g.build(), joints:g.joints, pivots: new Float32Array(g.pivots) }
}
