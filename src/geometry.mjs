import * as T from '../assets/vendor/three.mjs'
const { mergeGeometries, RoundedBoxGeometry } = T
const ivory = '#fff7e8',
  snow = '#fffdfb',
  dark = '#25223b',
  ink = '#22233a',
  navy = '#374166',
  wood = '#e8aa71',
  honey = '#ffce91',
  silver = '#b7c7e4',
  leaf = '#52b779',
  peach = '#ff8071',
  mint = '#43b6a3'
const materials = new Map(),
  geos = new Map()
function mat(c) {
  if (c?.isMaterial) return c
  if (!materials.has(c)) materials.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.72 }))
  return materials.get(c)
}
function geo(key, fn) {
  if (!geos.has(key)) geos.set(key, fn())
  return geos.get(key)
}
function group(p, x = 0, y = 0, z = 0) {
  let a = new T.Group()
  p.add(a)
  a.position.set(x, y, z)
  return a
}
function mesh(p, G, c, x, y, z) {
  let m = new T.Mesh(G, mat(c))
  p.add(m)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = !m.material.transparent
  return m
}
function box(p, x, y, z, w, h, d, c, r = 0.04) {
  let g = geo([w, h, d, r].join(), () =>
    r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
  )
  return mesh(p, g, c, x, y, z)
}
function ball(p, x, y, z, w, h, d, c) {
  let m = mesh(
    p,
    // Beads and buds are a few pixels wide. Spend triangles on what is large.
    Math.max(w, h, d) < 0.13
      ? geo('bead', () => new T.SphereGeometry(1, 8, 6))
      : geo('s', () => new T.SphereGeometry(1, 14, 10)),
    c,
    x,
    y,
    z,
  )
  m.scale.set(w, h, d)
  return m
}
function cylinder(p, x, y, z, u, h, c, v = u, n = 14) {
  return mesh(
    p,
    geo('c' + [u, h, v, n].join(), () => new T.CylinderGeometry(u, v, h, n)),
    c,
    x,
    y,
    z,
  )
}
function rod(p, a, b, t, c) {
  let v = new T.Vector3(...a),
    u = new T.Vector3(...b),
    m = cylinder(
      p,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      t,
      v.distanceTo(u),
      c,
      t,
      t < 0.03 ? 5 : 10,
    )
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize())
  return m
}
function ring(p, x, y, z, rad, t, c, arc = Math.PI * 2) {
  return mesh(
    p,
    geo('r' + [rad, t, arc].join(), () => new T.TorusGeometry(rad, t, 6, 20, arc)),
    c,
    x,
    y,
    z,
  )
}
const clay = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.71 }),
  gloss = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.21 })
/** Merge everything below into one mesh per material. `keep` follows each mesh's own
 * castShadow. Instances and anything marked loose stay as they are. */
function bake(p, cast = true) {
  p.updateWorldMatrix(true, true)
  let base = p.matrixWorld.clone().invert(),
    sets = new Map()
  p.traverse((e) => {
    if (!e.isMesh || e.isInstancedMesh || e.userData.loose) return
    let m = e.material,
      k = m.userData.flat
        ? glowing
        : m.isMeshStandardMaterial && !m.map
          ? m.roughness < 0.5
            ? gloss
            : clay
          : m
    const casts = !!m.isMeshStandardMaterial && (cast === 'keep' ? e.castShadow : cast),
      key = k.uuid + casts
    if (!sets.has(key)) sets.set(key, { m: k, casts, list: [] })
    sets.get(key).list.push(e)
  })
  for (let { m, casts, list: found } of sets.values()) {
    let list = found.map((e) => {
      let g = e.geometry.index ? e.geometry.toNonIndexed() : e.geometry.clone()
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(base, e.matrixWorld))
      if (m.vertexColors && !g.getAttribute('color')) {
        let c = e.material.color,
          n = g.attributes.position.count,
          arr = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) {
          let l = m === glowing ? 1 : 0.947 + g.attributes.normal.getY(i) * 0.054
          arr[i * 3] = c.r * l
          arr[i * 3 + 1] = c.g * l
          arr[i * 3 + 2] = c.b * l
        }
        g.setAttribute('color', new T.BufferAttribute(arr, 3))
      }
      e.removeFromParent()
      return g
    })
    let merged = list.length === 1 ? list[0] : mergeGeometries(list),
      o = mesh(p, merged, m, 0, 0, 0)
    o.castShadow = casts
    o.receiveShadow = !!m.isMeshStandardMaterial
    o.renderOrder = found[0].renderOrder
  }
  return p
}
/**
 * Paint lamplight into baked vertices, so a room full of lamps costs nothing to
 * draw. Lamps are { x, y, z, reach, power, color }. Many small ones are fine.
 */
