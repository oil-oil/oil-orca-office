// Holiday decorations. Everything solid is baked together, and every small bulb
// in the scene lives in one instanced mesh with one layer of glow.
import * as T from '../assets/vendor/three.mjs'
import { group, mesh, box, ball, cylinder, rod, ring, metal, lit } from './geometry.mjs'
import { floorY, RISE, ALCOVE, RUN, DESK } from './plan.mjs'

const noise = (n) => {
  const s = Math.sin(n * 91.3 + 2.1) * 43758.5
  return s - Math.floor(s)
}
const palettes = {
  christmas: ['#ffd27a', '#ffd27a', '#ff5b45', '#ffd27a', '#59d38c', '#6fb4ff'],
  cny: ['#ffc95e', '#ff7a4a'],
  halloween: ['#ff8a2b', '#a868ff', '#ff8a2b'],
  newyear: ['#ffe2a0', '#fff4d6'],
}
const greens = ['#2c5a40', '#366b4b', '#245037', '#417a56']
const serif = '"Songti SC", "STSong", "Noto Serif CJK SC", serif'

export function festive(still, world, plan, theme, { pool, lightPool, sign, shadow }) {
  const { festival } = theme
  if (!festival) return { spots: [], lamps: [], tick() {}, dispose() {} }
  const { width: W, depth: D, edge, narrow, stairs, table } = plan,
    { x: tx, z: tz } = plan.festive,
    R = W / 2,
    F = D / 2,
    back = -F,
    bar = edge - ALCOVE,
    S = F + plan.plot.front,
    kx = plan.kitchen.x,
    kz = plan.kitchen.z,
    door = plan.door.x
  const solid = group(still),
    bulbs = [],
    lamps = [],
    tint = palettes[festival]
  /** A small bulb. `out` is the side it sits on, so it hides when seen from behind. */
  const twinkle = (x, y, z, size = 0.05, color = tint[bulbs.length % tint.length], out = [0, 0, 0]) =>
    bulbs.push({ x, y, z, size, color, out })
  // Printed things share one picture, packed in rows.
  const paper = document.createElement('canvas')
  paper.width = paper.height = 1024
  let print,
    [px, py, row] = [2, 2, 0]
  const plaque = (w, h, paint, x, y, z, turn = 0) => {
    print ??= new T.MeshBasicMaterial({
      map: Object.assign(new T.CanvasTexture(paper), { colorSpace: T.SRGBColorSpace, anisotropy: 8 }),
      alphaTest: 0.5,
      toneMapped: false,
      color: theme.phase === 'night' ? '#d8d0c8' : '#f4f0ec',
    })
    const k = Math.min(150, 1000 / Math.max(w, h)),
      [cw, ch] = [Math.round(w * k), Math.round(h * k)]
    if (px + cw > 1022) [px, py, row] = [2, py + row + 4, 0]
    const g = paper.getContext('2d')
    g.save()
    g.translate(px, py)
    paint(g, cw, ch)
    g.restore()
    const plane = new T.PlaneGeometry(w, h),
      uv = plane.attributes.uv
    for (let i = 0; i < 4; i++)
      uv.setXY(i, (px + uv.getX(i) * cw) / 1024, 1 - (py + (1 - uv.getY(i)) * ch) / 1024)
    px += cw + 4
    row = Math.max(row, ch)
    const p = mesh(solid, plane, print, x, y, z)
    p.castShadow = p.receiveShadow = false
    p.rotation.y = turn
    return p
  }
  const leaf = new T.IcosahedronGeometry(1, 0)
  const sprig = (p, x, y, z, k, i, snow = 0) => {
    const m = mesh(p, leaf, i % 9 < snow ? '#f1f5f8' : greens[i % 4], x, y, z)
    m.scale.set(k, k * 0.8, k)
    m.rotation.set(i, i * 2.3, i * 0.7)
    return m
  }
  /** A curve sagging between two points, visited `n` times. */
  const swag = ([x0, y0, z0], [x1, y1, z1], sag, n, visit) => {
    for (let i = 0; i <= n; i++) {
      const k = i / n
      visit(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(Math.PI * k) * sag, z0 + (z1 - z0) * k, i)
    }
  }
  const run = (a, b, step, visit) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step))
    const at = (k) => a.map((v, i) => v + (b[i] - v) * k)
    for (let i = 0; i < n; i++) visit(at(i / n), at((i + 1) / n), i)
  }
  // The rails upstairs, the stair handrails and the eaves carry most lines.
  const top = RISE + floorY + 0.98
  const rails = [
    [
      [-R + 0.35, top, edge - 0.02],
      [stairs.x - 1.25, top, edge - 0.02],
    ],
    [
      [stairs.x + 1.25, top, edge - 0.02],
      [R - 0.1, top, edge - 0.02],
    ],
  ]
  const handrails = [-1, 1].map((d) => [
    [stairs.x + d * 1.13, 1.2, stairs.foot],
    [stairs.x + d * 1.13, RISE + 1.12, edge],
  ])
  const eaves = [
    [
      [-R + 0.3, RISE + 3.86, back + 0.36],
      [R - 0.1, RISE + 3.86, back + 0.36],
    ],
  ]
  const lights = (lines, step, sag, per, size) => {
    for (const [a, b] of lines)
      run(a, b, step, (p, q) => {
        swag(p, q, sag, per, (x, y, z, i) => i < per && twinkle(x, y, z, size))
        swag(p, q, sag, per, (x, y, z, i) => {
          if (i === per) return
          const k = (i + 1) / per
          rod(
            solid,
            [x, y + 0.03, z],
            [
              p[0] + (q[0] - p[0]) * k,
              p[1] + (q[1] - p[1]) * k - Math.sin(Math.PI * k) * sag + 0.03,
              p[2] + (q[2] - p[2]) * k,
            ],
            0.008,
            '#24282a',
          )
        })
      })
  }
  const terrace = narrow
    ? [
        [-R + 1, 0.75, S - 0.9],
        [R - 1, 0.75, S - 0.9],
      ]
    : [
        [-R + 1, 0.62, S - 0.62],
        [-R + 9.6, 0.62, S - 0.62],
      ]

  const bow = (x, y, z, k = 1, color = '#c22f2b') => {
    const a = group(solid, x, y, z)
    a.scale.setScalar(k)
    for (const d of [-1, 1]) {
      const wing = ball(a, d * 0.13, 0.02, 0.02, 0.13, 0.085, 0.045, color)
      wing.rotation.z = d * 0.35
      const tail = box(a, d * 0.07, -0.17, 0.01, 0.075, 0.27, 0.025, color, 0)
      tail.rotation.z = d * 0.26
    }
    ball(a, 0, 0, 0.05, 0.055, 0.055, 0.045, color)
  }
  const wreath = (x, y, z, r) => {
    for (let i = 0; i < 26; i++) {
      const a = (i * Math.PI * 2) / 26
      sprig(solid, x + Math.cos(a) * r, y + Math.sin(a) * r, z + (i % 2) * 0.05, r * 0.3, i, 1)
      if (i % 4 === 0)
        ball(
          solid,
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          z + 0.13,
          0.05,
          0.05,
          0.05,
          metal('#c9302c'),
        )
      if (i % 4 === 2) twinkle(x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.15, 0.04)
    }
    bow(x, y - r, z + 0.16, r * 2.1)
  }
  const gift = (x, z, w, h, paper, ribbon, turn, y = floorY) => {
    const a = group(solid, x, y, z)
    a.rotation.y = turn
    box(a, 0, h / 2, 0, w, h, w * 0.9, paper, 0.015)
    box(a, 0, h / 2, 0, w * 0.16, h + 0.012, w * 0.9 + 0.012, ribbon, 0)
    box(a, 0, h / 2, 0, w + 0.012, h + 0.012, w * 0.15, ribbon, 0)
    for (const d of [-1, 1])
      ball(a, d * 0.07, h + 0.045, 0, 0.085, 0.045, 0.05, ribbon).rotation.z = d * 0.4
  }
  const star = (x, y, z, r, material) => {
    const s = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        q = i % 2 ? r * 0.44 : r
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q)
    }
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.09,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    })
    mesh(solid, g, material, x, y, z - 0.045)
  }

  const show = {
    christmas() {
      // The tree: tiers of needles, a spiral of lights, baubles and a star.
      const tall = 3.5,
        wide = narrow ? 1 : 1.12
      cylinder(solid, tx, floorY + 0.16, tz, 0.3, 0.32, '#7a4a2d', 0.24, 18)
      cylinder(solid, tx, floorY + 0.5, tz, 0.09, 0.5, '#5a3b28')
      cylinder(solid, tx, floorY + 0.015, tz, 1.05, 0.03, '#b8322d', 1.05, 36)
      cylinder(solid, tx, floorY + 0.02, tz, 1.1, 0.02, '#f4ead8', 1.1, 36)
      const radius = (k) => wide * (1 - k) ** 0.86
      let n = 0
      // Whorls of drooping boughs, darker inside and fresher at the tips.
      const up = new T.Vector3(0, 1, 0),
        way = new T.Vector3()
      const bough = (a, y, from, long, thick, color) => {
        way.set(Math.cos(a), -0.5 + noise(n) * 0.16, Math.sin(a)).normalize()
        const mid = from + long / 2
        const m = cylinder(
          solid,
          tx + way.x * mid,
          y + way.y * mid,
          tz + way.z * mid,
          0,
          long,
          color,
          thick,
          5,
        )
        m.quaternion.setFromUnitVectors(up, way)
        n++
      }
      const tiers = 17
      for (let tier = 0; tier < tiers; tier++) {
        const k = tier / tiers,
          r = radius(k),
          y = floorY + 0.72 + k * (tall - 0.7)
        cylinder(solid, tx, y - 0.02, tz, r * 0.34, 0.34, '#1b3d2a', r * 0.7, 14)
        const count = Math.max(6, Math.round(r * 24))
        for (let i = 0; i < count; i++) {
          const a = ((i + (tier % 2) / 2) / count) * Math.PI * 2 + noise(n) * 0.12
          bough(a, y, r * 0.3, r * (0.74 + noise(n + 9) * 0.14) + 0.08, 0.105, greens[(i + tier) % 4])
          if (i % 2) bough(a + 0.09, y + 0.05, r * 0.62, r * 0.3 + 0.12, 0.062, '#5b8f63')
        }
      }
      cylinder(solid, tx, floorY + tall - 0.08, tz, 0.012, 0.42, greens[1], 0.1, 7)
      // One strand winding up the tree, tucked just inside the needle tips.
      for (let i = 0; i < 110; i++) {
        const k = (i / 112) ** 1.12,
          a = i * 0.44,
          r = radius(k) * 0.93 + 0.04
        twinkle(
          tx + Math.cos(a) * r,
          floorY + 0.6 + k * (tall - 0.58),
          tz + Math.sin(a) * r,
          0.03 + noise(i) * 0.009,
          i % 9 === 4 ? '#ff6a4d' : i % 9 === 7 ? '#8fd0a0' : '#ffc673',
          [Math.cos(a), 0.25, Math.sin(a)],
        )
      }
      // Light from inside the branches, and a softer one from the star.
      for (let i = 0; i < 5; i++)
        lamps.push({
          x: tx,
          y: floorY + 0.9 + i * 0.55,
          z: tz + 0.75 - i * 0.12,
          reach: 2,
          power: 1.3,
          color: '#ffb35c',
        })
      lamps.push({
        x: tx,
        y: floorY + tall + 0.2,
        z: tz + 0.35,
        reach: 0.95,
        power: 0.9,
        color: '#ffd08a',
      })
      const glassy = ['#c9302c', '#d9a441', '#2f6fb0', '#e8e2d6', '#b8453a']
      for (let i = 0; i < 46; i++) {
        const k = 0.03 + (i / 46) * 0.86,
          a = i * 2.4,
          r = radius(k) * 0.88 + 0.03,
          s = 0.085 - k * 0.028
        ball(
          solid,
          tx + Math.cos(a) * r,
          floorY + 0.55 + k * (tall - 0.6),
          tz + Math.sin(a) * r,
          s,
          s,
          s,
          metal(glassy[i % 5]),
        )
      }
      star(tx, floorY + tall + 0.24, tz, 0.25, metal('#e9b24c'))
      for (const [i, [dx, dz, w, h, paper, ribbon]] of [
        [-0.95, 0.62, 0.42, 0.34, '#b8322d', '#f2d38a'],
        [-0.42, 1, 0.34, 0.24, '#2f6b4f', '#f4ead8'],
        [0.12, 1.08, 0.46, 0.36, '#efe3cd', '#b8322d'],
        [0.68, 0.86, 0.36, 0.28, '#31568a', '#f2d38a'],
        [1.02, 0.42, 0.3, 0.42, '#d9a441', '#8b2b27'],
        [0.12, 1.06, 0.26, 0.2, '#2f6b4f', '#f2d38a'],
      ].entries())
        gift(tx + dx, tz + dz, w, h, paper, ribbon, i * 0.7, floorY + (i === 5 ? 0.36 : 0))
      shadow(solid, tx, floorY + 0.012, tz + 0.1, 3.4, 3, 0.55)
      lightPool(tx, floorY + 0.045, tz + 0.15, 2.8, 1.5)

      // Garlands with bows along the gallery, the stairs, the bar and the door.
      let g = 0
      const garland = (a, b, step, sag, k = 0.13) =>
        run(a, b, step, (p, q, i) => {
          const n = Math.round(step / 0.125)
          swag(p, q, sag, n, (x, y, z) =>
            sprig(
              solid,
              x,
              y + (noise(g) - 0.5) * 0.05,
              z + 0.02,
              k * (0.85 + noise(g + 3) * 0.4),
              g++,
              1,
            ),
          )
          swag(p, q, sag, 5, (x, y, z, j) => j && twinkle(x, y - 0.03, z + 0.14, 0.045))
          if (i || step < 2) bow(p[0], p[1] + 0.02, p[2] + 0.12, 0.95)
        })
      for (const [a, b] of rails) garland(a, b, 2.1, 0.3)
      for (const [a, b] of handrails) garland(a, b, 1.7, 0.1, 0.1)
      garland(
        [kx - 2.28, floorY + 1.08, kz + 0.55],
        [kx + 2.28, floorY + 1.08, kz + 0.55],
        1.52,
        0.2,
        0.1,
      )
      for (const [i, c] of ['#b8322d', '#2f6b4f', '#b8322d', '#efe3cd'].entries()) {
        const a = group(solid, kx - 1.75 + i * 1.17, floorY + 0.62, kz + 0.53)
        a.rotation.z = (i % 2 ? 1 : -1) * 0.05
        box(a, 0, 0, 0, 0.17, 0.36, 0.09, c, 0.03)
        box(a, 0.08, -0.17, 0, 0.3, 0.15, 0.09, c, 0.05)
        box(a, 0, 0.2, 0, 0.22, 0.1, 0.12, '#f7f2ea', 0.03)
      }
      wreath(door, floorY + 2.05, bar + 0.32, 0.36)
      for (const d of [-1, 1])
        garland(
          [door + d * 1.02, floorY + 0.1, bar + 0.24],
          [door + d * 1.02, floorY + 3.05, bar + 0.24],
          2.95,
          0,
          0.11,
        )
      garland(
        [door - 1.02, floorY + 3.08, bar + 0.24],
        [door + 1.02, floorY + 3.08, bar + 0.24],
        2.04,
        -0.12,
        0.13,
      )
      const sideways = sign.gap / 2 + 0.4
      for (const d of [-1, 1]) wreath(sign.x + d * sideways, RISE + 2.75, back + 0.42, 0.42)
      lights(eaves, 1.55, 0.22, 7, 0.05)

      // Outdoors: lights in the hedges and a pair of small lit firs.
      swag(terrace[0], terrace[1], 0, 44, (x, y, z, i) =>
        twinkle(x, y + (noise(i) - 0.6) * 0.3, z + 0.36 + noise(i + 5) * 0.1, 0.045),
      )
      for (const [i, [x, z, k]] of (narrow
        ? [[-R + 0.9, F + 1.3, 0.8]]
        : [
            [-R + 1.1, F + 2.6, 1],
            [-1.4, F + 2.5, 1.05],
            [R - 0.2, F + 1.5, 0.9],
          ]
      ).entries()) {
        cylinder(solid, x, 0.14, z, 0.2, 0.36, '#7a4a2d', 0.16)
        for (let j = 0; j < 5; j++) {
          cylinder(
            solid,
            x,
            0.52 + j * 0.3 * k,
            z,
            0.05,
            0.52 * k,
            greens[(i + j) % 4],
            (0.62 - j * 0.11) * k,
            14,
          )
          cylinder(
            solid,
            x,
            0.66 + j * 0.3 * k,
            z,
            0.03,
            0.26 * k,
            '#eff4f8',
            (0.33 - j * 0.055) * k,
            14,
          )
        }
        for (let j = 0; j < 26; j++) {
          const v = j / 26,
            q = (0.63 - v * 0.55) * k,
            t = j * 1.1
          twinkle(x + Math.cos(t) * q, 0.42 + v * 1.55 * k, z + Math.sin(t) * q, 0.032, undefined, [
            Math.cos(t),
            0.2,
            Math.sin(t),
          ])
        }
        pool(x, 0.03, z, 1.4, 0.55)
      }
      return [tx, floorY + 1.9, tz]
    },

    cny() {
      const gold = metal('#e0ab4a'),
        glow = lit(theme.evening ? '#e8281a' : '#cf2418')
      const lantern = (x, y, z, k = 1, cord = 0.3) => {
        rod(solid, [x, y + 0.34 * k, z], [x, y + 0.34 * k + cord, z], 0.012, '#5b2620')
        ball(solid, x, y, z, 0.34 * k, 0.29 * k, 0.34 * k, glow)
        for (let i = 0; i < 8; i++) {
          const rib = ring(solid, x, y, z, 0.3 * k, 0.009, gold)
          rib.scale.set(1.16, 1, 1)
          rib.rotation.y = (i * Math.PI) / 8
        }
        for (const d of [-1, 1])
          cylinder(solid, x, y + d * 0.29 * k, z, 0.15 * k, 0.07 * k, gold, 0.15 * k, 16)
        for (let i = 0; i < 5; i++)
          rod(
            solid,
            [x, y - 0.31 * k, z],
            [x + Math.cos(i * 1.3) * 0.05, y - 0.68 * k, z + Math.sin(i * 1.3) * 0.05],
            0.014,
            '#e8b84f',
          )
      }
      // A row under the gallery, sizes alternating.
      const count = Math.floor(W / 2.5)
      for (let i = 0; i < count; i++) {
        const x = -R + (W / count) * (i + 0.5)
        if (Math.abs(x - stairs.x) < 2.7) continue
        lantern(x, RISE - 1.02 - (i % 2) * 0.12, edge + 0.22, i % 2 ? 0.82 : 1, 0.4)
        pool(x, floorY + 0.03, edge + 0.6, 1.5, 0.8)
      }
      lights(rails, 1.8, 0.24, 7, 0.045)
      lights(eaves, 1.55, 0.22, 7, 0.05)

      const paper = (g, w, h) => {
        g.fillStyle = '#bf2a22'
        g.fillRect(0, 0, w, h)
        g.strokeStyle = '#e8b84f'
        g.lineWidth = 5
        g.strokeRect(8, 8, w - 16, h - 16)
        g.fillStyle = '#f6cf72'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
      }
      const couplet = (words, w, h, x, y, z) =>
        plaque(
          w,
          h,
          (g, pw, ph) => {
            paper(g, pw, ph)
            const step = (ph - 34) / words.length
            g.font = '900 ' + Math.min(pw * 0.7, step * 0.92) + 'px ' + serif
            ;[...words].forEach((c, i) => g.fillText(c, pw / 2, 17 + step * (i + 0.52)))
          },
          x,
          y,
          z,
        )
      const banner = (words, w, h, x, y, z) =>
        plaque(
          w,
          h,
          (g, pw, ph) => {
            paper(g, pw, ph)
            g.font = '900 ' + ph * 0.62 + 'px ' + serif
            ;[...words].forEach((c, i) => g.fillText(c, (pw * (i + 0.5)) / words.length, ph * 0.54))
          },
          x,
          y,
          z,
        )
      const fu = (x, y, z, w) =>
        plaque(
          w,
          w,
          (g, s) => {
            g.translate(s / 2, s / 2)
            g.rotate(Math.PI / 4)
            const q = s * 0.68
            g.fillStyle = '#c22b22'
            g.fillRect(-q / 2, -q / 2, q, q)
            g.strokeStyle = '#eebf59'
            g.lineWidth = s * 0.022
            g.strokeRect(-q / 2 + s * 0.035, -q / 2 + s * 0.035, q - s * 0.07, q - s * 0.07)
            g.rotate(-Math.PI / 4)
            g.fillStyle = '#f8d27a'
            g.textAlign = 'center'
            g.textBaseline = 'middle'
            g.font = '900 ' + s * 0.5 + 'px ' + serif
            g.fillText('福', 0, s * 0.03)
          },
          x,
          y,
          z,
        )
      // Couplets on the stair posts, where they read from across the room.
      couplet('需求有序福满门', 0.56, 3.05, stairs.x - 1.98, floorY + 1.95, edge + 0.05)
      couplet('代码无虫春常在', 0.56, 3.05, stairs.x + 1.98, floorY + 1.95, edge + 0.05)
      couplet('年年有余', 0.4, 2.1, door - 1.18, floorY + 1.6, bar + 0.18)
      couplet('岁岁平安', 0.4, 2.1, door + 1.18, floorY + 1.6, bar + 0.18)
      banner('恭喜发财', 1.9, 0.44, door, floorY + 3.2, bar + 0.2)
      fu(door, floorY + 1.75, bar + 0.3, 0.85)
      const sideways = sign.gap / 2 + 0.55
      for (const d of [-1, 1]) fu(sign.x + d * sideways, RISE + 2.7, back + 0.42, 1.25)

      // Kumquats in glazed pots.
      const kumquat = (x, y, z, k) => {
        const a = group(solid, x, y, z)
        a.scale.setScalar(k)
        shadow(a, 0, 0.012, 0, 1.9, 1.7, 0.55)
        cylinder(a, 0, 0.26, 0, 0.42, 0.52, '#b3261e', 0.3, 24)
        cylinder(a, 0, 0.52, 0, 0.45, 0.07, gold, 0.45, 24)
        cylinder(a, 0, 0.75, 0, 0.05, 0.5, '#6a4a30')
        for (let i = 0; i < 90; i++) {
          const v = i / 90,
            t = i * 2.4,
            r = 0.68 * Math.sin(Math.PI * (0.16 + v * 0.8)) * (0.9 + noise(i) * 0.15)
          const m = mesh(
            a,
            leaf,
            ['#2f6b38', '#3f7f43', '#28592f'][i % 3],
            Math.cos(t) * r,
            0.85 + v * 1.3,
            Math.sin(t) * r,
          )
          m.scale.set(0.15, 0.1, 0.15)
          m.rotation.set(i, i * 1.7, 0)
          if (i % 2)
            ball(
              a,
              Math.cos(t) * (r + 0.1),
              0.82 + v * 1.28,
              Math.sin(t) * (r + 0.1),
              0.075,
              0.075,
              0.075,
              '#f29a2e',
            )
        }
        for (const d of [-0.2, 0.2]) box(a, d, 0.3, 0.42, 0.13, 0.22, 0.02, '#d8362a', 0)
      }
      kumquat(tx, floorY, tz, 1.25)
      kumquat(kx + 2.75, floorY, edge - 0.55, 0.85)
      kumquat(-R + 1, RISE + floorY, edge - 2.1, 0.7)
      pool(tx, floorY + 0.03, tz, 2, 1)
      // Lanterns on the garden wall.
      const outside = narrow ? [-R + 1, R - 1.4] : [-R - 0.4, -R + 5.4, -0.6, 4, R - 4, R + 1]
      for (const x of outside) {
        rod(solid, [x, 0, S - 0.35], [x, 1.75, S - 0.35], 0.035, '#5b2620')
        rod(solid, [x, 1.72, S - 0.35], [x + 0.42, 1.72, S - 0.35], 0.025, '#5b2620')
        lantern(x + 0.4, 1.2, S - 0.35, 0.75, 0.24)
        pool(x + 0.3, 0.03, S - 0.35, 1.5, 1.5)
      }
      return [stairs.x + 3.4, RISE - 1, edge + 0.25]
    },

    halloween() {
      const flame = lit('#ffb02e'),
        dark = '#241a2e'
      const pumpkin = (x, y, z, r, turn = 0, i = 0) => {
        const a = group(solid, x, y, z)
        a.rotation.y = turn
        const skin = ['#d9691f', '#e27a26', '#c95c1a'][i % 3]
        for (let j = 0; j < 8; j++) {
          const t = (j * Math.PI) / 4
          const lobe = ball(
            a,
            Math.sin(t) * r * 0.45,
            r * 0.72,
            Math.cos(t) * r * 0.45,
            r * 0.42,
            r * 0.72,
            r * 0.6,
            skin,
          )
          lobe.rotation.y = t
        }
        rod(a, [0, r * 1.35, 0], [r * 0.12, r * 1.72, 0], r * 0.1, '#56713a')
        const cut = (points) => {
          const s = new T.Shape()
          points.forEach(([px, py], k) => s[k ? 'lineTo' : 'moveTo'](px * r, py * r))
          const g = new T.ExtrudeGeometry(s, { depth: r * 0.06, bevelEnabled: false })
          mesh(a, g, flame, 0, 0, r * 1.0)
        }
        for (const d of [-1, 1])
          cut([
            [d * 0.18, 0.85],
            [d * 0.46, 0.85],
            [d * 0.34, 1.12],
          ])
        cut([
          [-0.07, 0.68],
          [0.07, 0.68],
          [0, 0.8],
        ])
        cut([
          [-0.5, 0.58],
          [-0.3, 0.5],
          [-0.2, 0.58],
          [-0.08, 0.48],
          [0.08, 0.48],
          [0.2, 0.58],
          [0.3, 0.5],
          [0.5, 0.58],
          [0.32, 0.3],
          [0, 0.23],
          [-0.32, 0.3],
        ])
        shadow(a, 0, 0.012, 0, r * 3.4, r * 3, 0.5)
        pool(x, y + 0.02, z + r * 0.8, r * 3, 1.5)
      }
      pumpkin(tx, floorY, tz, 0.62, 0.05)
      pumpkin(tx - 0.95, floorY, tz + 0.35, 0.4, -0.25, 1)
      pumpkin(tx + 0.85, floorY, tz + 0.45, 0.33, 0.3, 2)
      pumpkin(kx + 1.35, floorY + 1.16, kz + 0.1, 0.2, 0.1, 1)
      pumpkin(kx - 1.8, floorY + 1.16, kz + 0.1, 0.24, -0.1)
      pumpkin(door - 1.35, floorY, bar + 0.75, 0.36, 0.1, 2)
      for (const [i, d] of [-1, 1].entries())
        pumpkin(stairs.x + d * 1.55, floorY, stairs.foot + 0.1, 0.36, d * -0.1, i)
      for (let i = 1; i < 6; i++)
        pumpkin(
          stairs.x + (i % 2 ? 0.98 : -0.98),
          floorY + 0.02 + ((i * 2 + 0.5) * RISE) / 13,
          stairs.foot - ((i * 2 + 0.5) * RUN) / 13,
          0.15,
          0,
          i,
        )
      for (const [i, x] of (narrow
        ? [-R + 1.2, R - 1.2]
        : [-R - 0.6, -R + 4.6, -0.4, 3.9, R - 3.4, R + 1.4]
      ).entries())
        pumpkin(x, 0, S - 0.75, 0.32 + (i % 2) * 0.1, 0.05, i)
      lights(rails, 1.8, 0.26, 7, 0.055)
      lights(eaves, 1.55, 0.24, 7, 0.05)
      // Bats across the wall, and two ghosts who only came for the coffee.
      const bat = new T.Shape()
      bat.moveTo(0, 0.1)
      for (const [x, y] of [
        [0.07, 0.2],
        [0.1, 0.1],
        [0.3, 0.22],
        [0.62, 0.16],
        [0.5, 0.02],
        [0.38, 0.05],
        [0.26, -0.08],
        [0.14, -0.03],
        [0, -0.16],
        [-0.14, -0.03],
        [-0.26, -0.08],
        [-0.38, 0.05],
        [-0.5, 0.02],
        [-0.62, 0.16],
        [-0.3, 0.22],
        [-0.1, 0.1],
        [-0.07, 0.2],
      ])
        bat.lineTo(x, y)
      for (let i = 0; i < 10; i++) {
        const g = new T.ExtrudeGeometry(bat, { depth: 0.03, bevelEnabled: false })
        // Around the sign, never across it.
        const d = i % 2 ? 1 : -1,
          x = sign.x + d * (sign.gap / 2 + 0.25 + noise(i) * 0.75)
        const m = mesh(solid, g, dark, x, RISE + 1.7 + (i >> 1) * 0.42, back + 0.42)
        m.rotation.z = Math.sin(i * 2.7) * 0.3
        m.scale.setScalar(0.55 + noise(i) * 0.4)
      }
      for (const [x, y, z] of [
        [kx - 2.9, floorY + 2.35, edge - 0.3],
        [tx + 1.9, floorY + 2.7, edge + 0.2],
      ]) {
        rod(solid, [x, y + 0.4, z], [x, RISE - 0.1, z], 0.008, '#3a3340')
        ball(solid, x, y + 0.15, z, 0.27, 0.3, 0.25, '#f2eef6')
        cylinder(solid, x, y - 0.12, z, 0.25, 0.5, '#f2eef6', 0.33, 18)
        for (const d of [-1, 1]) ball(solid, x + d * 0.09, y + 0.17, z + 0.23, 0.035, 0.055, 0.02, dark)
        ball(solid, x, y + 0.04, z + 0.25, 0.03, 0.04, 0.02, dark)
      }
      return [tx, floorY + 0.7, tz]
    },

    newyear() {
      const foils = ['#dcae55', '#f0dcae', '#c9923c', '#f6efe2']
      const bunch = (x, y, z, n, k = 1) => {
        box(solid, x, y + 0.07, z, 0.22, 0.14, 0.22, metal('#b8862f'), 0.02)
        for (let i = 0; i < n; i++) {
          const a = i * 2.4,
            r = 0.2 + 0.13 * Math.sqrt(i),
            bx = x + Math.cos(a) * r * k,
            by = y + (1.75 + noise(i) * 0.6 + (i % 3) * 0.24) * k,
            bz = z + Math.sin(a) * r * k
          rod(solid, [x, y + 0.13, z], [bx, by - 0.26 * k, bz], 0.006, '#e8dcc4')
          ball(solid, bx, by, bz, 0.235 * k, 0.28 * k, 0.235 * k, metal(foils[i % 4]))
          cylinder(solid, bx, by - 0.28 * k, bz, 0.01, 0.05, metal(foils[i % 4]), 0.035)
        }
        shadow(solid, x, y + 0.012, z, 1.5, 1.3, 0.45)
      }
      bunch(tx, floorY, tz, 13, 1.15)
      bunch(kx + 2.75, floorY, edge - 0.5, 8)
      bunch(stairs.x - 1.9, RISE + floorY, edge - 0.7, 8, 0.85)
      bunch(R - 1, RISE + floorY, edge - 2.4, 8, 0.85)
      lights(rails, 1.5, 0.26, 8, 0.05)
      lights(eaves, 1.3, 0.26, 8, 0.05)
      lights(handrails, 1.3, 0.14, 6, 0.045)
      // Foil numbers hang where everyone can read them.
      plaque(
        3.3,
        1.05,
        (g, w, h) => {
          const a = g.createLinearGradient(0, h * 0.1, 0, h * 0.95)
          for (const [k, c] of [
            [0, '#fff3cf'],
            [0.35, '#e9bd62'],
            [0.55, '#b9842f'],
            [0.75, '#f0cd80'],
            [1, '#a8752a'],
          ])
            a.addColorStop(k, c)
          g.font = '900 ' + h * 0.92 + 'px "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.lineJoin = 'round'
          g.lineWidth = h * 0.09
          g.strokeStyle = '#8a5c1e'
          g.strokeText(theme.year, w / 2, h * 0.54)
          g.fillStyle = a
          g.fillText(theme.year, w / 2, h * 0.54)
        },
        narrow ? kx + 0.2 : (stairs.x + 1.5 + R) / 2,
        RISE - 1.02,
        edge + 0.3,
      )
      // Champagne and glasses for the long table.
      for (const d of [-0.5, 0.6]) {
        const z = table.z + d * 2
        cylinder(solid, table.x + 0.3, floorY + DESK + 0.15, z, 0.055, 0.3, '#2d4a34', 0.06)
        cylinder(solid, table.x + 0.3, floorY + DESK + 0.37, z, 0.024, 0.16, metal('#dcae55'), 0.03)
        for (let i = 0; i < 3; i++) {
          const x = table.x - 0.25 + i * 0.17
          cylinder(solid, x, floorY + DESK + 0.08, z + 0.1, 0.008, 0.14, '#dfe6e8')
          cylinder(solid, x, floorY + DESK + 0.21, z + 0.1, 0.035, 0.14, metal('#edc872'), 0.022, 10)
        }
      }
      return [tx, floorY + 1.8, tz]
    },
  }
  const spot = show[festival]()

  // ---- Bulbs: a bright core with a short glow around it, in a single draw.
  // The core covers what is behind it and the glow only adds a little warmth.
  const strandShape = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(2, 2)
  strandShape.setAttribute('position', quad.attributes.position)
  strandShape.setIndex(quad.index)
  const pack = (name, size, read) =>
    strandShape.setAttribute(
      name,
      new T.InstancedBufferAttribute(new Float32Array(bulbs.flatMap(read)), size),
    )
  const tone = new T.Color()
  pack('spot', 4, (b) => [b.x, b.y, b.z, b.size])
  pack('tone', 3, (b) => tone.set(b.color).toArray())
  pack('side', 4, (b, i) => [...b.out, noise(i) * 40])
  strandShape.instanceCount = bulbs.length
  const level = { night: 1, dusk: 0.75 }[theme.phase] ?? 0.4
  const shine = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: {
      time: { value: 0 },
      wild: { value: 0 },
      level: { value: level },
      least: { value: 0.02 },
    },
    vertexShader: `
      attribute vec4 spot; attribute vec3 tone; attribute vec4 side;
      uniform float time, wild, least;
      varying vec3 vTone; varying vec2 vAt; varying float vOn, vGlow;
      void main() {
        float size = max(spot.w, least);
        vec4 view = viewMatrix * vec4(spot.xyz, 1.0);
        float faces = dot(side.xyz, side.xyz) < 0.01 ? 1.0
          : smoothstep(-0.05, 0.45, (viewMatrix * vec4(side.xyz, 0.0)).z);
        float calm = 0.84 + 0.16 * sin(time * (0.9 + fract(side.w) * 0.8) + side.w);
        float chase = step(0.62, fract(time * 1.7 + side.w * 0.37)) * 1.1 + 0.25;
        vOn = mix(calm, chase, wild);
        vGlow = faces;
        vTone = tone;
        vAt = position.xy * 3.4;
        view.xy += vAt * size;
        // Sit just proud of whatever the bulb is clipped to.
        view.z += size * 1.6;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float level;
      varying vec3 vTone; varying vec2 vAt; varying float vOn, vGlow;
      void main() {
        float r = length(vAt);
        if (r > 3.4) discard;
        float core = (1.0 - smoothstep(0.72, 1.12, r)) * smoothstep(0.02, 0.3, vGlow);
        vec3 glass = mix(vTone, vec3(1.0, 0.9, 0.72), 0.62 * exp(-r * r * 2.4)) * (0.45 + 0.6 * vOn);
        float fade = 1.0 - r / 3.4;
        vec3 air = vTone * fade * fade * fade * 0.2 * level * vOn * vGlow;
        gl_FragColor = vec4(glass * core + air * (1.0 - core), core);
        #include <colorspace_fragment>
      }`,
  })
  const strand = new T.Mesh(strandShape, shine)
  strand.frustumCulled = false
  strand.renderOrder = 5
  world.add(strand)
  // Each bulb also tints the needles, brick and wood right next to it.
  const near = { night: 0.95, dusk: 0.6 }[theme.phase] ?? 0.2
  for (const l of lamps) l.power *= near
  for (const b of bulbs)
    lamps.push({
      x: b.x + b.out[0] * 0.05,
      y: b.y,
      z: b.z + b.out[2] * 0.05,
      reach: 0.34,
      power: near * 0.8,
      color: b.color,
    })

  const at = new T.Matrix4()
  // ---- A small round of fireworks across the windows.
  const SPARKS = 54
  const rockets = festival === 'cny' || festival === 'newyear' ? 5 : 0
  const sparks =
    rockets &&
    new T.InstancedMesh(
      new T.IcosahedronGeometry(0.085, 0),
      new T.MeshBasicMaterial({ toneMapped: false }),
      rockets * SPARKS,
    )
  if (sparks) {
    sparks.frustumCulled = false
    sparks.visible = false
    const c = new T.Color()
    for (let i = 0; i < rockets * SPARKS; i++)
      sparks.setColorAt(
        i,
        c.set(['#ffd76a', '#ff7a5c', '#8fe0ff', '#ffb1d8', '#c6ff9e'][Math.floor(i / SPARKS)]),
      )
    world.add(sparks)
  }
  return {
    lamps,
    spots: [[...spot, 'festive']],
    tick(t, acts, scale) {
      const left = (acts.festive ?? 0) - t,
        wild = left > 0,
        u = shine.uniforms
      u.time.value = t
      u.wild.value = wild ? 1 : 0
      // From far away a bulb never gets smaller than a pixel or so.
      u.least.value = 0.95 / scale
      if (!sparks) return
      sparks.visible = wild
      if (!wild) return
      const age = 8 - left
      for (let r = 0; r < rockets; r++) {
        const k = (age - r * 0.9) / 1.7,
          cx = -R + W * (0.14 + 0.18 * ((r * 2) % 5)),
          cy = RISE + 2.6 + (r % 2) * 0.4
        for (let i = 0; i < SPARKS; i++) {
          const a = i * 2.4,
            q = Math.sqrt((i + 0.5) / SPARKS) * 1.35 * (1 - (1 - Math.min(1, Math.max(0, k))) ** 3)
          const s = k > 0 && k < 1 ? Math.min(1, (1 - k) * 2.2) : 0.0001
          sparks.setMatrixAt(
            r * SPARKS + i,
            at
              .makeScale(s, s, s)
              .setPosition(cx + Math.cos(a) * q, cy + Math.sin(a) * q - k * k * 0.45, back + 0.55),
          )
        }
      }
      sparks.instanceMatrix.needsUpdate = true
    },
    dispose() {
      shine.dispose()
      if (sparks) sparks.material.dispose()
      print?.map.dispose()
      print?.dispose()
    },
  }
}
