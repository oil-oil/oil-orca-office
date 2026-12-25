// The house: a two-storey studio loft, cut away at the front and right.
import * as T from '../assets/vendor/three.mjs'
import { geo, group, mesh, box, ball, cylinder, rod, bake, lamplight, metal, lit } from './geometry.mjs'
import { DESK, SEAT, floorY, RISE, ALCOVE, RUN } from './plan.mjs'
import { festive } from './festive.mjs'
import { garden } from './garden.mjs'
import { neighbourhood } from './neighbourhood.mjs'
import { screenMaterial, frameOf, broadcast } from './screens.mjs'
export const TOP = RISE + 4
export const FRONT = 3.3

function texture(fn, w = 256, h = 256) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  fn(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const noise = (n) => {
  const s = Math.sin(n * 91.7) * 43758.5
  return s - Math.floor(s)
}
const shade = texture((g) => {
  const a = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  a.addColorStop(0, 'rgba(24,18,16,.8)')
  a.addColorStop(0.5, 'rgba(28,22,20,.36)')
  a.addColorStop(1, 'rgba(28,22,20,0)')
  g.fillStyle = a
  g.fillRect(0, 0, 256, 256)
})
export function shadow(p, x, y, z, w, d, o = 0.5) {
  // One material for all of them. How dark is written into the corners.
  const m = geo(
    'shade',
    () =>
      new T.MeshBasicMaterial({ map: shade, transparent: true, vertexColors: true, depthWrite: false }),
  )
  const sheet = geo('shade' + o, () => {
    const g = new T.PlaneGeometry(1, 1)
    g.setAttribute(
      'color',
      new T.Float32BufferAttribute(
        [0, 1, 2, 3].flatMap(() => [1, 1, 1, o]),
        4,
      ),
    )
    return g
  })
  const a = mesh(p, sheet, m, x, y, z)
  a.renderOrder = 1
  a.rotation.x = -Math.PI / 2
  a.scale.set(w, d, 1)
  return a
}

// A small picture above the monitor, so a screen reads from every angle.
const frame = new T.MeshBasicMaterial({
  map: texture(
    (g, w, h) => {
      g.fillStyle = '#1d2024'
      g.beginPath()
      g.roundRect(8, 8, w - 16, h - 46, 20)
      g.fill()
      g.beginPath()
      g.moveTo(w / 2 - 20, h - 40)
      g.lineTo(w / 2 + 20, h - 40)
      g.lineTo(w / 2, h - 12)
      g.fill()
    },
    512,
    320,
  ),
  transparent: true,
  toneMapped: false,
})

const tile = (fn) => {
  const t = texture(fn, 512, 512)
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
// One tile covers four units: long boards with staggered joints and quiet grain.
const boards = (tones) =>
  tile((g, w, h) => {
    const rows = 8,
      d = h / rows
    for (let i = 0; i < rows; i++) {
      const joint = noise(i + 2) * w
      for (const [k, x] of [joint - w, joint].entries()) {
        g.fillStyle = tones[Math.floor(noise(i * 7 + (k ? 1 : 1)) * tones.length)]
        g.fillRect(x, i * d, w, d)
      }
      g.globalAlpha = 0.09
      for (let n = 0; n < 7; n++) {
        g.fillStyle = n % 2 ? '#20140c' : '#fff3e2'
        g.fillRect(0, i * d + noise(i * 13 + n) * d, w, 1 + noise(n + i) * 2)
      }
      g.globalAlpha = 0.42
      g.fillStyle = '#1c120b'
      g.fillRect(0, i * d, w, 1.6)
      g.fillRect(joint, i * d, 2, d)
      g.globalAlpha = 1
    }
  })
const bricks = ({ brick, mortar }) =>
  tile((g, w, h) => {
    g.fillStyle = mortar
    g.fillRect(0, 0, w, h)
    const rows = 16,
      cols = 6,
      bw = w / cols,
      bh = h / rows
    for (let r = 0; r < rows; r++)
      for (let c = -1; c <= cols; c++) {
        const x = (c + (r % 2) * 0.5) * bw,
          n = r * 31 + ((c + cols) % cols) * 7
        g.fillStyle = brick[Math.floor(noise(n) * brick.length)]
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4)
        g.globalAlpha = 0.12
        g.fillStyle = noise(n + 3) > 0.5 ? '#ffffff' : '#000000'
        g.fillRect(x + 2, r * bh + 2, bw - 4, 4)
        g.globalAlpha = 1
      }
  })

// One continuous view, shared by every window.
const views = {
  day: {
    sky: ['#9fc3dc', '#dfe9ea', '#f3e6d3'],
    city: ['#aebfcb', '#8fa3b2', '#6f8494'],
    lit: '#dfe8ec',
  },
  coast: {
    sky: ['#7fbfe2', '#c9e6ee', '#fbf0dc'],
    city: ['#a9cbd0', '#8db4a8', '#6d9a80'],
    lit: '#e8f2ee',
  },
  night: {
    sky: ['#0d1430', '#24305c', '#5a4a72'],
    city: ['#2a3358', '#1c2443', '#121831'],
    lit: '#ffcf80',
  },
  dusk: {
    sky: ['#8a93b8', '#f0b795', '#ffdca8'],
    city: ['#b08f95', '#8c6f7b', '#674f60'],
    lit: '#ffe3b4',
  },
}
function skyline(kind) {
  const { sky, city, lit } = views[kind]
  return texture(
    (g, w, h) => {
      const a = g.createLinearGradient(0, 0, 0, h)
      sky.forEach((c, i) => a.addColorStop(i / (sky.length - 1), c))
      g.fillStyle = a
      g.fillRect(0, 0, w, h)
      if (kind === 'night')
        for (let i = 0; i < 90; i++) {
          g.globalAlpha = 0.3 + noise(i) * 0.5
          g.fillStyle = '#ffffff'
          g.fillRect(noise(i * 3) * w, noise(i * 5) * h * 0.4, 2, 2)
        }
      g.globalAlpha = 1
      for (const [layer, color] of city.entries()) {
        let x = -20,
          n = layer * 100
        while (x < w) {
          const bw = 26 + noise(n) * 46,
            top = h * (0.34 + layer * 0.17) + noise(n + 5) * h * 0.24
          g.fillStyle = color
          g.fillRect(x, top, bw, h)
          // Set-backs and water towers rather than plain boxes.
          if (kind !== 'coast' && noise(n + 9) > 0.55) g.fillRect(x + bw * 0.25, top - 16, bw * 0.5, 16)
          if (kind !== 'coast' && noise(n + 11) > 0.8) g.fillRect(x + bw * 0.48, top - 40, 3, 40)
          g.fillStyle = lit
          for (let yy = top + 8; yy < h; yy += 11)
            for (let xx = x + 5; xx < x + bw - 6; xx += 8) {
              const on = noise(xx * 3.1 + yy * 7.7)
              if (on < (kind === 'night' ? 0.55 : 0.72)) continue
              g.globalAlpha = kind === 'night' ? 0.35 + on * 0.6 : 0.3
              g.fillRect(xx, yy, 3.5, 5)
            }
          g.globalAlpha = 1
          x += bw + noise(n + 2) * 10
          n++
        }
      }
    },
    2048,
    256,
  )
}

export function office(parent, plan, theme) {
  const { width: W, depth: D, edge, narrow, stairs } = plan,
    back = -D / 2,
    left = -W / 2,
    R = W / 2,
    F = D / 2,
    bar = edge - ALCOVE
  // Whatever never moves goes under `still` and ends up as one mesh per material.
  const world = group(parent),
    still = group(world),
    shell = group(still),
    ground = group(still),
    lamps = []
  const { steel, trim, accent } = theme
  const own = []
  const surface = (map, roughness = 0.8) => {
    const m = new T.MeshStandardMaterial({ map, roughness })
    own.push(m)
    return m
  }
  const wood = surface(boards(theme.floor), 0.58),
    brick = theme.wall === 'brick' && surface(bricks(theme), 0.92),
    indoors = [wood, ...(brick ? [brick] : [])]
  const pane = new T.MeshBasicMaterial({ map: skyline(theme.sky), toneMapped: false })
  own.push(pane)
  // Planes carry world-sized UVs, so grain and bricks keep one scale everywhere.
  function sheet(x, y, z, w, h, material, { turn = 0, flat = false, unit = 4, seed = 0 } = {}) {
    const g = new T.PlaneGeometry(w, h),
      uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * w) / unit + seed, (uv.getY(i) * h) / unit)
    const m = mesh(shell, g, material, x, y, z)
    if (flat) m.rotation.x = -Math.PI / 2
    else m.rotation.y = turn
    return m
  }

  // ---- Baked light -------------------------------------------------------
  // Soft additive pools stand in for dozens of small lamps, and dark ramps for
  // the contact shadow where walls, floors and furniture meet.
  const { light: mood } = theme
  // Lamplight multiplies what it falls on, as real light does. Added on top, it
  // turns white rugs and snow into glowing stickers.
  const cream = new T.Color('#ffd894')
  const bright = (material, { glow, pool }) =>
    material.color
      .set(glow)
      .lerp(cream, 0.5)
      .multiplyScalar(pool * 0.95)
  const lamplit = () => {
    const m = new T.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.DstColorFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      fog: false,
      toneMapped: false,
    })
    own.push(m)
    bright(m, mood)
    return m
  }
  const glowMap = texture((g) => {
    // A long, even falloff on black: black adds nothing.
    const a = g.createRadialGradient(128, 128, 0, 128, 128, 127)
    for (let i = 0; i <= 16; i++) {
      const r = i / 16,
        v = Math.round((255 * (Math.exp(-3.2 * r * r) - Math.exp(-3.2))) / (1 - Math.exp(-3.2)))
      a.addColorStop(r, `rgb(${v},${v},${v})`)
    }
    g.fillStyle = '#000'
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = a
    g.fillRect(0, 0, 256, 256)
  })
  const warm = lamplit()
  const glowSheet = (p, x, y, z, w, h, k = 1, material = warm) => {
    const g = new T.PlaneGeometry(w, h)
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(k), 3))
    const m = mesh(p, g, material, x, y, z)
    m.renderOrder = 2
    return m
  }
  const flat = (p, material, x, y, z, w, d) => {
    const m = mesh(p, new T.PlaneGeometry(w, d), material, x, y, z)
    m.rotation.x = -Math.PI / 2
    m.renderOrder = 1
    return m
  }
  const glowFlat = (p, x, y, z, w, d, k, material) => {
    const m = glowSheet(p, x, y, z, w, d, k, material)
    m.rotation.x = -Math.PI / 2
    return m
  }
  // Indoors light lands twice, which lets a dark floor glow without ever
  // washing out what is already bright.
  const lightPool = (x, y, z, r, k = 1) => {
    glowFlat(shell, x, y, z, r * 2, r * 1.7, k)
    glowFlat(shell, x, y + 0.001, z, r * 2, r * 1.7, k)
  }
  // A fan of light on the wall behind a lamp.
  const wash = (x, y, z, w, h) => {
    // Light stops where the wall does.
    const from = Math.max(left + 0.3, x - w / 2),
      to = Math.min(R - 0.05, x + w / 2)
    // Brick drinks light. Plaster needs only half as much.
    for (const k of brick ? [1.35, 1.2] : [0.62]) {
      const m = glowSheet(shell, (from + to) / 2, y, z + (k === 1.2 ? 0.001 : 0), to - from, h, k),
        uv = m.geometry.attributes.uv
      for (let i = 0; i < 4; i++) uv.setX(i, ((uv.getX(i) ? to : from) - x) / w + 0.5)
    }
  }
  const ramp = new T.MeshBasicMaterial({
    map: texture((g) => {
      const a = g.createLinearGradient(0, 0, 0, 256)
      a.addColorStop(0, 'rgba(16,10,8,.72)')
      a.addColorStop(0.3, 'rgba(16,10,8,.3)')
      a.addColorStop(1, 'rgba(16,10,8,0)')
      g.fillStyle = a
      g.fillRect(0, 0, 256, 256)
    }),
    transparent: true,
    opacity: mood.ao,
    depthWrite: false,
  })
  own.push(ramp)
  /** Dark along one edge of the floor, fading over `reach`. */
  function crease(x, y, z, length, reach, turn = 0) {
    const a = group(shell, x, y, z)
    a.rotation.y = turn
    flat(a, ramp, 0, 0, reach / 2, length, reach)
  }
  /** The same on a wall. `roll` picks the dark edge: 0 top, PI bottom, PI / 2 left. */
  function corner(x, y, z, w, h, roll) {
    const side = roll === Math.PI / 2
    mesh(shell, new T.PlaneGeometry(side ? h : w, side ? w : h), ramp, x, y, z).rotation.z = roll
  }

  // ---- Shell -------------------------------------------------------------
  box(shell, 0, -0.17, 0, W, 0.4, D, theme.slab, 0.03)
  sheet(0, floorY - 0.004, (bar + F) / 2, W, F - bar, wood, { flat: true })
  sheet(0, RISE + floorY - 0.004, (back + edge) / 2, W, edge - back, wood, { flat: true, seed: 0.37 })
  box(shell, 0, RISE / 2 - 0.1, (back + bar) / 2, W, RISE - 0.1, bar - back, theme.dado, 0)
  box(shell, 0, RISE - 0.08, (back + edge) / 2, W, 0.36, edge - back, theme.top, 0.02)
  // An exposed steel beam carries the gallery.
  box(shell, 0, RISE - 0.1, edge + 0.03, W + 0.02, 0.42, 0.1, steel, 0.01)
  for (const y of [-0.3, 0.1]) box(shell, 0, RISE + y, edge + 0.07, W + 0.04, 0.05, 0.2, steel, 0.01)
  for (const x of [R - 0.2, stairs.x - 1.5, stairs.x + 1.5])
    box(shell, x, RISE / 2 - 0.1, edge - 0.1, 0.16, RISE - 0.3, 0.16, steel, 0.01)

  const upper = RISE + 2
  box(shell, 0, upper, back + 0.12, W, 4, 0.24, theme.plain, 0.01)
  // The sun comes through the side windows for real, so the wall has openings.
  function pierced(z0, z1, top, holes) {
    const x = left + 0.12
    let at = z0
    for (const { z, y, w, h } of holes) {
      box(shell, x, top / 2, (at + z - w / 2) / 2, 0.24, top, z - w / 2 - at, theme.plain, 0)
      box(shell, x, (y - h / 2) / 2, z, 0.24, y - h / 2, w, theme.plain, 0)
      box(shell, x, (y + h / 2 + top) / 2, z, 0.24, top - y - h / 2, w, theme.plain, 0)
      at = z + w / 2
    }
    box(shell, x, top / 2, (at + z1) / 2, 0.24, top, z1 - at, theme.plain, 0)
  }
  const sideWindows = []
  for (let z = edge + 2.8; z < F - 1.8; z += 4.9) sideWindows.push({ z, y: 1.85, w: 3.7, h: 1.95 })
  const upstairs = { z: (back + edge) / 2, y: RISE + 2.2, w: Math.min(3.8, edge - back - 1.6), h: 2.4 }
  pierced(back, edge, TOP - 0.1, [upstairs])
  pierced(edge, F, FRONT, sideWindows)
  for (const [y, z, d] of [
    [TOP, (back + edge) / 2, edge - back],
    [FRONT, (edge + F) / 2, F - edge],
  ])
    box(shell, left + 0.12, y - 0.02, z, 0.3, 0.08, d, trim, 0.01)
  box(shell, 0, TOP - 0.02, back + 0.12, W, 0.08, 0.3, trim, 0.01)
  const battens = (...a) => {
    const m = surface(...a)
    indoors.push(m)
    return m
  }
  // Without brick, the back of the ground floor gets slim timber battens.
  if (!brick)
    sheet(
      0,
      RISE / 2 - 0.1,
      bar + 0.01,
      W - 0.4,
      RISE - 0.3,
      battens(
        tile((g, w, h) => {
          g.fillStyle = theme.top
          g.fillRect(0, 0, w, h)
          for (let i = 0; i < 32; i++) {
            g.fillStyle = 'rgba(20,12,6,.55)'
            g.fillRect((i * w) / 32, 0, 4, h)
            g.fillStyle = noise(i) > 0.5 ? 'rgba(255,240,215,.1)' : 'rgba(40,24,10,.12)'
            g.fillRect((i * w) / 32 + 4, 0, w / 32 - 4, h)
          }
        }),
        0.7,
      ),
    )
  if (brick) {
    sheet(0, upper, back + 0.25, W - 0.4, 3.9, brick)
    sheet(0, RISE / 2 - 0.1, bar + 0.01, W - 0.4, RISE - 0.3, brick)
  }
  for (const [y, z] of [
    [floorY, bar + 0.05],
    [RISE + floorY, back + 0.3],
  ])
    box(shell, 0, y + 0.1, z, W - 0.4, 0.2, 0.06, trim, 0.01)

  // Steel-framed factory windows, evenly spaced on the axis of the house.
  function factory(x, y, z, w, h, side) {
    const g = group(shell, x, y, z)
    if (side) g.rotation.y = Math.PI / 2
    const glass = new T.PlaneGeometry(w, h),
      uv = glass.attributes.uv,
      at = side ? 0.5 - z / 60 : 0.5 + x / 60
    for (let i = 0; i < uv.count; i++) uv.setXY(i, at + ((uv.getX(i) - 0.5) * w) / 44, uv.getY(i))
    const m = mesh(g, glass, pane, 0, 0, 0)
    m.castShadow = m.receiveShadow = false
    const bars = Math.round(w / 0.78),
      cross = Math.round(h / 0.8)
    for (let i = 0; i <= bars; i++) {
      const thick = i === 0 || i === bars ? 0.1 : 0.045
      box(g, (i / bars - 0.5) * w, 0, 0.05, thick, h + 0.1, 0.1, steel, 0)
    }
    for (let i = 0; i <= cross; i++)
      box(
        g,
        0,
        (i / cross - 0.5) * h,
        0.05,
        w + 0.1,
        i === 0 || i === cross ? 0.1 : 0.045,
        0.1,
        steel,
        0,
      )
    box(g, 0, -h / 2 - 0.08, 0.12, w + 0.24, 0.07, 0.26, trim, 0.01)
  }
  const bays = Math.max(3, Math.floor((W - 0.8) / 6.2) - (Math.floor((W - 0.8) / 6.2) % 2 ? 0 : 1)),
    bay = (W - 0.6) / bays,
    middle = (bays - 1) / 2
  for (let i = 0; i < bays; i++)
    if (i !== middle) factory(left + 0.4 + bay * (i + 0.5), upper + 0.2, back + 0.28, bay - 1.1, 2.75)
  for (const { z, y, w, h } of [...sideWindows, upstairs]) factory(left + 0.26, y, z, w, h, true)

  // Where surfaces meet.
  const low = floorY + 0.004,
    high = RISE + floorY + 0.004
  crease(0, low, bar + 0.02, W, 2.7)
  crease(left + 0.24, low, (bar + F) / 2, F - bar, 1.1, Math.PI / 2)
  crease(0, high, back + 0.26, W, 1.6)
  crease(left + 0.24, high, (back + edge) / 2, edge - back, 1.3, Math.PI / 2)
  corner(0, RISE - 0.8, bar + 0.03, W, 1.1, 0)
  corner(0, RISE + 0.75, back + 0.275, W, 1.3, Math.PI)
  corner(left + 0.95, RISE + 2, back + 0.275, 1.4, 4, Math.PI / 2)
  corner(left + 0.95, RISE / 2, bar + 0.03, 1.4, RISE - 0.4, Math.PI / 2)
  shadow(shell, stairs.x, low + 0.004, edge + 1.7, 3.6, 5.2, 0.62)
  // Eaves and a rendered plinth on the outside.
  box(shell, 0, TOP + 0.05, back - 0.02, W + 0.5, 0.1, 0.62, trim, 0.02)
  box(shell, left - 0.02, TOP + 0.05, (back + edge) / 2, 0.62, 0.1, edge - back + 0.3, trim, 0.02)
  box(shell, left - 0.03, 0.3, 0, 0.12, 0.7, D, theme.slab, 0.02)
  const { snow } = theme.garden
  if (snow) {
    // Fresh snow along every ledge the weather can reach.
    const ledge = (x, y, z, w, d) => {
      const n = Math.max(1, Math.round(Math.max(w, d) / 1.5))
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n - 0.5,
          h = 0.16 + noise(i + x) * 0.1
        const [px, pz, pw, pd] =
          w > d ? [x + k * w, z, w / n + 0.05, d] : [x, z + k * d, w, d / n + 0.05]
        box(shell, px, y + h / 2, pz, pw, h, pd, snow, 0.06)
      }
    }
    ledge(0, TOP + 0.09, back - 0.02, W + 0.46, 0.6)
    ledge(left - 0.02, TOP + 0.09, (back + edge) / 2, 0.6, edge - back + 0.2)
    ledge(left + 0.12, FRONT + 0.02, (edge + F) / 2, 0.3, F - edge)
  }

  // The studio sign sits on the middle bay, over a low credenza.
  const signX = left + 0.4 + bay * (middle + 0.5)
  const plate = texture(
    (g, w, h) => {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = theme.sign
      g.shadowColor = theme.dark ? '#ffb85c' : 'transparent'
      g.shadowBlur = 26
      g.font = '800 150px "Helvetica Neue", Arial, sans-serif'
      g.letterSpacing = '26px'
      g.fillText('ORCA', w / 2 + 13, h * 0.42)
      g.font = '600 40px "Helvetica Neue", Arial, sans-serif'
      g.letterSpacing = '22px'
      g.fillText('CREATIVE STUDIO', w / 2 + 11, h * 0.8)
    },
    768,
    300,
  )
  const letters = new T.MeshBasicMaterial({ map: plate, transparent: true, toneMapped: false })
  own.push(letters)
  mesh(
    shell,
    new T.PlaneGeometry(Math.min(3.7, bay - 0.6), Math.min(3.7, bay - 0.6) * 0.39),
    letters,
    signX,
    upper + 0.55,
    back + 0.34,
  )

  /** Bake a template into one mesh that is drawn in many places. */
  function many(template, count) {
    bake(template)
    const [{ geometry, material }] = template.children.filter((o) => o.isMesh)
    const all = new T.InstancedMesh(geometry, material, count)
    all.castShadow = all.receiveShadow = !!material.isMeshStandardMaterial
    all.frustumCulled = false
    world.add(all)
    return all
  }

  // ---- Joinery -----------------------------------------------------------
  const spines = [theme.counter, theme.cabinet, accent, theme.sofa[0], theme.dado, theme.leaf[2]]
  function books(p, x, y, z, n, k = 1) {
    for (let i = 0; i < n; i++) {
      const h = (0.3 + 0.12 * noise(i + n)) * k
      box(
        p,
        x + i * 0.085 * k,
        y + h / 2,
        z,
        0.07 * k,
        h,
        0.24 * k,
        spines[(i * 5 + n) % spines.length],
        0,
      )
    }
  }
  function plant(x, y, z, k = 1) {
    const a = group(ground, x, floorY + y, z)
    a.scale.setScalar(k)
    shadow(a, 0, 0.012, 0, 1.3, 1.1, 0.5)
    cylinder(a, 0, 0.27, 0, 0.32, 0.54, theme.pot, 0.25, 20)
    cylinder(a, 0, 0.535, 0, 0.28, 0.02, '#3b2a20')
    for (let j = 0; j < 14; j++) {
      const turn = j * 2.4,
        v = j / 14,
        d = (1 - v * 0.75) * 0.44,
        h = 0.95 + v * 1.05
      rod(a, [0, 0.5, 0], [Math.sin(turn) * d, h, Math.cos(turn) * d], 0.013, '#5b4a36')
      const l = ball(
        a,
        Math.sin(turn) * d * 1.15,
        h,
        Math.cos(turn) * d * 1.15,
        0.13,
        0.3,
        0.03,
        theme.leaf[j % 4],
      )
      l.rotation.order = 'YXZ'
      l.rotation.y = turn
      l.rotation.x = 0.95 - v * 0.75
    }
  }
  function sprig(p, x, y, z) {
    box(p, x, y + 0.08, z, 0.17, 0.16, 0.17, theme.pot, 0.02)
    for (let j = 0; j < 6; j++) {
      const l = ball(
        p,
        x + Math.sin(j) * 0.07,
        y + 0.25,
        z + Math.cos(j) * 0.07,
        0.03,
        0.14,
        0.03,
        theme.leaf[j % 4],
      )
      l.rotation.set(Math.cos(j) * 0.5, 0, -Math.sin(j) * 0.5)
    }
  }
  function credenza(p, x, y, z, w, h = 0.85) {
    const a = group(p, x, y, z)
    shadow(a, 0, 0.012, 0.1, w * 1.2, 1.3, 0.45)
    box(a, 0, h / 2 + 0.08, 0, w, h - 0.16, 0.6, theme.top, 0.015)
    box(a, 0, h + 0.02, 0, w + 0.06, 0.05, 0.66, theme.counter, 0.01)
    const doors = Math.round(w / 0.75)
    for (let i = 1; i < doors; i++)
      box(a, (i / doors - 0.5) * w, h / 2 + 0.08, 0.301, 0.018, h - 0.22, 0.01, steel, 0)
    for (const d of [-1, 1]) box(a, d * (w / 2 - 0.12), 0.05, 0, 0.05, 0.12, 0.5, steel, 0)
    return a
  }
  /** Solid top on two black steel frames. */
  function table(p, x, y, z, w, d, h = DESK, top = theme.top) {
    const a = group(p, x, y, z)
    shadow(a, 0, 0.012, 0, w * 1.22, d * 1.4, 0.42)
    box(a, 0, h - 0.04, 0, w, 0.08, d, top, 0.012)
    const along = d > w
    for (const s of [-1, 1]) {
      const frameAt = group(a, along ? 0 : s * (w / 2 - 0.14), 0, along ? s * (d / 2 - 0.3) : 0)
      if (along) frameAt.rotation.y = Math.PI / 2
      const span = (along ? w : d) - 0.16
      for (const q of [-1, 1])
        box(frameAt, 0, (h - 0.08) / 2, (q * span) / 2, 0.06, h - 0.08, 0.06, steel, 0)
      box(frameAt, 0, h - 0.11, 0, 0.06, 0.06, span, steel, 0)
      box(frameAt, 0, 0.03, 0, 0.06, 0.05, span, steel, 0)
    }
    return a
  }

  // Railing: slim posts, a flat handrail and clear glass.
  const glass = geo(
    'glass',
    () =>
      new T.MeshBasicMaterial({ color: '#cfe0e2', transparent: true, opacity: 0.16, depthWrite: false }),
  )
  const rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(len / 2))
    const g = group(ground, (x0 + x1) / 2, RISE + floorY, (z0 + z1) / 2)
    g.rotation.y = Math.atan2(z0 - z1, x1 - x0)
    box(g, 0, 0.96, 0, len, 0.05, 0.09, theme.top, 0.01)
    for (let i = 0; i <= n; i++) box(g, (i / n - 0.5) * len, 0.47, 0, 0.04, 0.96, 0.04, steel, 0)
    mesh(g, new T.PlaneGeometry(len, 0.72), glass, 0, 0.5, 0)
  }
  rail(left + 0.3, edge - 0.1, stairs.x - 1.2, edge - 0.1)
  rail(stairs.x + 1.2, edge - 0.1, R - 0.08, edge - 0.1)
  rail(R - 0.08, edge - 0.1, R - 0.08, back + 0.3)

  // Open stairs: timber treads on black steel stringers.
  const steps = 13
  for (let i = 0; i < steps; i++) {
    const z = stairs.foot - ((i + 0.5) * RUN) / steps,
      y = floorY + ((i + 0.5) * RISE) / steps
    box(ground, stairs.x, y - 0.05, z, 2.08, 0.1, RUN / steps - 0.03, theme.top, 0.01)
  }
  const slope = Math.atan2(RISE, RUN),
    flight = Math.hypot(RISE, RUN)
  for (const d of [-1, 1]) {
    const x = stairs.x + d * 1.09
    const beam = box(ground, x, RISE / 2 + 0.02, (stairs.foot + edge) / 2, 0.08, 0.32, flight, steel, 0)
    beam.rotation.x = slope
    const hand = box(
      ground,
      x,
      RISE / 2 + 1.1,
      (stairs.foot + edge) / 2,
      0.07,
      0.05,
      flight,
      theme.top,
      0,
    )
    hand.rotation.x = slope
    for (let i = 0; i <= 6; i++) {
      const k = Math.min(0.98, i / 6 + 0.01)
      box(ground, x, 0.6 + k * RISE, stairs.foot - k * RUN, 0.035, 1.05, 0.035, steel, 0)
    }
  }

  // ---- Coffee bar ---------------------------------------------------------
  const kx = plan.kitchen.x
  const counter = group(ground, kx, floorY, plan.kitchen.z)
  shadow(counter, 0, 0.012, 0.1, 5.4, 2.2, 0.5)
  box(counter, 0, 0.56, 0, 4.5, 1.04, 0.9, theme.cabinet, 0.015)
  for (let i = 0; i < 30; i++)
    box(counter, -2.18 + i * 0.15, 0.58, 0.455, 0.035, 0.96, 0.03, theme.cabinet, 0)
  box(counter, 0, 1.12, 0.03, 4.62, 0.08, 1.02, theme.counter, 0.012)
  box(counter, 0, 0.06, 0.02, 4.44, 0.1, 0.86, steel, 0)
  const machine = group(counter, -0.3, 1.16, 0)
  const chrome = metal('#c9ccd0')
  box(machine, 0, 0.42, -0.06, 1.35, 0.42, 0.62, metal(steel), 0.04)
  box(machine, 0, 0.08, 0.02, 1.35, 0.14, 0.72, chrome, 0.02)
  box(machine, 0, 0.35, -0.24, 1.25, 0.5, 0.24, chrome, 0.02)
  box(machine, 0, 0.66, -0.06, 1.39, 0.06, 0.66, metal(accent), 0.02)
  for (const d of [-0.36, 0.36]) {
    cylinder(machine, d, 0.25, 0.14, 0.08, 0.09, chrome)
    rod(machine, [d, 0.24, 0.16], [d, 0.2, 0.46], 0.028, '#1c1c1c')
    cylinder(machine, d, 0.19, 0.12, 0.05, 0.07, '#f4efe6')
  }
  for (let i = 0; i < 5; i++)
    cylinder(machine, -0.44 + i * 0.22, 0.74, -0.08, 0.065, 0.11, i % 2 ? '#f4efe6' : accent)
  const grinder = group(counter, 0.78, 1.16, -0.05)
  box(grinder, 0, 0.18, 0, 0.26, 0.36, 0.32, metal(steel), 0.03)
  cylinder(grinder, 0, 0.5, 0, 0.17, 0.3, '#5b3a26', 0.1)
  sprig(counter, 1.5, 1.16, -0.1)
  for (let i = 0; i < 3; i++)
    cylinder(
      counter,
      1.85 + (i % 2) * 0.16,
      1.24,
      0.15 - i * 0.1,
      0.055,
      0.16,
      ['#6f4a2f', '#33463a', '#8d8474'][i],
    )
  for (const y of [2.05, 2.75]) {
    box(ground, kx, y, bar + 0.24, 3.4, 0.06, 0.34, theme.top, 0.01)
    for (const d of [-1.5, 1.5]) box(ground, kx + d, y - 0.12, bar + 0.18, 0.04, 0.2, 0.26, steel, 0)
    for (let i = 0; i < 15; i++) {
      const x = kx - 1.5 + i * 0.21
      if (y < 2.5) cylinder(ground, x, y + 0.11, bar + 0.24, 0.07, 0.15, i % 4 ? '#efe9de' : accent)
      else
        cylinder(
          ground,
          x,
          y + 0.16,
          bar + 0.24,
          0.05,
          0.22 + noise(i) * 0.12,
          ['#6f4a2f', '#33463a', '#a98a5d', '#59626b'][i % 4],
        )
    }
  }
  const bulb = lit(theme.evening ? '#ffd48a' : '#ffe9c2')
  const pendant = (x, z, drop) => {
    const top = RISE - 0.25
    cylinder(ground, x, top - drop / 2, z, 0.014, drop, '#17181a')
    cylinder(ground, x, top - drop - 0.05, z, 0.09, 0.2, theme.shade, 0.3, 20)
    ball(ground, x, top - drop - 0.14, z, 0.12, 0.08, 0.12, bulb)
  }
  for (const d of [-1.6, 0, 1.6]) {
    pendant(kx + d, edge - 0.55, 0.62)
    glowFlat(shell, kx + d, floorY + 1.17, plan.kitchen.z + 0.05, 1.7, 1)
    lamps.push({ x: kx + d, y: 2.9, z: edge - 0.55, reach: 4.2, power: 3 })
    lightPool(kx + d, low + 0.006, edge + 0.35, 1.3)
    wash(kx + d, 2.35, bar + 0.05, 2.4, 2.6)
  }

  // ---- Record player, cabinet games, front door ----------------------------
  const deck = plan.turntable
  const hifi = credenza(ground, deck.x, floorY, bar + 0.42, 1.9)
  box(hifi, 0, 0.96, 0.02, 0.62, 0.1, 0.46, '#1b1c1e', 0.02)
  rod(hifi, [0.24, 1.05, -0.12], [0.1, 1.05, 0.12], 0.012, chrome)
  for (const d of [-1, 1]) {
    box(hifi, d * 0.68, 1.2, 0, 0.36, 0.58, 0.36, '#26282b', 0.02)
    for (const [y, r] of [
      [1.1, 0.12],
      [1.34, 0.065],
    ]) {
      const cone = cylinder(hifi, d * 0.68, y, 0.185, r, 0.02, '#0f1011', r, 24)
      cone.rotation.x = Math.PI / 2
      const cap = cylinder(hifi, d * 0.68, y, 0.198, r * 0.4, 0.02, metal(accent), r * 0.4, 20)
      cap.rotation.x = Math.PI / 2
    }
  }
  const record = group(world, deck.x - 0.06, floorY + 1.03, bar + 0.44)
  cylinder(record, 0, 0, 0, 0.2, 0.014, '#101113', 0.2, 32)
  cylinder(record, 0, 0.009, 0, 0.07, 0.006, accent, 0.07, 24)
  box(record, 0.12, 0.009, 0, 0.09, 0.004, 0.012, '#5a5d62', 0)
  bake(record)

  const arcade = group(ground, plan.arcade.x, floorY, bar + 0.62)
  shadow(arcade, 0, 0.012, 0.1, 1.8, 1.5, 0.5)
  box(arcade, 0, 0.52, 0, 1.05, 1.04, 0.85, '#202328', 0.02)
  box(arcade, 0, 1.5, -0.18, 1.05, 1.4, 0.5, '#202328', 0.02)
  box(arcade, 0, 1.07, 0.34, 1.02, 0.07, 0.46, theme.top, 0.01)
  box(arcade, 0, 2.24, -0.02, 1.08, 0.26, 0.74, '#202328', 0.02)
  box(arcade, 0, 2.24, 0.36, 0.86, 0.13, 0.02, bulb, 0)
  rod(arcade, [-0.25, 1.1, 0.38], [-0.25, 1.28, 0.38], 0.022, chrome)
  ball(arcade, -0.25, 1.3, 0.38, 0.06, 0.06, 0.06, '#a63b2d')
  for (let k = 0; k < 3; k++)
    cylinder(arcade, 0.08 + k * 0.14, 1.12, 0.38, 0.045, 0.04, ['#c9a25f', '#e9e3d8', '#a63b2d'][k])

  const doorX = plan.door.x
  box(shell, doorX, 1.5, bar + 0.05, 1.8, 2.9, 0.14, steel, 0.01)
  for (const [x, y] of [
    [-0.4, 0.8],
    [0.4, 0.8],
    [-0.4, 2.1],
    [0.4, 2.1],
  ])
    box(shell, doorX + x, y, bar + 0.13, 0.66, 1.12, 0.03, theme.dark ? '#7a6a55' : '#b9c4c6', 0)
  box(shell, doorX + 0.02, 1.4, bar + 0.2, 0.05, 0.5, 0.06, metal(accent), 0)
  if (!narrow)
    for (const x of plan.storage) {
      const unit = credenza(ground, x, floorY, bar + 0.4, 2.3)
      books(unit, -0.95, 0.87, 0, 9)
      sprig(unit, 0.75, 0.87, 0)
    }
  const lobby = credenza(ground, signX, RISE + floorY, back + 0.66, Math.min(3.4, bay - 1))
  books(lobby, -0.3, 0.87, 0, 8)
  sprig(lobby, 0.9, 0.87, 0)
  sprig(lobby, -1.05, 0.87, 0)

  // ---- Desks --------------------------------------------------------------
  // Every monitor, laptop and the arcade in one mesh. Changing the picture on one
  // of them moves four texture corners.
  const screens = []
  const addScreen = (p, x, y, z, w, h, back = true) => {
    const m = mesh(
      p,
      geo('screen' + w, () => new T.PlaneGeometry(w, h)),
      screenMaterial,
      x,
      y,
      z,
    )
    if (back) m.rotation.y = Math.PI
    m.userData.loose = true
    screens.push({ m, channel: '' })
  }
  for (const s of plan.desks) {
    const spot = group(ground, s.x, floorY + s.y, s.z)
    spot.rotation.y = s.yaw
    const desk = table(spot, 0, 0, 0.86, 1.9, 1.06)
    box(desk, 0, DESK + 0.012, 0.24, 0.44, 0.022, 0.26, metal('#a9adb2'), 0)
    box(desk, 0, DESK + 0.16, 0.29, 0.07, 0.3, 0.04, metal('#a9adb2'), 0)
    box(desk, 0, DESK + 0.68, 0.22, 1.42, 0.84, 0.05, '#1a1c1f', 0.015)
    box(desk, 0, DESK + 0.66, 0.25, 0.32, 0.22, 0.02, metal('#8d9196'), 0)
    box(desk, 0.08, DESK + 0.004, -0.3, 1.2, 0.008, 0.42, theme.dark ? '#1f232b' : '#4a4642', 0)
    box(desk, 0, DESK + 0.02, -0.32, 0.72, 0.026, 0.22, '#d9dbdd', 0.008)
    for (let k = 0; k < 3; k++)
      box(desk, 0, DESK + 0.036, -0.38 + k * 0.062, 0.66, 0.01, 0.044, '#4b4f55', 0)
    box(desk, -0.52, DESK + 0.022, -0.32, 0.1, 0.03, 0.15, '#d9dbdd', 0.012)
    // A small brass task lamp in the far corner of every desk.
    const lampAt = -0.78
    cylinder(desk, lampAt, DESK + 0.015, 0.34, 0.09, 0.03, steel, 0.09, 18)
    rod(desk, [lampAt, DESK, 0.34], [lampAt - 0.02, DESK + 0.42, 0.38], 0.014, steel)
    rod(desk, [lampAt - 0.02, DESK + 0.42, 0.38], [lampAt + 0.12, DESK + 0.56, 0.14], 0.014, steel)
    cylinder(desk, lampAt + 0.14, DESK + 0.52, 0.1, 0.045, 0.12, metal(accent), 0.12, 18)
    ball(desk, lampAt + 0.14, DESK + 0.465, 0.1, 0.07, 0.03, 0.07, bulb)
    glowFlat(desk, lampAt + 0.32, DESK + 0.012, -0.05, 1.5, 1.05)
    shadow(spot, 0, 0.012, -0.02, 1.7, 1.7, 0.55)
    lightPool(s.x, floorY + s.y + 0.008, s.z, 1.9)
    const face = group(world, s.x, floorY + s.y, s.z)
    face.rotation.y = s.yaw
    addScreen(face, 0, DESK + 0.69, 1.052, 1.36, 0.765)
    const [lx, lz] = [lampAt + 0.14, 0.96]
    lamps.push({
      x: s.x + lx * Math.cos(s.yaw) + lz * Math.sin(s.yaw),
      y: floorY + s.y + DESK + 0.45,
      z: s.z - lx * Math.sin(s.yaw) + lz * Math.cos(s.yaw),
      reach: 1.5,
      power: 0.9,
    })
  }
  for (const { x, z, floor } of plan.pod) sprig(ground, x, floorY + floor * RISE + DESK, z)

  // ---- Long table and lounges ---------------------------------------------
  const rug = (x, z, w, d, y = 0) => {
    box(ground, x, floorY + y + 0.004, z, w, 0.02, d, theme.rug[0], 0.004)
    box(ground, x, floorY + y + 0.007, z, w - 0.3, 0.02, d - 0.3, theme.rug[1], 0.004)
    box(ground, x, floorY + y + 0.01, z, w - 0.42, 0.02, d - 0.42, theme.rug[0], 0.004)
  }
  const long = plan.table
  rug(long.x, long.z, 4.8, 6.8)
  const board = table(ground, long.x, floorY, long.z, 1.9, long.length)
  sprig(board, 0, DESK, 0.95)
  sprig(board, 0, DESK, -0.95)
  // Laptops come out when somebody sits down.
  const laptop = group(new T.Group())
  const alu = metal('#b4b8bc')
  box(laptop, 0, DESK + 0.014, 0.66, 0.72, 0.026, 0.46, alu, 0.01)
  box(laptop, 0, DESK + 0.03, 0.59, 0.6, 0.008, 0.22, metal('#34373c'), 0)
  const lid = group(laptop, 0, DESK + 0.26, 0.95)
  lid.rotation.x = 0.22
  box(lid, 0, 0, 0, 0.74, 0.48, 0.02, alu, 0.008)
  const laptops = many(laptop, plan.meeting.length)
  for (const s of plan.meeting) {
    const place = group(world, s.x, floorY, s.z)
    place.rotation.y = s.yaw
    const top = group(place, 0, DESK + 0.26, 0.95)
    top.rotation.x = 0.22
    addScreen(top, 0, 0, -0.014, 0.7, 0.44)
  }

  function sofa(x, z, y) {
    const a = group(ground, x, floorY + y, z),
      [dark, main] = theme.sofa
    shadow(a, 0, 0.014, 0.1, 5, 2.7, 0.55)
    for (const d of [-1, 1])
      for (const q of [-1, 1]) box(a, d * 1.72, 0.05, q * 0.56, 0.05, 0.12, 0.05, steel, 0)
    box(a, 0, 0.17, 0, 3.8, 0.16, 1.42, dark, 0.03)
    box(a, 0, 0.56, -0.62, 3.8, 0.78, 0.2, dark, 0.05)
    for (const d of [-1, 1]) {
      box(a, d * 0.79, SEAT - 0.08, 0.06, 1.55, 0.2, 1.26, main, 0.06)
      const pad = box(a, d * 0.79, 0.68, -0.44, 1.52, 0.54, 0.22, main, 0.08)
      pad.rotation.x = -0.14
      box(a, d * 1.78, 0.42, 0, 0.24, 0.5, 1.42, dark, 0.05)
    }
    const throwPillow = box(a, -1.3, 0.62, -0.24, 0.44, 0.44, 0.16, accent, 0.07)
    throwPillow.rotation.set(-0.25, 0.3, 0)
  }
  for (const { x, z, floor } of plan.lounges) {
    const y = floor * RISE
    rug(x, z + 0.55, 5, 3.9, y)
    sofa(x, z - 0.62, y)
    const tea = table(ground, x, floorY + y, z + 1.62, 1.6, 0.72, 0.46)
    books(tea, -0.6, 0.46, 0, 4, 0.7)
    box(tea, 0.35, 0.475, 0, 0.42, 0.03, 0.3, accent, 0)
    const g = group(ground, x + 2.25, floorY + y, z - 0.7)
    cylinder(g, 0, 0.03, 0, 0.24, 0.05, steel, 0.24, 24)
    cylinder(g, 0, 1.15, 0, 0.022, 2.2, steel)
    cylinder(g, 0, 2.3, 0, 0.2, 0.42, lit(theme.evening ? '#ffd896' : '#fff0d2'), 0.3, 24)
    lightPool(x + 1.7, floorY + y + 0.03, z + 0.2, 3, 0.5)
    if (floor) wash(x + 2.25, RISE + 2.2, back + 0.33, 3.2, 3.6)
    lamps.push({ x: x + 2.25, y: floorY + y + 2.05, z: z - 0.5, reach: 5, power: 4.2 })
  }
  // The record player gets a pool of its own that breathes with the music.
  const disco = lamplit(),
    dance = glowFlat(world, deck.x, low + 0.02, edge + 0.2, 6.4, 5)
  dance.material = disco
  dance.visible = false
  plant(left + 0.8, 0, F - 0.75, 1)
  plant(R - 0.75, 0, F - 0.8, 1.1)
  plant(left + 0.8, RISE, edge - 0.85, 0.85)
  if (!narrow) plant(R - 0.65, RISE, edge - 0.85, 0.85)

  // ---- Pizza, delivered on demand -----------------------------------------
  const lunch = group(world)
  const pie = (x, y, z, turn) => {
    const a = group(lunch, x, floorY + y, z)
    a.rotation.y = turn
    box(a, 0, 0.025, 0, 0.78, 0.05, 0.78, '#c9a275', 0)
    const lid = box(a, 0, 0.36, -0.44, 0.78, 0.7, 0.03, '#d3ae82', 0)
    lid.rotation.x = -0.26
    cylinder(a, 0, 0.06, 0, 0.34, 0.03, '#c98a43', 0.34, 28)
    cylinder(a, 0, 0.075, 0, 0.3, 0.015, '#efc25d', 0.3, 28)
    for (let i = 0; i < 7; i++) {
      const r = i ? 0.2 : 0
      cylinder(
        a,
        Math.sin(i * 1.05) * r,
        0.087,
        Math.cos(i * 1.05) * r,
        0.05,
        0.012,
        '#a83b28',
        0.05,
        14,
      )
    }
    for (let i = 0; i < 3; i++) {
      const cut = box(a, 0, 0.09, 0, 0.62, 0.006, 0.012, '#b98037', 0)
      cut.rotation.y = (i * Math.PI) / 3
    }
  }
  pie(long.x - 0.05, DESK, long.z, 0.2)
  pie(long.x + 0.1, DESK, long.z - 2.2, -0.3)
  pie(long.x - 0.1, DESK, long.z + 2.2, 0.1)
  pie(kx + 1.15, 1.16, plan.kitchen.z + 0.12, -0.12)
  bake(lunch)
  lunch.visible = false

  // ---- Chairs: every seat swivels, one draw call ----------------------------
  const seats = [...plan.desks, ...plan.meeting],
    template = group(new T.Group())
  cylinder(template, 0, SEAT / 2, 0, 0.045, SEAT - 0.08, '#8d9196')
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5
    rod(template, [0, 0.09, 0], [Math.sin(a) * 0.44, 0.05, Math.cos(a) * 0.44], 0.028, '#1c1e21')
    box(template, Math.sin(a) * 0.44, 0.045, Math.cos(a) * 0.44, 0.07, 0.08, 0.07, '#141517', 0)
  }
  box(template, 0, SEAT - 0.1, 0.01, 1.06, 0.2, 0.98, theme.chair, 0.08)
  box(template, 0, SEAT + 0.14, -0.55, 0.12, 0.6, 0.06, '#1c1e21', 0)
  box(template, 0, SEAT + 0.56, -0.47, 0.98, 0.86, 0.17, theme.chair, 0.07)
  for (const d of [-1, 1]) {
    box(template, d * 0.57, SEAT + 0.12, -0.08, 0.05, 0.36, 0.07, '#1c1e21', 0)
    box(template, d * 0.57, SEAT + 0.31, -0.06, 0.12, 0.06, 0.52, theme.chair, 0.025)
  }
  const chairs = many(template, seats.length)
  const pose = new T.Matrix4()
  function swivel(i, yaw) {
    const s = seats[i]
    pose.makeRotationY(yaw).setPosition(s.x, floorY + s.y, s.z)
    chairs.setMatrixAt(i, pose)
    chairs.instanceMatrix.needsUpdate = true
  }
  seats.forEach((s, i) => swivel(i, s.yaw))
  plan.meeting.forEach((_, i) => laptops.setMatrixAt(i, pose.makeScale(0, 0, 0)))

  // The little orange lamp of somebody who needs a decision.
  const signal = group(new T.Group())
  cylinder(signal, 0, 0.015, 0, 0.09, 0.03, lit('#20232c'))
  cylinder(signal, 0, 0.19, 0, 0.014, 0.34, lit('#20232c'))
  ball(signal, 0, 0.42, 0, 0.09, 0.09, 0.09, lit('#ffa21f'))
  ball(signal, -0.02, 0.445, 0.05, 0.045, 0.045, 0.045, lit('#ffd58a'))
  const signals = many(signal, seats.length),
    raised = seats.map(() => false),
    spotAt = new T.Vector3()
  seats.forEach((_, i) => signals.setMatrixAt(i, pose.makeScale(0, 0, 0)))
  function beacon(i, on) {
    if (raised[i] === on) return
    raised[i] = on
    const s = seats[i],
      [x, z] = s.kind === 'table' ? [0.62, 0.68] : [0.8, 0.88]
    if (on) {
      pose.makeRotationY(s.yaw)
      spotAt.set(x, DESK, z).applyMatrix4(pose)
      pose.setPosition(s.x + spotAt.x, floorY + s.y + spotAt.y, s.z + spotAt.z)
    } else pose.makeScale(0, 0, 0)
    signals.setMatrixAt(i, pose)
    signals.instanceMatrix.needsUpdate = true
  }

  lightPool(long.x, low + 0.03, long.z, 4)
  // Wall washers between the factory windows.
  for (let i = 1; i < bays; i++) wash(left + 0.4 + bay * i, RISE + 2.9, back + 0.33, 2.6, 3.4)
  for (let x = kx + 4.4; x < R - 1; x += 4.2) {
    wash(x, 2.5, bar + 0.05, 3.6, 3)
    lightPool(x, low + 0.007, edge - 0.9, 2)
  }
  const poolAt =
    (drop) =>
    (x, y, z, r, k = 1) =>
      glowFlat(shell, x, y - drop, z, r * 2, r * 2, k * (theme.evening ? 0.72 : 0.22))
  const town = neighbourhood(still, plan, theme, {
    shadow,
    pool: poolAt(0),
    spill: (x, z, w, d) => glowFlat(shell, x, 0, z, w, d, 0.8),
  })
  const yard = garden(still, plan, theme, {
    shadow,
    pool: poolAt(0.1),
    floodlight: (x, z) => glowSheet(shell, x, 5.4, z + 0.9, 4.4, 6, 1),
  })
  const party = festive(still, world, plan, theme, {
    shadow,
    sign: { x: signX, gap: Math.min(3.7, bay - 0.6) },
    pool: poolAt(0),
    lightPool,
  })
  // The arcade never sleeps.
  const cabinet = group(world, plan.arcade.x, floorY + 1.66, bar + 0.71)
  addScreen(cabinet, 0, 0, 0, 0.9, 0.6, false)

  // Screens: gather the corners, then forget the separate planes.
  const wall = new T.BufferGeometry(),
    corners = new Float32Array(screens.length * 12),
    pictures = new Float32Array(screens.length * 8),
    tip = new T.Vector3()
  world.updateWorldMatrix(true, true)
  for (const [i, s] of screens.entries()) {
    const at = s.m.geometry.attributes.position
    s.corners = []
    for (let k = 0; k < 4; k++)
      s.corners.push(...tip.fromBufferAttribute(at, k).applyMatrix4(s.m.matrixWorld))
    s.m.removeFromParent()
    corners.set(s.corners, i * 12)
  }
  wall.setAttribute('position', new T.BufferAttribute(corners, 3))
  wall.setAttribute('uv', new T.BufferAttribute(pictures, 2))
  wall.setIndex(screens.flatMap((_, i) => [0, 2, 1, 2, 3, 1].map((k) => k + i * 4)))
  const gallery = new T.Mesh(wall, screenMaterial)
  gallery.frustumCulled = false
  world.add(gallery)
  function display(i, channel) {
    const s = screens[i]
    if (s.channel === channel) return
    s.channel = channel
    const [l, b, r, t] = frameOf(channel)
    pictures.set([l, t, r, t, l, b, r, b], i * 8)
    wall.attributes.uv.needsUpdate = true
    // A laptop that nobody uses folds away, screen and all.
    const seat = plan.meeting[i - plan.desks.length]
    if (!seat) return
    const away = channel === 'off'
    corners.set(away ? new Float32Array(12) : s.corners, i * 12)
    wall.attributes.position.needsUpdate = true
    if (away) pose.makeScale(0, 0, 0)
    else pose.makeRotationY(seat.yaw).setPosition(seat.x, floorY, seat.z)
    laptops.setMatrixAt(i - plan.desks.length, pose)
    laptops.instanceMatrix.needsUpdate = true
  }
  screens.forEach((_, i) => display(i, i === screens.length - 1 ? 'pacman' : 'off'))

  // Ceiling light over every island, the long table and the wall units.
  for (const { x, z, floor } of plan.pod)
    lamps.push({ x, y: floor * RISE + 3.1, z: z + 0.6, reach: 4.6, power: 2.1 })
  for (const d of [-2, 0, 2]) lamps.push({ x: long.x, y: 3, z: long.z + d, reach: 4.4, power: 1.8 })
  for (let x = left + 3; x < R; x += 4) {
    lamps.push({ x, y: 3, z: edge + 0.6, reach: 4.2, power: 1.7 })
    lamps.push({ x, y: RISE + 3, z: back + 2.4, reach: 4.2, power: 1.4 })
  }
  bake(still, 'keep')
  const strength = { night: 1.5, dusk: 0.9 }[theme.phase] ?? 0.28
  for (const l of lamps) Object.assign(l, { color: '#ffca94', power: l.power * strength })
  lamplight(still, [...lamps, ...party.lamps])
  // Nothing under here moves again, so its matrices need no attention either.
  still.traverse((o) => (o.matrixAutoUpdate = false))

  return {
    world,
    /** Follow the light through the day without rebuilding anything. */
    shine(light) {
      bright(warm, light)
      // Lamplight bounces around the rooms and warms every surface in them.
      const k = Math.min(1, light.lamps / 58)
      for (const m of indoors) m.color.setRGB(1 + 1.2 * k, 1 + 0.74 * k, 1 + 0.12 * k)
      bright(disco, light)
      ramp.opacity = light.ao
      town.glow(light.windows)
    },
    swivel,
    turntable: { x: deck.x, y: floorY + 1.15, z: bar + 0.44 },
    /** Seat indices follow plan.desks, then plan.meeting. */
    display,
    beacon,
    /** Pop pictures up over the given desks and turn them to the viewer. */
    peek(open, guests, camera, dt) {
      for (const [i, seat] of plan.desks.entries()) {
        const s = screens[i],
          want = open.has(i) ? 1 : 0
        if (!s.pop && !want) continue
        if (!s.pop) {
          const pop = (s.pop = group(world, seat.x, floorY + seat.y + DESK + 1.75, seat.z))
          pop.position.x += Math.sin(seat.yaw) * 1.48
          pop.position.z += Math.cos(seat.yaw) * 1.48
          pop.scale.setScalar(0.001)
          const card = mesh(
            pop,
            geo('pop', () => new T.PlaneGeometry(1.9, 1.19)),
            frame,
            0,
            0,
            0,
          )
          card.castShadow = card.receiveShadow = false
          s.picture = mesh(pop, new T.PlaneGeometry(1.68, 0.9), screenMaterial, 0, 0.07, 0.02)
          s.picture.castShadow = s.picture.receiveShadow = false
        }
        if (want && s.shown !== s.channel) {
          s.shown = s.channel
          const [l, b, r, t] = frameOf(s.channel)
          s.picture.geometry.attributes.uv.array.set([l, t, r, t, l, b, r, b])
          s.picture.geometry.attributes.uv.needsUpdate = true
        }
        const k = s.pop.scale.x + (want - s.pop.scale.x) * (dt ? 1 - Math.exp(-dt * 10) : 1)
        s.pop.scale.setScalar(Math.max(0.001, k))
        s.pop.visible = k > 0.02
        // Two heads need more room underneath.
        const lift = DESK + (guests.has(i) ? 2.85 : 1.75)
        s.pop.position.y +=
          (floorY + seat.y + lift - s.pop.position.y) * (dt ? 1 - Math.exp(-dt * 6) : 1)
        s.pop.quaternion.copy(camera.quaternion)
      }
    },
    // Things worth clicking: the bar, the record player, the door and the arcade.
    spots: [
      [kx - 0.3, 1.6, plan.kitchen.z, 'coffee'],
      [deck.x, 1.3, bar + 0.5, 'vinyl'],
      [doorX, 1.7, bar + 0.3, 'boss'],
      [plan.arcade.x, 1.6, bar + 0.7, 'lan'],
      ...party.spots,
    ].map(([x, y, z, act]) => ({ x, y, z, act })),
    cull: town.cull,
    tick(t, acts, scale, camera, calm) {
      party.tick(t, acts, scale, camera)
      broadcast(new Set(screens.map((s) => s.channel)), t, calm ? 6 : 12)
      yard.tick(t)
      const beat = 0.9 + 0.1 * Math.sin(t * 3.6)
      signals.material.color.setScalar(beat)
      const playing = acts.vinyl > t
      if (playing) record.rotation.y = -t * 3.4
      dance.visible = playing
      if (playing) dance.scale.setScalar(1 + 0.06 * Math.sin(t * 8))
      lunch.visible = acts.lunch > t
    },
    dispose() {
      world.removeFromParent()
      world.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        if (o.isMesh) o.geometry.dispose()
      })
      yard.dispose()
      town.dispose()
      party.dispose()
      for (const m of own) {
        m.map?.dispose()
        m.dispose()
      }
    },
  }
}
