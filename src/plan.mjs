// Floor plan, desk allocation and walking routes. Pure data, no rendering.
export const floorY = 0.122
/** How far the sun's shadow camera sees, from near to far. */
export const SHADOW_DEPTH = 94.5
export const DESK = 0.86
export const SEAT = 0.37
const PX = 6.2,
  TILT = 0
/** Height of the upper floor, depth of the bar tucked under it, and the stair run. */
export const RISE = 4.2
export const ALCOVE = 2.5
export const RUN = 5.2
const turn = (x, z, yaw, dx, dz) => [
  x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
  z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
]

/**
 * A cut-away loft: desks, long table and lounge downstairs, a gallery upstairs,
 * one staircase between them. Narrow panels get the same house in portrait.
 */
export function floorPlan(people, narrow = false) {
  // Islands of two, face to face, with an aisle on every side.
  const pairs = Math.max(4, Math.ceil(people / 2))
  let cols = 2,
    upCols = 2,
    width = 14.4,
    lower = pairs - Math.min(pairs - 1, 2 * Math.ceil((pairs - 1) / 4))
  if (!narrow) {
    // Balance width against depth, so the house fills a landscape window.
    let best = Infinity
    for (let c = 1; c <= 6; c++)
      for (let u = 2; u <= 7; u++) {
        const down = Math.min(pairs - 1, c * 2),
          wide = 0.8 + Math.max(c * PX + 15, u * PX + 4.8)
        const score = Math.max(wide / 1.75, Math.ceil((pairs - down) / u) * 4.6 + 17.5) + wide * 0.05
        if (score < best) [best, cols, upCols, width, lower] = [score, c, u, wide, down]
      }
  }
  const upper = pairs - lower
  const upRows = Math.max(1, Math.ceil(upper / upCols))
  const PZ = narrow ? 4 : 4.6
  const deep = upRows * PZ + 1.9,
    rows = narrow ? Math.ceil((lower - 1) / 2) : 2
  const open = narrow ? 6.2 + rows * PZ + 7.6 : 10.6
  const depth = deep + open
  const X = -width / 2,
    Z = -depth / 2,
    edge = Z + deep
  const pod = [],
    desks = [],
    blocks = [[], []]
  const island = (x, z, floor) => {
    pod.push({ x, z, floor })
    blocks[floor].push([x - 1.25, z - 1, x + 1.25, z + 1])
    for (const side of [-1, 1])
      desks.push({
        kind: 'desk',
        floor,
        x: x + side * 1.6,
        z: z - 0.1,
        yaw: -side * (Math.PI / 2 - TILT),
        out: side * 2.45,
      })
  }
  const stairs = {
    x: narrow ? X + width - 3 : X + 0.5 + cols * PX + 1.5,
    top: edge,
    foot: edge + RUN,
  }
  blocks[0].push([stairs.x - 1.2, edge - 0.6, stairs.x + 1.2, edge + RUN])
  if (narrow) {
    island(X + 0.6 + PX / 2, edge + 3.7, 0)
    for (let i = 1; i < lower; i++)
      island(X + 0.6 + PX * (((i - 1) % 2) + 0.5), edge + 6.2 + PZ * (Math.floor((i - 1) / 2) + 0.5), 0)
  } else
    for (let i = 0; i < lower; i++)
      island(X + 0.5 + PX * ((i % cols) + 0.5), edge + 1.2 + PZ * (Math.floor(i / cols) + 0.5), 0)
  for (let i = 0; i < upper; i++)
    island(X + 0.5 + PX * ((i % upCols) + 0.5), Z + 0.7 + PZ * (Math.floor(i / upCols) + 0.5), 1)

  const table = narrow
    ? { x: X + 4, z: Z + depth - 4.1, length: 5.8 }
    : { x: stairs.x + 5.1, z: edge + 6, length: 5.8 }
  blocks[0].push([table.x - 0.95, table.z - 2.9, table.x + 0.95, table.z + 2.9])
  const meeting = []
  // The lead takes the far corner, so nobody smaller is hidden behind it.
  for (const [side, row] of [
    [-1, -1],
    [-1, 0],
    [1, 0],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    meeting.push({
      kind: 'table',
      floor: 0,
      x: table.x + side * 1.32,
      z: table.z + row * 1.9,
      yaw: (-side * Math.PI) / 2,
      out: (side * (row || 1) > 0 ? 1 : -1) * 2.45,
    })
  const lounges = [
    narrow
      ? { x: X + width - 3.2, z: Z + depth - 4, floor: 0 }
      : { x: X + width - 3.1, z: edge + 4.7, floor: 0 },
  ]
  if (!narrow) lounges.push({ x: X + width - 2.8, z: Z + 2, floor: 1 })
  const sofa = []
  for (const { x, z, floor } of lounges) {
    blocks[floor].push([x - 2, z - 1.45, x + 2, z + 0.1], [x - 0.8, z + 1.3, x + 0.8, z + 1.95])
    for (const d of [-1, 1])
      sofa.push({ kind: 'sofa', floor, x: x + d * 0.78, z: z - 0.35, yaw: 0, out: 0 })
  }
  const kitchen = { x: X + (narrow ? 3.7 : 5), z: edge - ALCOVE + 1.05 }
  const coffee = [-1.5, 0.75, 2.2].map((d, i) => ({
    kind: 'coffee',
    floor: 0,
    x: kitchen.x + d,
    z: edge + 0.35,
    yaw: [1.25, -0.95, -1.15][i],
  }))
  // The corner kept free for whatever the season brings.
  const festive = narrow ? { x: X + 8.2, z: Z + depth - 1.35 } : { x: stairs.x, z: edge + 8.7 }
  blocks[0].push([festive.x - 0.85, festive.z - 0.85, festive.x + 0.85, festive.z + 0.85])
  // Places to do nothing in particular.
  const arcade = {
    kind: 'arcade',
    floor: 0,
    x: narrow ? X + 6.9 : stairs.x + 8.3,
    z: edge - 0.5,
    yaw: Math.PI,
  }
  const turntable = { x: narrow ? X + 8.8 : stairs.x + 6 }
  // Low storage fills the wall on both sides of the stairs.
  const gap = [kitchen.x + 2.4, stairs.x - 1.6]
  const storage = [stairs.x + 3.2]
  if (gap[1] - gap[0] > 2.6) storage.push((gap[0] + gap[1]) / 2)
  const views = [
    { kind: 'window', floor: 1, x: X + 0.5 + PX, z: Z + 1.25, yaw: Math.PI - 0.5 },
    { kind: 'window', floor: 1, x: X + width - (narrow ? 3.2 : 7), z: Z + 1.25, yaw: Math.PI + 0.45 },
    { kind: 'rail', floor: 1, x: X + (narrow ? 3 : 5), z: edge - 0.8, yaw: 0.25 },
    { kind: 'rail', floor: 1, x: X + (narrow ? 7.5 : width - 9), z: edge - 0.8, yaw: -0.2 },
  ]
  // Downstairs ends at the bar wall. Upstairs ends at the railing.
  blocks[0].push([X, Z, X + width, edge - ALCOVE + 1.8])
  blocks[1].push(
    [X, edge - 0.1, X + width, Z + depth],
    [-1.8, Z, 1.8, Z + 1.05],
    [X, edge - 1.4, X + 1.3, edge],
  )
  blocks[0].push(
    [X, Z + depth - 1.4, X + 1.4, Z + depth],
    [X + width - 1.3, Z + depth - 1.4, X + width, Z + depth],
  )
  for (const s of [...desks, ...meeting])
    blocks[s.floor].push([s.x - 0.42, s.z - 0.42, s.x + 0.42, s.z + 0.42])
  for (const s of [...desks, ...meeting, ...sofa, ...coffee, ...views, arcade]) s.y = s.floor * RISE
  return {
    narrow,
    plot: narrow ? { side: 1.5, front: 3.6, back: 2.6 } : { side: 3.3, front: 4.3, back: 3 },
    width,
    depth,
    edge,
    pairs,
    pod,
    desks,
    meeting,
    table,
    lounges,
    sofa,
    kitchen,
    coffee,
    arcade,
    festive,
    turntable,
    storage,
    views,
    stairs,
    blocks,
    door: { kind: 'door', floor: 0, y: 0, x: X + width - (narrow ? 0.9 : 2.4), z: edge + 0.3, yaw: 0 },
  }
}

/** Where a person stands right after leaving a chair, and which way they face. */
export function exitOf(seat) {
  if (seat.out === undefined) return { ...seat }
  const yaw = seat.yaw + seat.out
  const [x, z] = turn(seat.x, seat.z, yaw, 0, 0.95)
  return { x, z, yaw, floor: seat.floor, y: seat.y }
}

/** Where a second person stands to share the screen: beside the far end of the desk, so both faces stay in view. */
export function shoulderOf(seat) {
  const side = Math.sign(seat.yaw)
  const [x, z] = turn(seat.x, seat.z, seat.yaw, side * 1.42, 0.62)
  const [sx, sz] = turn(seat.x, seat.z, seat.yaw, 0, 1.06)
  return { kind: 'pair', floor: seat.floor, y: seat.y, x, z, yaw: Math.atan2(sx - x, sz - z) }
}

/** Keep everyone at their own desk. New workers take the free desk closest to their lead. */
export function assignDesks(desks, people, previous = new Map()) {
  const next = new Map(),
    free = new Set(desks.keys())
  for (const p of people) {
    const i = previous.get(p.id)
    if (free.delete(i)) next.set(p.id, i)
  }
  const ordered = []
  const add = (p) => {
    if (ordered.includes(p)) return
    ordered.push(p)
    for (const q of people) if (q.lead === p.id) add(q)
  }
  for (const p of people) if (!p.lead || !people.some((q) => q.id === p.lead)) add(p)
  for (const p of people) add(p)
  for (const p of ordered) {
    if (next.has(p.id)) continue
    const lead = desks[next.get(p.lead)]
    let best,
      score = Infinity
    for (const i of free) {
      const d = lead
        ? Math.hypot(desks[i].x - lead.x, desks[i].z - lead.z) +
          40 * Number(desks[i].floor !== lead.floor)
        : i
      if (d < score) [best, score] = [i, d]
    }
    if (best === undefined) break
    free.delete(best)
    next.set(p.id, best)
  }
  return next
}

/** The largest lead-plus-workers team shares the long table. Smaller teams use neighbouring desks. */
export function gather(people, places = 6) {
  let best = []
  for (const lead of people) {
    const team = people.filter((p) => p.lead === lead.id && p.busy)
    if (team.length >= 2 && team.length + 1 > best.length) best = [lead, ...team]
  }
  return best.slice(0, places).map((p) => p.id)
}

const CELL = 0.36,
  BODY = 0.27
function level(plan, blocks, anchor) {
  const cols = Math.ceil(plan.width / CELL),
    rows = Math.ceil(plan.depth / CELL)
  const x0 = -plan.width / 2,
    z0 = -plan.depth / 2
  const solid = new Uint8Array(cols * rows)
  const px = (i) => x0 + ((i % cols) + 0.5) * CELL,
    pz = (i) => z0 + (Math.floor(i / cols) + 0.5) * CELL
  const hit = (x, z) =>
    x < x0 + 0.4 ||
    z < z0 + 0.4 ||
    x > -x0 - 0.4 ||
    z > -z0 - 0.4 ||
    blocks.some(([a, b, c, d]) => x > a - BODY && x < c + BODY && z > b - BODY && z < d + BODY)
  for (let i = 0; i < solid.length; i++) solid[i] = hit(px(i), pz(i)) ? 1 : 0
  // Pockets closed off by furniture are not destinations.
  const reached = new Set([nearest(anchor.x, anchor.z)])
  for (const at of reached)
    for (const n of [at - 1, at + 1, at - cols, at + cols]) if (solid[n] === 0) reached.add(n)
  for (let i = 0; i < solid.length; i++) if (!reached.has(i)) solid[i] = 1
  function nearest(x, z) {
    let best = -1,
      score = Infinity
    for (let i = 0; i < solid.length; i++) {
      if (solid[i]) continue
      const d = (px(i) - x) ** 2 + (pz(i) - z) ** 2
      if (d < score) [best, score] = [i, d]
    }
    return best
  }
  function clear(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12)
    for (let i = 1; i < n; i++)
      if (hit(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false
    return true
  }
  function route(from, to) {
    const start = nearest(from.x, from.z),
      goal = nearest(to.x, to.z)
    const cost = new Float32Array(solid.length).fill(Infinity),
      parent = new Int32Array(solid.length).fill(-1),
      open = new Set([start])
    cost[start] = 0
    const guess = (i) => Math.hypot(px(i) - px(goal), pz(i) - pz(goal)) / CELL
    while (open.size) {
      let at = -1,
        low = Infinity
      for (const i of open) {
        const f = cost[i] + guess(i)
        if (f < low) [at, low] = [i, f]
      }
      if (at === goal) break
      open.delete(at)
      const c = at % cols,
        r = Math.floor(at / cols)
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if ((!dr && !dc) || c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows) continue
          const n = (r + dr) * cols + c + dc
          if (solid[n] || (dr && dc && (solid[r * cols + c + dc] || solid[(r + dr) * cols + c])))
            continue
          const next = cost[at] + (dr && dc ? 1.414 : 1)
          if (next >= cost[n]) continue
          cost[n] = next
          parent[n] = at
          open.add(n)
        }
    }
    if (parent[goal] < 0 && goal !== start) return null
    const cells = []
    for (let i = goal; i >= 0; i = parent[i]) cells.push([px(i), pz(i)])
    cells.reverse()
    const path = []
    let at = cells[0]
    for (let i = 1; i < cells.length; i++)
      if (i === cells.length - 1 || !clear(at, cells[i + 1])) path.push((at = cells[i]))
    path.push([to.x, to.z])
    return path
  }
  return { route, hit }
}

/** Routes on both floors. Points are [x, z, height] and only the stairs change height. */
export function navigator(plan) {
  const { stairs } = plan
  const ends = [
    { x: stairs.x, z: stairs.foot + 0.5 },
    { x: stairs.x, z: stairs.top - 0.6 },
  ]
  const floors = plan.blocks.map((blocks, i) => level(plan, blocks, ends[i]))
  function route(from, to) {
    const lift = (path, floor) => path?.map(([x, z]) => [x, z, floor * RISE])
    if (from.floor === to.floor) return lift(floors[from.floor].route(from, to), from.floor)
    // Keep right, so people going up and down pass each other.
    const up = to.floor > from.floor,
      x = stairs.x + (up ? 0.45 : -0.45)
    const first = floors[from.floor].route(from, { x, z: ends[from.floor].z }),
      second = floors[to.floor].route({ x, z: ends[to.floor].z }, to)
    if (!first || !second) return null
    const flight = [
      [x, stairs.foot + 0.15, 0],
      [x, stairs.top + 0.05, RISE],
    ]
    if (!up) flight.reverse()
    return [
      ...lift(first, from.floor),
      ...flight,
      [x, ends[to.floor].z, to.floor * RISE],
      ...lift(second, to.floor),
    ]
  }
  return { route, hit: (x, z, floor) => floors[floor].hit(x, z) }
}
