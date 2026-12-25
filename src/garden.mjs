// The plot around the house: terrace, planting, paths and garden lights.
// Everything is low in front and tall behind, so nothing hides the studio.
import * as T from '../assets/vendor/three.mjs'
import { group, mesh, box, ball, cylinder, rod, metal, lit } from './geometry.mjs'

const noise = (n) => {
  const s = Math.sin(n * 71.3) * 43758.5
  return s - Math.floor(s)
}
function slab(p, w, d, h, r, y, color, bevel = 0.06) {
  const s = new T.Shape(),
    x = w / 2,
    z = d / 2
  s.moveTo(-x + r, -z)
  s.lineTo(x - r, -z)
  s.quadraticCurveTo(x, -z, x, -z + r)
  s.lineTo(x, z - r)
  s.quadraticCurveTo(x, z, x - r, z)
  s.lineTo(-x + r, z)
  s.quadraticCurveTo(-x, z, -x, z - r)
  s.lineTo(-x, -z + r)
  s.quadraticCurveTo(-x, -z, -x + r, -z)
  const g = new T.ExtrudeGeometry(s, {
    depth: h - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 10,
  })
  g.rotateX(-Math.PI / 2)
  return mesh(p, g, color, 0, y + bevel, 0)
}
// A lumpy crown reads as foliage where a sphere reads as a balloon.
const lumps = (detail) => (_, k) => {
  const raw = new T.IcosahedronGeometry(1, detail)
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const g = T.mergeVertices(raw),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const n =
      1 +
      0.13 * Math.sin(x * 5 + k * 2) * Math.cos(y * 6 + k) +
      0.09 * Math.sin(z * 9 + x * 7 + k) +
      0.05 * Math.sin(y * 17 + z * 13)
    p.setXYZ(i, x * n, y * n, z * n)
  }
  g.computeVertexNormals()
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.count * 2), 2))
  return g
}
const near = Array.from({ length: 4 }, lumps(3)),
  far = Array.from({ length: 4 }, lumps(2))