function lamplight(p, lamps) {
  const cell = 1.6,
    grid = new Map(),
    key = (x, y, z) =>
      (Math.floor(x / cell) + 512) * 1048576 +
      (Math.floor(y / cell) + 512) * 1024 +
      Math.floor(z / cell) +
      512
  for (const l of lamps) {
    l.tone ??= new T.Color(l.color)
    const r = l.reach
    for (let x = l.x - r; x < l.x + r + cell; x += cell)
      for (let y = l.y - r; y < l.y + r + cell; y += cell)
        for (let z = l.z - r; z < l.z + r + cell; z += cell) {
          const k = key(x, y, z)
          if (!grid.has(k)) grid.set(k, new Set())
          grid.get(k).add(l)
        }
  }
  for (const m of p.children) {
    if (!m.isMesh || m.isInstancedMesh || (m.material !== clay && m.material !== gloss)) continue
    const { position, normal, color } = m.geometry.attributes,
      at = position.array,
      face = normal.array,
      paint = color.array
    for (let i = 0; i < at.length; i += 3) {
      const near = grid.get(key(at[i], at[i + 1], at[i + 2]))
      if (!near) continue
      let r = 0,
        g = 0,
        b = 0
      for (const l of near) {
        const x = l.x - at[i],
          y = l.y - at[i + 1],
          z = l.z - at[i + 2],
          d2 = x * x + y * y + z * z,
          fall = 1 - d2 / (l.reach * l.reach)
        if (fall <= 0) continue
        const d = Math.sqrt(d2) + 1e-4
        // Wrapped a little, the way light scatters around small shapes.
        const facing = Math.max(0, 0.28 + (0.72 * (face[i] * x + face[i + 1] * y + face[i + 2] * z)) / d)
        const k = l.power * facing * fall * fall
        r += l.tone.r * k
        g += l.tone.g * k
        b += l.tone.b * k
      }
      // Pale things fill up sooner than dark ones and never burn out.
      const peak = Math.max(paint[i] * (1 + r), paint[i + 1] * (1 + g), paint[i + 2] * (1 + b)),
        was = Math.max(paint[i], paint[i + 1], paint[i + 2]),
        top = Math.max(was, 0.42),
        k = peak > top ? (top + 0.3 * (1 - Math.exp((top - peak) / 0.3)) - was) / (peak - was) : 1
      paint[i] *= 1 + r * k
      paint[i + 1] *= 1 + g * k
      paint[i + 2] *= 1 + b * k
    }
    color.needsUpdate = true
  }
}
const metal = (c) =>
  geo('metal' + c, () => new T.MeshStandardMaterial({ color: c, metalness: 0.22, roughness: 0.32 }))
const glowing = new T.MeshBasicMaterial({ vertexColors: true })
const lit = (c) =>
  geo('lit' + c, () => {
    const m = new T.MeshBasicMaterial({ color: c })
    m.userData.flat = true
    return m
  })
const oak = '#c98453',
  bronze = '#f1b651',
  red = '#fb5839',
  plum = '#7360ba',
  bluet = '#438dbe'
const glowy = lit('#fff0c3'),
  aqua = lit('#65ffec')
function cup(p, x, y, z, c = ivory, k = 1) {
  let a = group(p, x, y, z)
  a.scale.setScalar(k)
  cylinder(a, 0, 0.19, 0, 0.23, 0.38, c, 0.177)
  cylinder(a, 0, 0.382, 0, 0.198, 0.014, '#773929')
  ring(a, 0.214, 0.199, 0, 0.115, 0.038, c)
  ball(a, 0, 0.185, 0.21, 0.061, 0.069, 0.025, peach)
  return a
}

export {
  geo,
  group,
  mesh,
  box,
  ball,
  cylinder,
  rod,
  ring,
  bake,
  lamplight,
  metal,
  lit,
  ivory,
  ink,
  navy,
  wood,
  honey,
  silver,
  peach,
  mint,
  oak,
  bronze,
  plum,
  glowy,
  aqua,
  cup,
}
