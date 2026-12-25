// The world beyond the plot, out to the edge of the frame and into the haze.
// Everything here is instanced or baked, and nothing tall stands in front.
import * as T from '../assets/vendor/three.mjs'
import { group, mesh, box, cylinder, ball, ring, rod, bake, lit, metal } from './geometry.mjs'
import { planted, distant } from './garden.mjs'

const noise = (n) => {
  const s = Math.sin(n * 53.7 + 1.3) * 43758.5
  return s - Math.floor(s)
}
function canvasMap(size, paint, repeat) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  paint(c.getContext('2d'), size)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
const GROUND = -0.13

export function neighbourhood(parent, plan, theme, { shadow, pool, spill }) {
  const { width: W, depth: D, narrow } = plan,
    { side, front, back } = plan.plot,
    env = theme.world,
    R = W / 2,
    F = D / 2,
    E = R + side,
    S = F + front,
    N = -F - back
  const own = [],
    town = group(parent, 0, GROUND, 0)
  const standard = (map, more) => {
    const m = new T.MeshStandardMaterial({ map, roughness: 0.95, ...more })
    own.push(m)
    return m
  }
  const sheet = (x, z, w, d, material, unit, y = 0) => {
    const g = new T.PlaneGeometry(w, d),
      uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / unit, (uv.getY(i) * d) / unit)
    const m = mesh(town, g, material, x, y, z)
    m.rotation.x = -Math.PI / 2
    return m
  }

  // ---- Ground: grass to the horizon, then pavement and street in front.
  const [g0, g1, g2] = theme.garden.grass
  const lawn = standard(
    canvasMap(
      512,
      (g, n) => {
        g.fillStyle = g0
        g.fillRect(0, 0, n, n)
        const blot = (x, y, r, c, a) => {
          for (const ox of [-n, 0, n])
            for (const oy of [-n, 0, n]) {
              const p = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
              p.addColorStop(0, c)
              p.addColorStop(1, c + '00')
              g.globalAlpha = a
              g.fillStyle = p
              g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2)
            }
        }
        for (let i = 0; i < 26; i++)
          blot(noise(i) * n, noise(i + 50) * n, 40 + noise(i + 9) * 90, i % 2 ? g1 : g2, 0.55)
        // Blades, dense enough to give the lawn a nap.
        for (let i = 0; i < 5200; i++) {
          g.globalAlpha = 0.16
          g.fillStyle = i % 3 ? g1 : '#ffffff'
          g.fillRect(noise(i * 1.7) * n, noise(i * 2.3) * n, 1.2, 3)
        }
      },
      true,
    ),
  )
  sheet(0, -10, 260, 260, lawn, 13, -0.02)
  const paving = standard(
    canvasMap(
      256,
      (g, n) => {
        g.fillStyle = env.joint
        g.fillRect(0, 0, n, n)
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            g.fillStyle = env.walk[Math.floor(noise(i * 5 + j) * env.walk.length)]
            g.fillRect((i * n) / 4 + 2, (j * n) / 4 + 2, n / 4 - 4, n / 4 - 4)
          }
      },
      true,
    ),
  )
  const asphalt = standard(
    canvasMap(
      256,
      (g, n) => {
        g.fillStyle = env.road
        g.fillRect(0, 0, n, n)
        for (let i = 0; i < 2600; i++) {
          g.globalAlpha = 0.12
          g.fillStyle = i % 2 ? '#ffffff' : '#000000'
          g.fillRect(noise(i) * n, noise(i * 3.1) * n, 1.6, 1.6)
        }
      },
      true,
    ),
  )
  const walk = S + 1.5,
    kerb = S + 2.75,
    road = S + 5.9
  sheet(0, walk, 260, 2.4, paving, 2.4, 0.012)
  sheet(0, road, 260, 6.2, asphalt, 6, 0.004)
  sheet(0, road + 4.4, 260, 2.4, paving, 2.4, 0.012)
  for (const z of [kerb, road + 3.15]) box(town, 0, 0.02, z, 200, 0.14, 0.16, env.kerb, 0)
  for (let x = -57; x < 58; x += 3.8) box(town, x, 0.012, road, 1.7, 0.01, 0.11, env.line, 0)
  const crossing = narrow ? -2.2 : 1.7
  for (let i = 0; i < 6; i++)
    box(town, crossing - 1.5 + i * 0.6, 0.014, road, 0.34, 0.01, 5.6, env.line, 0)
  // The garden path meets the pavement here.
  sheet(crossing, S - 0.05, 1.7, 1.2, paving, 2.4, 0.016)
  // A park path runs up the right-hand side and round the back.
  const lane = E + 3.4
  sheet(lane, (S + N) / 2 - 12, 2.1, S - N + 26, paving, 2.4, 0.01)
  sheet(lane - 45, N - 5.2, 92, 2.1, paving, 2.4, 0.008)

  // ---- Low walls round the plot, open at the front.
  const wall = (x0, z0, x1, z1, h = 0.62) => {
    const len = Math.hypot(x1 - x0, z1 - z0),
      a = group(town, (x0 + x1) / 2, 0, (z0 + z1) / 2)
    a.rotation.y = Math.atan2(z0 - z1, x1 - x0)
    box(a, 0, h / 2, 0, len, h, 0.24, env.wall, 0.01)
    box(a, 0, h + 0.04, 0, len + 0.08, 0.08, 0.34, env.kerb, 0.02)
    for (const d of [-1, 1]) {
      box(a, (d * len) / 2, (h + 0.22) / 2, 0, 0.4, h + 0.22, 0.4, env.wall, 0.02)
      box(a, (d * len) / 2, h + 0.27, 0, 0.5, 0.09, 0.5, env.kerb, 0.02)
    }
  }
  wall(-E, N, -E, S - 2.4)
  wall(E, N, E, S - 2.4)
  wall(-E, N, E, N)
  wall(-E, S + 0.05, crossing - 1.7, S + 0.05, 0.36)
  wall(crossing + 1.7, S + 0.05, E, S + 0.05, 0.36)

  // ---- Street life
  const bulbs = lit(theme.evening ? '#ffd890' : '#fff0cf')
  const lampPost = (x, z) => {
    cylinder(town, x, 0.1, z, 0.14, 0.2, theme.steel, 0.18)
    cylinder(town, x, 1.75, z, 0.04, 3.4, theme.steel, 0.055)
    cylinder(town, x, 3.62, z, 0.16, 0.4, bulbs, 0.1, 6)
    cylinder(town, x, 3.88, z, 0.03, 0.15, theme.steel, 0.23, 6)
    pool(x, 0.04 + GROUND, z, 2.7, 1.5)
  }
  const car = (x, z, color, flip) => {
    const a = group(town, x, 0, z)
    if (flip) a.rotation.y = Math.PI
    shadow(a, 0, 0.02, 0, 4.6, 2.5, 0.62)
    box(a, 0, 0.46, 0, 3.3, 0.5, 1.45, metal(color), 0.16)
    box(a, -0.15, 0.9, 0, 1.85, 0.5, 1.26, '#26303a', 0.18)
    box(a, -0.15, 1.13, 0, 1.5, 0.08, 1.12, metal(color), 0.04)
    for (const i of [-1.05, 1.05])
      for (const j of [-1, 1]) {
        const tyre = cylinder(a, i, 0.29, j * 0.68, 0.29, 0.2, '#1a1b1d', 0.29, 18)
        tyre.rotation.x = Math.PI / 2
        const hub = cylinder(a, i, 0.29, j * 0.78, 0.15, 0.03, '#c9cdd0', 0.15, 14)
        hub.rotation.x = Math.PI / 2
      }
    for (const j of [-0.5, 0.5]) {
      box(a, 1.64, 0.5, j, 0.05, 0.13, 0.27, bulbs, 0)
      box(a, -1.64, 0.5, j, 0.05, 0.12, 0.25, '#b8372b', 0)
    }
    if (theme.garden.snow) box(a, -0.15, 1.2, 0, 1.46, 0.1, 1.08, theme.garden.snow, 0.05)
    if (theme.evening) pool(x + (flip ? -3.1 : 3.1), 0.03 + GROUND, z, 1.9, 1.5)
  }
  const bike = (x, z, color) => {
    const a = group(town, x, 0.33, z)
    a.rotation.y = 0.75
    for (const i of [-0.5, 0.5]) ring(a, i, 0, 0, 0.31, 0.025, '#1d1e20')
    rod(a, [-0.5, 0, 0], [-0.15, 0.42, 0], 0.025, color)
    rod(a, [-0.15, 0.42, 0], [0.36, 0.42, 0], 0.025, color)
    rod(a, [0, 0, 0], [0.36, 0.42, 0], 0.025, color)
    rod(a, [-0.5, 0, 0], [0, 0, 0], 0.025, color)
    rod(a, [0.5, 0, 0], [0.34, 0.58, 0], 0.025, color)
    rod(a, [0.34, 0.58, -0.2], [0.34, 0.58, 0.2], 0.02, '#1d1e20')
    box(a, -0.18, 0.5, 0, 0.24, 0.06, 0.12, '#3a2a20', 0.02)
  }
  const seat = (x, z, yaw) => {
    const a = group(town, x, 0, z)
    a.rotation.y = yaw
    shadow(a, 0, 0.03, 0, 2.6, 1.2, 0.45)
    const { wood } = theme.garden
    for (let i = 0; i < 3; i++) box(a, 0, 0.44, -0.18 + i * 0.18, 1.8, 0.06, 0.15, wood[0], 0.015)
    for (let i = 0; i < 2; i++) box(a, 0, 0.66 + i * 0.2, -0.33, 1.8, 0.14, 0.05, wood[0], 0.015)
    for (const d of [-0.7, 0.7]) box(a, d, 0.22, 0, 0.07, 0.44, 0.5, theme.steel, 0)
  }
  // A coffee cart with a striped awning.
  const cart = (x, z) => {
    const a = group(town, x, 0, z)
    shadow(a, 0, 0.03, 0, 3, 2, 0.55)
    box(a, 0, 0.62, 0, 1.7, 0.86, 0.85, theme.cabinet, 0.04)
    box(a, 0, 1.08, 0, 1.86, 0.07, 1, theme.top, 0.02)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(a, i * 0.84, 1.6, j * 0.42, 0.05, 1.1, 0.05, theme.steel, 0)
    for (let i = 0; i < 8; i++) {
      const s = box(
        a,
        -0.98 + i * 0.28,
        2.22,
        0.06,
        0.28,
        0.06,
        1.35,
        i % 2 ? '#f4ecdf' : theme.accent,
        0,
      )
      s.rotation.x = 0.2
    }
    for (let i = 0; i < 4; i++) cylinder(a, -0.5 + i * 0.22, 1.2, 0.2, 0.06, 0.16, '#f4ecdf')
    box(a, 0.5, 1.28, -0.1, 0.42, 0.34, 0.36, metal('#c9ccd0'), 0.04)
    for (const i of [-0.6, 0.6]) {
      const wheel = cylinder(a, i, 0.24, 0.42, 0.24, 0.06, '#1d1e20', 0.24, 16)
      wheel.rotation.x = Math.PI / 2
    }
    pool(x, 0.04 + GROUND, z + 0.7, 1.9, 1.5)
  }
  if (narrow) {
    lampPost(R - 1, walk + 0.8)
    lampPost(-R + 0.2, walk + 0.8)
    car(R - 2.4, road - 1.75, env.cars[0])
    cart(R - 3.4, walk - 0.1)
    for (let i = 0; i < 3; i++) bike(-R + 1.7 + i * 0.85, walk - 0.35, env.cars[i % 2])
  } else {
    for (const x of [-R - 9, -R + 1.4, -R + 13, R - 6.8, R + 2.4, R + 14]) lampPost(x, walk + 0.85)
    car(-R + 5.6, road - 1.8, env.cars[0])
    car(R - 1.6, road - 1.8, env.cars[1])
    car(-R - 6.5, road + 1.6, env.cars[1], true)
    car(R + 11, road + 1.6, env.cars[0], true)
    cart(-R - 1.6, walk - 0.2)
    for (let i = 0; i < 4; i++) bike(-R + 9.4 + i * 0.95, walk - 0.3, env.cars[i % 2])
    seat(R - 10, walk - 0.55, 0)
    seat(R + 5.4, walk - 0.55, 0)
  }
  for (const k of [0.1, 0.42, 0.72]) lampPost(lane + 1.5, N + (S - N) * k)
  for (const k of [0.26, 0.58]) seat(lane + 1.7, N + (S - N) * k, -Math.PI / 2)
  for (let x = -24; x < 30; x += 13) lampPost(x, N - 3.7)

  // ---- The neighbours. Set back far enough never to cross the studio.
  // One picture with four walls on it, two windows by two each.
  const TILE = 256
  const wallpaper = (glow) => {
    const c = document.createElement('canvas')
    c.width = c.height = TILE * 2
    const g = c.getContext('2d'),
      n = TILE
    for (let k = 0; k < 4; k++) {
      g.save()
      g.translate((k % 2) * n, (k >> 1) * n)
      g.fillStyle = glow ? '#000000' : env.walls[k % env.walls.length]
      g.fillRect(0, 0, n, n)
      if (!glow)
        for (let i = 0; i < 900; i++) {
          g.globalAlpha = 0.07
          g.fillStyle = i % 2 ? '#000000' : '#ffffff'
          g.fillRect(
            Math.floor(noise(i) * 32) * (n / 32),
            Math.floor(noise(i * 2.7) * 64) * (n / 64),
            n / 32,
            n / 64 - 0.6,
          )
        }
      g.globalAlpha = 1
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const x = (i + 0.27) * (n / 2),
            y = (j + 0.2) * (n / 2),
            on = noise(i * 3 + j * 7 + k * 5) > (theme.evening ? 0.3 : 0.8)
          if (glow) {
            if (!on) continue
            // Rooms are brighter near the ceiling lamp, and curtains differ.
            const a = g.createLinearGradient(0, y, 0, y + n * 0.3)
            a.addColorStop(0, env.glow)
            a.addColorStop(1, '#7a4a22')
            g.globalAlpha = 0.55 + noise(i + j * 2 + k * 9) * 0.45
            g.fillStyle = a
            g.fillRect(x, y, n * 0.23, n * 0.3)
            g.globalAlpha = 1
            g.fillStyle = '#000000'
            g.fillRect(x + n * 0.11, y, 3, n * 0.3)
            g.fillRect(x, y + n * 0.14, n * 0.23, 3)
            continue
          }
          g.fillStyle = env.frame
          g.fillRect(x - 5, y - 5, n * 0.23 + 10, n * 0.3 + 10)
          g.fillStyle = env.pane
          g.fillRect(x, y, n * 0.23, n * 0.3)
          g.fillStyle = 'rgba(255,255,255,.2)'
          g.fillRect(x, y, n * 0.1, n * 0.3)
          g.fillStyle = env.frame
          g.fillRect(x + n * 0.11, y, 3, n * 0.3)
          g.fillRect(x, y + n * 0.14, n * 0.23, 3)
        }
      g.restore()
    }
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const facade = standard(wallpaper(false), {
    emissive: '#ffffff',
    emissiveMap: wallpaper(true),
    emissiveIntensity: theme.light.windows,
  })
  const plots = []
  function building(x, z, w, d, h, seed) {
    plots.push([x, z, w / 2 + 1.7, d / 2 + 1.7])
    const a = group(town, x, 0, z),
      k = seed % 4
    shadow(a, 0, 0.02, 0, w * 1.35, d * 1.4, 0.5)
    for (const [px, pz, len, yaw] of [
      [0, d / 2, w, 0],
      [w / 2, 0, d, Math.PI / 2],
      [-w / 2, 0, d, -Math.PI / 2],
    ]) {
      const bays = Math.max(1, Math.round(len / 3.4)),
        floors = Math.max(1, Math.round(h / 3.4)),
        g = new T.PlaneGeometry(len, h, bays, floors).toNonIndexed(),
        uv = g.attributes.uv,
        edge = 0.004
      // Six corners per bay, each bay showing the same quarter of the picture.
      for (let i = 0; i < uv.count; i += 6) {
        const left = Math.min(uv.getX(i), uv.getX(i + 1), uv.getX(i + 2)),
          low = Math.min(uv.getY(i), uv.getY(i + 1), uv.getY(i + 2))
        for (let j = i; j < i + 6; j++)
          uv.setXY(
            j,
            (k % 2) * 0.5 + edge + (0.5 - edge * 2) * Math.round((uv.getX(j) - left) * bays),
            0.5 - (k >> 1) * 0.5 + edge + (0.5 - edge * 2) * Math.round((uv.getY(j) - low) * floors),
          )
      }
      mesh(a, g, facade, px, h / 2, pz).rotation.y = yaw
    }
    if (env.gable) {
      const rise = d * 0.36,
        s = new T.Shape()
      s.moveTo(-d / 2 - 0.35, 0)
      s.lineTo(0, rise)
      s.lineTo(d / 2 + 0.35, 0)
      const g = new T.ExtrudeGeometry(s, { depth: w + 0.6, bevelEnabled: false })
      const roof = mesh(a, g, env.roof[seed % env.roof.length], -w / 2 - 0.3, h, 0)
      roof.rotation.y = Math.PI / 2
      box(a, w * 0.24, h + rise * 0.9, -d * 0.12, 0.6, rise, 0.6, env.wall, 0)
    } else {
      box(a, 0, h + 0.1, 0, w + 0.4, 0.28, d + 0.4, env.roof[0], 0.02)
      box(a, 0, h + 0.05, 0, w - 0.3, 0.3, d - 0.3, env.roof[1], 0)
      box(a, w * 0.2, h + 0.7, -d * 0.1, 1.4, 1, 1.2, env.roof[0], 0.02)
      if (seed % 3 === 1) {
        // A rooftop water tank, because it is that kind of street.
        for (const i of [-0.5, 0.5])
          for (const j of [-0.5, 0.5]) box(a, -w * 0.22 + i, h + 0.8, j, 0.09, 1.4, 0.09, theme.steel, 0)
        cylinder(a, -w * 0.22, h + 2.2, 0, 0.85, 1.5, '#7b5a42', 0.85, 16)
        cylinder(a, -w * 0.22, h + 3.25, 0, 0.03, 0.65, '#4b3a2e', 0.98, 16)
      }
    }
  }
  const [low, high] = env.height
  let n = 0
  for (let row = 0; row < 3; row++)
    for (let x = -58 + row * 3; x < 62;) {
      const w = 6 + noise(n) * 4,
        d = 6 + noise(n + 20) * 2,
        h = low + noise(n + 7) * (high - low) + row * env.step
      if (noise(n + 31) > env.gaps)
        building(x + w / 2, N - 13.5 - row * 13 - noise(n + 3) * 1.5, w, d, h, n)
      x += w + 1.4 + noise(n + 11) * 3.5
      n++
    }
  for (const dir of [-1, 1])
    for (let z = N - 6; z < F + 4; z += 11) {
      const h = Math.min(low + noise(n) * (high - low), 8)
      building(dir * (E + 20 + noise(n + 5) * 4), z, 7, 8, h, n++)
    }

  // ---- Trees, as a few baked models drawn many times.
  const models = [1, 2, 3].map((seed) => {
    const a = group(new T.Group())
    distant(() => planted(a, 0, 0, 1, theme.garden, seed))
    bake(a)
    return a.children.find((o) => o.isMesh)
  })
  const spots = []
  const plant = (x, z, k) => {
    // Clear of the plot, the street, the paths and the buildings.
    if (x > -E - 1.6 && x < E + 1.6 && z > N - 1.6 && z < S + 1) return
    if (Math.abs(x - lane) < 2 && z > N - 26) return
    if (Math.abs(z - N + 5.2) < 1.7) return
    if (z > S - 0.4 && z < road + 5.8) return
    if (z < N - 9.4 && noise(x + z) > 0.25) return
    // Room to look in from the right as well.
    if (x > E && x < E + 7.5 && z > N - 2) return
    if (plots.some(([px, pz, w, d]) => Math.abs(x - px) < w && Math.abs(z - pz) < d)) return
    if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 2.4 * (s[2] + k) * 0.5)) return
    spots.push([x, z, k])
  }
  for (let i = 0; i < 520; i++) {
    const x = (noise(i) - 0.5) * 118,
      z = N - 34 + noise(i + 600) * (S - N + 34)
    const k = 0.85 + noise(i + 90) * 0.6
    // Beside the house trees stay low enough to see past.
    plant(x, z, z > N - 3 ? Math.min(k, 1) : k)
  }
  for (let x = -56; x < 60; x += 5.2)
    if (x < -R - 4.6 || x > R + 6) spots.push([x + noise(x) * 1.4, walk - 0.2, 0.62])
  for (let i = 0; i < 60; i++)
    spots.push([(noise(i + 77) - 0.5) * 120, road + 7.4 + noise(i + 12) * 9, 0.55 + noise(i) * 0.25])
  const crowds = []
  const at = new T.Matrix4(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    place = new T.Vector3(),
    size = new T.Vector3()
  for (const [i, model] of models.entries()) {
    const mine = spots.filter((_, j) => j % models.length === i)
    const many = new T.InstancedMesh(model.geometry, model.material, mine.length)
    many.frustumCulled = false
    many.receiveShadow = true
    for (const [j, [x, z, k]] of mine.entries()) {
      turn.setFromAxisAngle(up, noise(x) * 6)
      at.compose(place.set(x, 0, z), turn, size.set(k, k * (0.92 + noise(z) * 0.2), k))
      many.setMatrixAt(j, at)
    }
    crowds.push([many, mine.map(([x, z, k]) => [x, z, 4.6 * k])])
    town.add(many)
  }
  for (const [x, z, k] of spots) shadow(town, x + 0.5 * k, 0.03, z, 3.9 * k, 3.3 * k, 0.45)

  // Loose shrubs soften the walls and the kerb.
  const bush = new T.IcosahedronGeometry(1, 2)
  const shrubs = []
  for (let i = 0; i < 46; i++) shrubs.push([-E - 0.9 - noise(i) * 0.7, N + (i / 46) * (S - N - 2)])
  for (let i = 0; i < 46; i++) shrubs.push([E + 0.8 + noise(i) * 0.5, N + (i / 46) * (S - N - 2)])
  for (let i = 0; i < 90; i++) shrubs.push([(noise(i + 4) - 0.5) * 110, N - 8.6 + noise(i + 8) * 0.8])
  const bushes = new T.InstancedMesh(
    bush,
    new T.MeshStandardMaterial({ roughness: 0.85 }),
    shrubs.length,
  )
  own.push(bushes.material)
  bushes.frustumCulled = false
  bushes.receiveShadow = true
  const tint = new T.Color()
  for (const [i, [x, z]] of shrubs.entries()) {
    const k = 0.38 + noise(i + 2) * 0.3
    turn.setFromAxisAngle(up, i)
    at.compose(place.set(x, k * 0.5, z), turn, size.set(k * 1.2, k * 0.85, k))
    bushes.setMatrixAt(i, at)
    bushes.setColorAt(i, tint.set(theme.garden.hedge[i % theme.garden.hedge.length]))
  }
  crowds.push([bushes, shrubs.map(([x, z]) => [x, z, 1])])
  town.add(bushes)
  if (theme.evening) spill(0, N - 8.4, 70, 7)

  // The house bakes the rest together with itself. Out here nothing casts.
  town.traverse((o) => {
    if (o.isMesh) o.castShadow = false
  })
  const loose = town.children.filter((o) => o.isInstancedMesh)
  // Draw only what can be seen. Matrices and tints of the visible ones are packed
  // to the front, and only when the view has actually moved.
  for (const c of crowds) c.push(c[0].instanceMatrix.array.slice(), c[0].instanceColor?.array.slice())
  const spotIn = new T.Vector3()
  let seen = ''
  function cull(camera) {
    const e = camera.matrixWorldInverse.elements
    const key = [camera.left, camera.top, e[0], e[1], e[12], e[13]].map((v) => v.toFixed(2)).join()
    if (key === seen) return
    seen = key
    for (const [m, list, matrices, tints] of crowds) {
      let n = 0
      for (const [i, [x, z, r]] of list.entries()) {
        spotIn.set(x, GROUND + r * 0.6, z).applyMatrix4(camera.matrixWorldInverse)
        if (Math.abs(spotIn.x) > camera.right + r || Math.abs(spotIn.y) > camera.top + r) continue
        for (let k = 0; k < 16; k++) m.instanceMatrix.array[n * 16 + k] = matrices[i * 16 + k]
        if (tints) for (let k = 0; k < 3; k++) m.instanceColor.array[n * 3 + k] = tints[i * 3 + k]
        n++
      }
      m.count = n
      m.visible = n > 0
      m.instanceMatrix.needsUpdate = true
      if (tints) m.instanceColor.needsUpdate = true
    }
  }
  return {
    cull,
    glow(level) {
      facade.emissiveIntensity = level
    },
    dispose() {
      for (const o of loose) o.dispose()
      for (const m of own) {
        m.map?.dispose()
        m.emissiveMap?.dispose()
        m.dispose()
      }
    },
  }
}