let crowns = near
/** Build something with the light version of every crown. */
export function distant(build) {
  crowns = far
  build()
  crowns = near
}
function tuft(p, x, y, z, w, h, d, color, k = 0) {
  const m = mesh(p, crowns[Math.abs(Math.floor(k)) % 4], color, x, y, z)
  m.scale.set(w, h, d)
  m.rotation.y = k * 1.7
  return m
}
function leafy(p, x, z, k, { crown, bark }, seed, lift = 0) {
  const a = group(p, x, lift, z)
  a.scale.setScalar(k)
  const lean = (noise(seed) - 0.5) * 0.5
  rod(a, [0, -lift / k, 0], [lean * 0.6, 2.6, 0], 0.15, bark)
  for (const [i, [bx, by, bz]] of [
    [0.8, 3.5, 0.3],
    [-0.8, 3.4, -0.2],
    [0.1, 4, -0.5],
  ].entries())
    rod(a, [lean * 0.5, 2.1 + i * 0.15, 0], [bx, by, bz], 0.075, bark)
  for (let i = 0; i < 19; i++) {
    const t = i * 2.4 + seed,
      v = i / 18,
      r = 1.15 * Math.sqrt(1 - (v * 1.5 - 0.6) ** 2 * 0.75)
    const s = 0.5 + noise(seed + i) * 0.26
    const color =
      crown[Math.min(crown.length - 1, Math.floor(v * crown.length * 0.9 + noise(i + seed) * 0.8))]
    tuft(a, lean + Math.sin(t) * r, 3 + v * 2, Math.cos(t) * r, s, s * 0.82, s, color, i + seed)
  }
}
function birch(p, x, z, k, { crown, bark }, seed, lift = 0) {
  const a = group(p, x, lift, z)
  a.scale.setScalar(k)
  for (const [dx, dz, h] of [
    [0, 0, 5.4],
    [0.55, 0.25, 4.6],
    [-0.4, 0.35, 4.2],
  ]) {
    rod(a, [dx * 0.4, -lift / k, dz * 0.4], [dx * 1.5, h, dz * 1.5], 0.07, bark)
    for (let i = 0; i < 6; i++)
      tuft(
        a,
        dx * 1.4 + (noise(i + seed) - 0.5) * 1.1,
        h * 0.52 + i * 0.44,
        dz * 1.4 + (noise(i * 3 + seed) - 0.5) * 1.1,
        0.5,
        0.36,
        0.5,
        crown[(i + seed) % crown.length],
        i + seed,
      )
  }
}
function frond(length, droop) {
  const at = [],
    n = 12
  const spine = (k) => [
    k * length * (1 - droop * 0.22 * k),
    Math.sin(k * 1.9) * 0.5 - droop * k * k * 1.5,
  ]
  for (let i = 0; i < n; i++) {
    const a = i / n,
      b = (i + 1) / n,
      [ax, ay] = spine(a),
      [bx, by] = spine(b)
    // Feathered edge: each leaflet is one slim triangle pair.
    const w = 0.52 * Math.sin(Math.PI * Math.min(1, a * 0.86 + 0.12))
    for (const s of [-1, 1]) {
      const tip = [ax + 0.34, ay - w * 0.5, s * w]
      at.push(ax, ay, 0, bx, by, 0, ...tip, bx, by, 0, ax, ay, 0, ...tip)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
  g.computeVertexNormals()
  // Light both faces from above, or half of every palm turns black.
  const normal = g.attributes.normal
  for (let i = 0; i < normal.count; i++)
    if (normal.getY(i) < 0) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i))
  return g
}
const fronds = []
function palm(p, x, z, k, { crown, bark }, seed, lift = 0) {
  if (!fronds.length) fronds.push(frond(2.3, 0.5), frond(2.2, 0.95), frond(1.7, 0.1))
  const a = group(p, x, lift, z),
    bend = 0.5 + noise(seed) * 0.5,
    turn = seed * 2.1
  a.scale.setScalar(k)
  let last = [0, 0, 0]
  if (lift) rod(a, [0, -lift / k, 0], last, 0.17, bark)
  for (let i = 1; i <= 9; i++) {
    const v = i / 9,
      next = [Math.cos(turn) * bend * v * v * 1.6, v * 5.4, Math.sin(turn) * bend * v * v * 1.6]
    rod(a, last, next, 0.17 - v * 0.06, bark)
    cylinder(a, next[0], next[1], next[2], 0.19 - v * 0.06, 0.07, '#8d7355', 0.15 - v * 0.05, 10)
    last = next
  }
  for (let i = 0; i < 17; i++) {
    const m = mesh(a, fronds[i < 7 ? 1 : i < 13 ? 0 : 2], crown[i % crown.length], ...last)
    m.rotation.y = i * 2.4
  }
}
function pine(p, x, z, k, { pine: green, snow, bark }, seed, lift = 0) {
  const a = group(p, x, lift, z)
  a.scale.setScalar(k)
  rod(a, [0, -lift / k, 0], [0, 1.6, 0], 0.16, bark)
  for (let i = 0; i < 6; i++) {
    const r = 1.55 - i * 0.235,
      y = 1.35 + i * 0.68
    cylinder(a, 0, y, 0, 0.12, 1.15, green[(i + seed) % green.length], r, 13).rotation.y = i + seed
    cylinder(a, 0, y + 0.27, 0, 0.09, 0.66, snow, r * 0.62, 13).rotation.y = i * 2 + seed
  }
}
export const trees = { leafy, birch, palm, pine }
/** The nth tree of a mixed planting. */
export function planted(p, x, z, k, g, seed, lift = 0) {
  const kind = g.second && seed % 2 === 0 ? g.second : g.tree
  // Palms carry their crowns higher than anything else here.
  const more = lift && g.tree === 'palm' && kind !== 'palm' ? 1.2 : 0
  const crown = kind === 'palm' ? g.crown : g.mix[seed % g.mix.length]
  trees[kind](p, x, z, k, { ...g, crown }, seed, lift + more)
}

export function garden(parent, plan, theme, { pool, floodlight, shadow }) {
  const { width: W, depth: D, narrow } = plan,
    { side, front, back } = plan.plot,
    R = W / 2,
    F = D / 2
  const g = theme.garden,
    yard = group(parent, 0, -0.12, 0),
    { grass, stone, wood, bloom, hedge } = g
  const width = W + side * 2,
    depth = D + front + back,
    middle = (front - back) / 2
  // Mown stripes and worn patches keep the lawn from reading as felt.
  for (let i = 0; i < 40; i++) {
    const x = (noise(i) - 0.5) * (width - 2),
      z = middle + (noise(i + 40) - 0.5) * (depth - 1.4)
    const m = cylinder(
      yard,
      x,
      0.012,
      z,
      0.5 + noise(i + 9) * 0.6,
      0.012,
      grass[1 + (i % 2)],
      undefined,
      18,
    )
    m.scale.z = 0.55
    m.castShadow = false
  }
  const paving = (x, z, w, d, n, m) => {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const k = i * 7 + j * 3
        box(
          yard,
          x + (w / n) * (i + 0.5) - w / 2,
          0.03,
          z + (d / m) * (j + 0.5) - d / 2,
          w / n - 0.05,
          0.07,
          d / m - 0.05,
          stone[k % stone.length],
          0.015,
        )
      }
  }
  // An apron of stone all round the open sides of the house.
  paving(0, F + 0.5, W + 0.6, 0.95, Math.round(W / 1.15), 1)
  paving(R + 0.45, 0, 0.8, D, 1, Math.round(D / 1.1))

  const hedgeRow = (x0, z0, x1, z1, h = 0.55) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.62))
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        z = z0 + ((z1 - z0) * i) / n,
        k = 0.9 + noise(i + x0) * 0.25
      tuft(yard, x, h * 0.5, z, 0.44 * k, h * 0.72 * k, 0.42 * k, hedge[i % hedge.length], i)
    }
  }
  const flowers = (x, z, w, d, n) => {
    box(yard, x, 0.05, z, w + 0.2, 0.16, d + 0.2, g.edge, 0.04)
    box(yard, x, 0.11, z, w, 0.09, d, '#4a372a', 0.02)
    for (let i = 0; i < n; i++) {
      const px = x + (noise(i * 3 + x) - 0.5) * (w - 0.3),
        pz = z + (noise(i * 5 + z) - 0.5) * (d - 0.25),
        h = 0.24 + noise(i + 2) * 0.26
      tuft(yard, px, h * 0.55, pz, 0.2, h * 0.6, 0.2, hedge[i % hedge.length], i)
      for (let j = 0; j < 3; j++)
        ball(
          yard,
          px + Math.sin(j * 2.1 + i) * 0.13,
          h + 0.06 + noise(j + i) * 0.1,
          pz + Math.cos(j * 2.1 + i) * 0.13,
          0.065,
          0.055,
          0.065,
          bloom[(i + j) % bloom.length],
        )
    }
  }
  const boulder = (x, z, k) => {
    const m = tuft(yard, x, 0.12 * k, z, 0.5 * k, 0.32 * k, 0.42 * k, stone[0], x + z)
    m.rotation.z = 0.2
  }
  const reeds = (x, z, k = 1) => {
    for (let i = 0; i < 13; i++) {
      const t = i * 2.4,
        r = 0.06 + (i % 4) * 0.05,
        out = 0.22 + noise(i + x) * 0.3
      rod(
        yard,
        [x + Math.sin(t) * r, 0, z + Math.cos(t) * r],
        [x + Math.sin(t) * out * k, (0.7 + noise(i) * 0.45) * k, z + Math.cos(t) * out * k],
        0.018,
        g.reed[i % g.reed.length],
      )
    }
  }
  const lights = lit(theme.evening ? '#ffd890' : '#fff0cf')
  const bollard = (x, z) => {
    cylinder(yard, x, 0.28, z, 0.055, 0.56, theme.steel)
    cylinder(yard, x, 0.59, z, 0.07, 0.1, lights)
    cylinder(yard, x, 0.66, z, 0.1, 0.035, theme.steel)
    pool(x, 0.02, z, 1.5, 1)
  }
  const chair = (x, z, yaw) => {
    const a = group(yard, x, 0.1, z)
    a.rotation.y = yaw
    box(a, 0, 0.4, 0, 0.56, 0.07, 0.54, wood[0], 0.02)
    const b = box(a, 0, 0.74, -0.27, 0.56, 0.5, 0.06, wood[0], 0.02)
    b.rotation.x = -0.16
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(a, i * 0.23, 0.2, j * 0.21, 0.05, 0.4, 0.05, theme.steel, 0)
  }
  const cafe = (x, z) => {
    shadow(yard, x, 0.14, z, 2.8, 2.6, 0.42)
    cylinder(yard, x, 0.84, z, 0.62, 0.06, theme.counter, 0.62, 28)
    cylinder(yard, x, 0.48, z, 0.05, 0.7, theme.steel)
    cylinder(yard, x, 0.14, z, 0.3, 0.05, theme.steel, 0.32, 20)
    cylinder(yard, x + 0.18, 0.93, z, 0.07, 0.12, '#f4ede1')
    cylinder(yard, x - 0.2, 0.93, z + 0.12, 0.07, 0.12, theme.accent)
    chair(x - 1.05, z + 0.1, Math.PI / 2 - 0.2)
    chair(x + 1.05, z - 0.05, -Math.PI / 2 + 0.25)
    chair(x + 0.1, z + 1, Math.PI + 0.1)
  }
  const deck = (x, z, w, d) => {
    shadow(yard, x, 0.02, z, w * 1.12, d * 1.25, 0.45)
    const n = Math.round(d / 0.24)
    for (let i = 0; i < n; i++)
      box(
        yard,
        x,
        0.09,
        z - d / 2 + (d / n) * (i + 0.5),
        w,
        0.1,
        d / n - 0.025,
        wood[i % wood.length],
        0.01,
      )
    box(yard, x, 0.03, z + d / 2, w, 0.12, 0.05, wood[1], 0)
  }
  const bench = (x, z, yaw = Math.PI) => {
    const a = group(yard, x, 0, z)
    a.rotation.y = yaw
    shadow(a, 0, 0.03, 0, 2.6, 1.2, 0.45)
    for (let i = 0; i < 3; i++) box(a, 0, 0.44, -0.18 + i * 0.18, 1.9, 0.06, 0.15, wood[0], 0.015)
    for (let i = 0; i < 2; i++) box(a, 0, 0.66 + i * 0.2, -0.33, 1.9, 0.14, 0.05, wood[0], 0.015)
    for (const d of [-0.75, 0.75]) box(a, d, 0.22, 0, 0.07, 0.44, 0.5, theme.steel, 0)
  }
  const steppingStones = (points) => {
    for (const [i, [x, z]] of points.entries()) {
      const m = cylinder(
        yard,
        x,
        0.03,
        z,
        0.46 + noise(i) * 0.1,
        0.07,
        stone[i % stone.length],
        undefined,
        9,
      )
      m.scale.z = 0.72
      m.rotation.y = i
    }
  }
  const lantern = (x, z) => {
    cylinder(yard, x, 0.08, z, 0.17, 0.16, theme.steel, 0.21)
    cylinder(yard, x, 1.7, z, 0.045, 3.2, theme.steel, 0.06)
    cylinder(yard, x, 3.3, z, 0.1, 0.06, theme.steel, 0.05)
    cylinder(yard, x, 3.55, z, 0.17, 0.42, lights, 0.11, 6)
    cylinder(yard, x, 3.83, z, 0.03, 0.16, theme.steel, 0.24, 6)
    pool(x, 0.03, z, 2.5, 1.5)
  }
  let water
  const pond = (x, z, w, d) => {
    shadow(yard, x, 0.03, z, w * 1.2, d * 1.3, 0.35)
    for (const s of [-1, 1]) {
      box(yard, x, 0.07, z + s * (d / 2 + 0.14), w + 0.56, 0.18, 0.28, stone[1], 0.03)
      box(yard, x + s * (w / 2 + 0.14), 0.07, z, 0.28, 0.18, d + 0.56, stone[1], 0.03)
    }
    water = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshStandardMaterial({ map: ripples(g.water), roughness: 0.12, metalness: 0.05 }),
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(x, 0.1 - 0.12, z)
    water.receiveShadow = true
    water.material.emissive.set(g.water[0])
    water.material.emissiveIntensity = theme.dark ? 0.3 : 0.12
    water.userData.loose = true
    parent.add(water)
  }

  const tree = planted,
    L = -R - side,
    E = R + side,
    S = F + front,
    N = -F - back
  // Crowns behind the roof line give the house something to nestle into.
  const behind = narrow ? [-4.6, 0.6, 5.2] : [-0.93, -0.6, -0.3, 0.27, 0.62, 0.94].map((k) => k * R)
  for (const [i, x] of behind.entries())
    tree(yard, x, N + 0.5, 1.02 + noise(i + 3) * 0.24, g, i + 1, g.lift + noise(i) * 0.9)
  if (narrow) {
    hedgeRow(L + 0.75, -F + 2, L + 0.75, F - 1, 0.7)
    cafe(R - 3.2, F + 1.9)
    steppingStones([
      [-1.6, F + 1.5],
      [-2.2, F + 2.3],
    ])
    flowers(-R + 2.6, S - 0.85, 3.4, 0.7, 13)
    bollard(-0.2, F + 1.6)
    bollard(-R + 0.4, F + 1.5)
    tree(yard, L + 1, S - 1.4, 0.62, g, 8)
  } else {
    tree(yard, E - 1.4, -F + 2.4, 1.12, g, 9)
    tree(yard, E - 1.5, F - 4.2, 0.86, g, 12)
    tree(yard, L + 1.35, F + 1.5, 0.92, g, 14)
    tree(yard, L + 1.2, -F + 3, 1.05, g, 5)
    hedgeRow(L + 0.8, -F + 6, L + 0.8, F - 1.2, 0.62)
    hedgeRow(E - 0.75, -F + 5.4, E - 0.75, F - 6.6, 0.62)
    deck(-R + 6, F + 2.55, 8, 2.7)
    cafe(-R + 4.4, F + 2.35)
    bench(-R + 8.3, F + 2.1, 0)
    flowers(-R + 12.6, S - 0.95, 3.4, 0.85, 17)
    steppingStones([
      [1.6, F + 1.5],
      [1.95, F + 2.35],
      [1.55, F + 3.15],
    ])
    if (g.pond) {
      pond(R - 7.2, F + 2.45, 8.6, 2)
      reeds(R - 12.1, F + 2.2)
      reeds(R - 2.2, F + 3.2, 1.1)
    } else {
      flowers(R - 8, F + 2.3, 5.4, 1, 25)
      bench(R - 3, F + 2.2, 0)
      reeds(R - 11.6, F + 2.6, 1.1)
      reeds(R - 0.9, F + 2.8, 1.15)
    }
    boulder(R - 0.4, F + 3.1, 1)
    boulder(R + 0.5, F + 2.7, 0.62)
    boulder(-R + 0.4, F + 3.3, 0.8)
    hedgeRow(R - 5.4, S - 0.72, R + 1, S - 0.72, 0.5)
    hedgeRow(-R + 1, S - 0.62, -R + 9.6, S - 0.62, 0.42)
    for (const x of [-R + 1.4, -R + 10.8, 3.2, R - 1.4]) bollard(x, F + 1.35)
    if (g.lanterns)
      for (const [x, z] of [
        [-R + 10.6, F + 2.9],
        [R - 4.6, F + 2.3],
        [E - 1.7, F - 1.4],
        [L + 1.9, F - 3.2],
      ])
        lantern(x, z)
  }
  if (g.snow) {
    // Drifts against anything that stops the wind.
    const drifts = narrow ? 8 : 20
    for (let i = 0; i < drifts; i++) {
      const x = -R + (i / drifts) * W + noise(i) * 1.2,
        m = tuft(
          yard,
          x,
          0.02,
          S - 0.25 - noise(i + 6) * 0.5,
          0.5 + noise(i + 2) * 0.5,
          0.17,
          0.3,
          g.snow,
          i,
        )
      m.castShadow = false
    }
  }
  // Festoon lights along the front of the terrace.
  if (g.festoon && !narrow) {
    const posts = [-R + 1.7, -R + 6, -R + 10.3]
    for (const x of posts) cylinder(yard, x, 1.15, F + 3.75, 0.04, 2.3, theme.steel)
    for (let k = 0; k < 2; k++)
      for (let i = 0; i <= 10; i++) {
        const v = i / 10,
          x = posts[k] + (posts[k + 1] - posts[k]) * v,
          y = 2.28 - Math.sin(Math.PI * v) * 0.42
        ball(yard, x, y, F + 3.75, 0.065, 0.08, 0.065, lights)
        if (i < 10) {
          const n = (i + 1) / 10
          rod(
            yard,
            [x, y + 0.07, F + 3.75],
            [posts[k] + (posts[k + 1] - posts[k]) * n, 2.35 - Math.sin(Math.PI * n) * 0.42, F + 3.75],
            0.01,
            theme.steel,
          )
        }
      }
    pool(-R + 6, 0.16, F + 2.5, 3.2, 0.8)
  }
  // Up-lights on the trees by the house.
  if (theme.evening) for (const x of behind) floodlight(x, N + 0.9)
  return {
    tick(t) {
      if (water) water.material.map.offset.set(Math.sin(t * 0.13) * 0.06, t * 0.012)
    },
    dispose() {
      water?.material.map.dispose()
      water?.material.dispose()
    },
  }
}

function ripples([deep, light]) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = deep
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = light
  g.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const x = noise(i) * 256,
      y = noise(i + 60) * 256,
      r = 10 + noise(i + 7) * 20
    g.globalAlpha = 0.14 + noise(i + 3) * 0.3
    g.lineWidth = 1 + noise(i + 5) * 2.4
    for (const ox of [-256, 0, 256])
      for (const oy of [-256, 0, 256]) {
        g.beginPath()
        g.ellipse(x + ox, y + oy, r, r * 0.5, noise(i) * 3, 0.4, 4.4)
        g.stroke()
      }
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(3, 1)
  return t
}
