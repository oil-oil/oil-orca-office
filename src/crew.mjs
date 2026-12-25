// Who sits where, when somebody gets up, and how they travel. A walk cycle only
// ever runs on ground actually covered, so nobody can march on the spot.
import * as T from '../assets/vendor/three.mjs'
import { group, cylinder, bake } from './geometry.mjs'
import { shadow } from './room.mjs'
import { model, takeaway, slice } from './models.mjs'
import { GAMES, ODDITIES } from './screens.mjs'
import { floorY, DESK, exitOf, shoulderOf } from './plan.mjs'

const PACE = 2.3
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, m) => Math.max(-m, Math.min(m, v))
const ease = (k) => k * k * (3 - 2 * k)
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const mix = (a, b, k) => a + (b - a) * k
const sits = (s) => s.kind === 'desk' || s.kind === 'table' || s.kind === 'sofa'

export function person(scene, manifest, p, done) {
  const anchor = group(scene)
  anchor.rotation.order = 'YXZ'
  const blob = shadow(anchor, 0, 0.012, 0, 1.6, 1.3, 0.5)
  blob.visible = false
  const a = {
    p,
    anchor,
    blob,
    at: null,
    to: null,
    next: null,
    phase: 'settled',
    k: 0,
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    walk: 0,
    look: 0,
    until: 0,
    partner: null,
    trip: 0,
    mood: null,
    boss: 0,
    jolt: 0,
    rush: 0,
    party: 0,
    gift: null,
    say: '',
    sayUntil: 0,
    groove: 0,
    note: '',
    seed: Math.random() * 40,
    grow: 0,
    height: 3,
    mesh: null,
  }
  a.load = model(p.model, manifest).then((mesh) => {
    if (a.dead) return mesh.dispose()
    a.mesh = mesh
    anchor.add(mesh.body)
    done(a)
  })
  a.dispose = () => {
    a.dead = true
    a.mesh?.dispose()
    a.served?.forEach((g) => g.children.forEach((m) => m.geometry.dispose()))
    anchor.removeFromParent()
  }
  return a
}

export function director(office, plan, nav, lines) {
  const seats = [...plan.desks, ...plan.meeting]
  const chairYaw = seats.map((s) => s.yaw)
  const holders = new Map()
  let outing = 2,
    recent = []
  const peeking = new Set(),
    guests = new Set()
  const indexOf = (s) => seats.indexOf(s)
  const release = (a) => {
    for (const [s, b] of holders)
      if (a === b && s !== a.at && s !== a.to && s !== a.next) holders.delete(s)
  }
  function settle(a, station) {
    a.at = station
    a.to = a.next = null
    a.phase = 'settled'
    a.walk = 0
    Object.assign(a, { x: station.x, y: station.y, z: station.z, yaw: station.yaw })
    holders.set(station, a)
    release(a)
  }
  function send(a, station, still) {
    if ((a.next ?? a.to ?? a.at) === station) return true
    const holder = holders.get(station)
    if (holder && holder !== a) return false
    if (still || !a.at) settle(a, station)
    else {
      a.next = station
      holders.set(station, a)
      release(a)
    }
    return true
  }
  function chair(station, yaw) {
    const i = indexOf(station)
    if (i < 0) return
    chairYaw[i] = yaw
    office.swivel(i, yaw)
  }
  function depart(a) {
    const from = a.at,
      exit = exitOf(from),
      goal = exitOf(a.to)
    a.path = nav.route(exit, goal)
    if (!a.path) return settle(a, a.to)
    a.phase = 'walk'
    a.speed = 0
  }
  // Give whoever walks ahead some room, above all on the stairs.
  function follows(a, crew) {
    const dx = Math.sin(a.yaw),
      dz = Math.cos(a.yaw)
    return crew.some((b) => {
      if (b === a || b.phase !== 'walk' || Math.abs(b.y - a.y) > 1.6) return false
      const x = b.x - a.x,
        z = b.z - a.z
      return Math.cos(b.yaw - a.yaw) > 0.6 && Math.hypot(x, z) < 1.7 && x * dx + z * dz > 0.25
    })
  }
  function step(a, dt, crew) {
    const x = a.x,
      z = a.z
    let walk = 0
    if (a.phase === 'settled' && a.next) {
      a.to = a.next
      a.next = null
      a.k = 0
      if (sits(a.at)) a.phase = a.at.out ? 'swivelOut' : 'rise'
      else depart(a)
    }
    if (a.phase === 'swivelOut' || a.phase === 'swivelIn') {
      const seat = a.phase === 'swivelOut' ? a.at : a.to
      a.k = Math.min(1, a.k + dt / 0.65)
      const k = a.phase === 'swivelOut' ? ease(a.k) : 1 - ease(a.k)
      a.yaw = seat.yaw + seat.out * k
      chair(seat, a.yaw)
      if (a.k >= 1) {
        a.k = 0
        if (a.phase === 'swivelOut') a.phase = 'rise'
        else {
          const to = a.to
          settle(a, to)
        }
      }
    } else if (a.phase === 'rise' || a.phase === 'lower') {
      const seat = a.phase === 'rise' ? a.at : a.to
      const exit = seat.out ? exitOf(seat) : { x: seat.x, z: seat.z + 0.9, yaw: seat.yaw }
      a.k = Math.min(1, a.k + dt / 0.7)
      const k = a.phase === 'rise' ? ease(a.k) : 1 - ease(a.k)
      a.x = mix(seat.x, exit.x, k)
      a.z = mix(seat.z, exit.z, k)
      walk = 0.55 * Math.sin(Math.PI * a.k)
      if (a.k >= 1) {
        a.k = 0
        if (a.phase === 'rise') depart(a)
        else if (seat.out) a.phase = 'swivelIn'
        else settle(a, seat)
      }
    } else if (a.phase === 'walk') {
      const [tx, tz, ty] = a.path[0]
      const heading = Math.atan2(tx - a.x, tz - a.z),
        off = wrap(heading - a.yaw)
      a.yaw += clamp(off, dt * 6.5)
      const left = Math.hypot(tx - a.x, tz - a.z)
      const last = a.path.length === 1
      const climbing = Math.abs(ty - a.y) > 0.01
      const aim =
        (climbing ? 0.7 : 1) *
        (a.hurry ? 1.6 : 1) *
        PACE *
        Math.max(0, Math.cos(off)) ** 2 *
        (last ? Math.min(1, 0.3 + left) : 1)
      a.speed += (aim - a.speed) * (1 - Math.exp(-dt * 8))
      const move = Math.min(left, a.speed * dt)
      if (left > 0.001) {
        a.x += ((tx - a.x) / left) * move
        a.z += ((tz - a.z) / left) * move
        a.y += ((ty - a.y) / left) * move
      }
      walk = Math.min(1, a.speed / 1.1)
      if (left - move < 0.04) {
        a.y = ty
        a.path.shift()
      }
      if (!a.path.length) a.phase = 'turn'
    } else if (a.phase === 'turn') {
      const exit = exitOf(a.to),
        off = wrap(exit.yaw - a.yaw)
      a.yaw += clamp(off, dt * 5)
      const i = indexOf(a.to)
      if (i >= 0) chair(a.to, chairYaw[i] + clamp(wrap(exit.yaw - chairYaw[i]), dt * 5))
      if (Math.abs(off) < 0.01 && (i < 0 || Math.abs(wrap(exit.yaw - chairYaw[i])) < 0.01)) {
        a.k = 0
        if (sits(a.to)) a.phase = 'lower'
        else {
          const to = a.to
          settle(a, to)
        }
      }
    }
    a.walk += (walk - a.walk) * (1 - Math.exp(-dt * 11))
    a.distance = Math.hypot(a.x - x, a.z - z)
    // Travel decides whether the stride plays, never the activity flag.
    if (a.distance < 1e-5) a.walk = a.walk < 0.05 ? 0 : a.walk * Math.exp(-dt * 14)
  }

  // Slacking follows the real status: anyone busy, waiting or paused stays put.
  const free = (a) => !a.p.busy && !a.p.asks && !a.p.paused && !a.leaving
  const guestOf = (crew, host) =>
    crew.find((b) => b.partner === host && b.phase === 'settled' && b.at.kind === 'pair')
  function visit(a, crew, hosts) {
    // One guest per island, whichever of its two desks they came for.
    const islandOf = (b) => plan.desks.indexOf(b.at) >> 1
    const taken = new Set(crew.filter((b) => b.partner?.at).map((b) => islandOf(b.partner)))
    const open = hosts.filter(
      (b) =>
        b !== a &&
        b.mesh &&
        b.phase === 'settled' &&
        !b.next &&
        !b.leaving &&
        b.at.kind === 'desk' &&
        !taken.has(islandOf(b)),
    )
    // Real work is worth looking at. So is somebody's high score.
    // From the usual angle a left-hand host hides less of the guest.
    const best = (list) => pick(list.filter((b) => b.at.yaw > 0).concat(list))
    const host = best(
      open.filter((b) => b.p.busy || GAMES.includes(b.mood?.channel)).concat(open.slice(0, 1)),
    )
    if (!host || !send(a, shoulderOf(host.at))) return false
    Object.assign(a, { until: Infinity, stay: 13 + Math.random() * 8, partner: host })
    return true
  }
  function wander(a, crew) {
    const roll = Math.random()
    if (roll < 0.34 && crew.filter((b) => b.partner).length < 3 && visit(a, crew, crew)) return true
    const spots = [plan.arcade, ...plan.coffee, ...plan.views, ...plan.views, ...plan.sofa]
    const target = pick(spots.filter((s) => !holders.has(s)))
    if (!target || !send(a, target)) return false
    const linger = { sofa: 14, arcade: 12, coffee: 8 }[target.kind] ?? 5
    Object.assign(a, { until: Infinity, stay: linger + Math.random() * 5, partner: null })
    return true
  }
  function outings(crew, t) {
    if (t < outing || crew.some((a) => a.party > t)) return
    outing = t + 2 + Math.random() * 2.5
    if (crew.filter((a) => a.phase !== 'settled' || a.next).length > 3) return
    const hosted = new Set(crew.map((b) => b.partner))
    const home = crew.filter(
      (a) =>
        a.mesh &&
        a.phase === 'settled' &&
        !a.next &&
        !a.leaving &&
        a.at === a.base &&
        !hosted.has(a) &&
        t > a.boss,
    )
    // A worker stands by its lead's screen now and then, then goes straight back.
    const workers = home.filter(
      (a) => a.p.busy && !a.p.asks && a.at.kind === 'desk' && t > (a.rest ?? 0),
    )
    for (const a of workers) {
      const lead = crew.find((b) => b.p.id === a.p.lead)
      if (!lead || Math.random() < 0.4 || !visit(a, crew, [lead])) continue
      Object.assign(a, { duty: true, rest: t + 50, trip: 0 })
      return
    }
    // Half of the idle crowd may be out. The rest keep their chairs warm.
    const idle = crew.filter(free),
      out = idle.filter((a) => a.at !== a.base || a.next)
    if (out.length >= Math.ceil(idle.length * 0.55)) return
    const a = pick(home.filter(free))
    if (a && wander(a, crew)) a.trip = 1 + Math.floor(Math.random() * 3)
  }

  // What an idle person has on screen, and the body language that goes with it.
  function mood(a, t, acts) {
    if (acts.lan > t && !GAMES.includes(a.mood?.channel))
      a.mood = { channel: pick(GAMES), pose: 'game', until: acts.lan }
    if (a.mood && t < a.mood.until) return a.mood
    const roll = Math.random(),
      channel = roll < 0.5 ? pick(GAMES) : roll < 0.9 ? pick(ODDITIES) : 'saver'
    const pose = GAMES.includes(channel)
      ? 'game'
      : pick(channel === 'saver' ? ['stretch', 'sip'] : ['relax', 'sip', 'mouse'])
    a.mood = { channel, pose, until: t + (channel === 'saver' ? 5 : 13 + Math.random() * 12) }
    return a.mood
  }
  function caught(a, t) {
    // Only somebody with something to hide reacts.
    if (!free(a) || (a.at === a.base && a.mood?.channel === 'saver')) return false
    Object.assign(a, { boss: t + 7, trip: 0, until: Math.min(a.until, t) })
    return true
  }

  // ---- Treats. Everybody at work gets theirs, one after another.
  const holding = (a, t) => a.gift && t > a.gift.from && t < a.gift.until
  function speak(a, t, kind, delay = 0, chance = 1, thanks = false) {
    if (Math.random() > chance) return
    // Neighbours never say the same thing twice in a row.
    const line = thanks ? lines[kind][0] : pick(lines[kind].filter((l) => !recent.includes(l)))
    recent = [line, ...recent].slice(0, 3)
    Object.assign(a, { say: line, sayFrom: t + delay, sayUntil: t + delay + 3.2 })
  }
  function treat(kind, crew, t, who) {
    const queue = crew
      .filter((a) => a.mesh && a.at && !a.leaving && (!who || a.p.id === who))
      .sort((a, b) => a.y - b.y || a.x - b.x)
    for (const [i, a] of queue.entries()) {
      if (kind === 'coffee' || kind === 'pizza') {
        const from = t + 0.9 + i * 0.16
        a.gift = { kind, from, until: from + 8 + Math.random() * 2, gone: t + 200 }
        speak(a, t, kind, 1.3 + i * 0.32, 1, i % 3 === 0)
      } else if (kind === 'confetti') {
        a.party = t + 9
        speak(a, t, kind, 1.4 + i * 0.3)
        // Out of the chair, properly. The stroll logic brings everyone back.
        if (a.phase === 'settled' && sits(a.at) && !a.next) {
          const exit = exitOf(a.at)
          if (a.at.kind === 'sofa') exit.z += 0.9
          if (send(a, { ...exit, kind: 'cheer', yaw: a.at.kind === 'sofa' ? 0 : exit.yaw }))
            Object.assign(a, { until: t + 9, partner: null, trip: 0, duty: false })
        }
      } else if (kind === 'whip') a.jolt = t + 0.35 + i * 0.13
      else if (kind === 'vinyl') speak(a, t, kind, 1.5 + i * 0.9, 0.7)
      else if (/^(christmas|cny|halloween|newyear)$/.test(kind))
        speak(a, t, kind, 0.4 + i * 0.4, 0.75, i === 0)
      else if (kind === 'boss' && caught(a, t)) speak(a, t, kind, 0.25 + Math.random() * 1.5, 0.8)
    }
    return queue
  }
  // The lash lands: up in the air, game off, then typing like never before.
  function crack(a, t) {
    a.jolt = -t
    a.rush = t + 9
    Object.assign(a, { boss: t + 9, trip: 0, until: Math.min(a.until, t), mood: null, party: 0 })
    if (a.gift) a.gift.until = Math.min(a.gift.until, t)
    speak(a, t, 'whip', 0.12)
  }
  // The cup or plate waiting on the desk, dropped in from above.
  function serve(a, t, here) {
    const g = a.gift
    if (g && t > g.gone) a.gift = null
    const drop = g ? t - g.from + 0.7 : -1
    const table = a.at.kind === 'table'
    for (const [i, kind] of ['coffee', 'pizza'].entries()) {
      const on =
        here >= 0 && g?.kind === kind && drop > 0 && !holding(a, t) && !(kind === 'pizza' && t > g.until)
      if (!on && !a.served) continue
      a.served ??= [takeaway, slice].map((make, k) => {
        const p = group(a.anchor)
        if (k) cylinder(p, 0, 0.01, 0.02, 0.24, 0.02, '#f4efe6', 0.2, 24)
        make(p, k ? 0.02 : 0)
        return bake(p)
      })
      const p = a.served[i]
      p.visible = on
      if (!on) continue
      const k = Math.min(1, drop / 0.45),
        bounce =
          drop < 0.45
            ? 1.5 * (1 - k * k)
            : 0.13 * Math.max(0, Math.sin((drop - 0.45) * 12)) * Math.exp((0.45 - drop) * 5)
      p.position.set(table ? -0.55 : -0.42, DESK + 0.005 + bounce, table ? 0.6 : 0.5)
    }
  }

  function pose(a, t, acts, crew) {
    const { p } = a,
      at = a.at,
      c = t + a.seed
    if (a.startled) return sits(at) && a.phase === 'settled' ? 'stretch' : 'cheer'
    if (a.phase !== 'settled')
      return ['swivelOut', 'swivelIn', 'lower'].includes(a.phase) ? 'relax' : 'stand'
    if (a.party > t) return sits(at) ? 'stretch' : c % 5 < 2.4 ? 'cheer' : 'clap'
    if (holding(a, t)) return sits(at) ? 'sip' : 'standSip'
    if ((at.kind === 'desk' || at.kind === 'table') && t < a.boss) return 'type'
    if (acts.wave > t && acts.who === p.id) return sits(at) ? 'raise' : 'cheer'
    if (at.kind === 'coffee') return c % 9 < 6 ? 'standSip' : 'talk'
    if (at.kind === 'pair') return c % 7.5 < 4 ? 'lean' : 'point'
    if (at.kind === 'arcade') return c % 9 > 7.8 ? 'cheer' : 'play'
    if (at.kind === 'rail') return c % 8 < 4 ? 'standSip' : 'stand'
    if (!sits(at)) return 'stand'
    if (guestOf(crew, a) && !p.paused)
      return !free(a) || a.mood?.pose !== 'game' ? (c % 9 < 7 ? 'type' : 'think') : 'game'
    if (p.asks) return c % 13 < 9.5 ? 'raise' : 'type'
    if (p.paused) return 'doze'
    if (at.kind === 'sofa') return c % 12 < 7 ? 'sip' : 'relax'
    if (p.busy) return c % 17 < 14 ? 'type' : 'think'
    const now = mood(a, t, acts)
    // Clearing a level deserves both hands in the air.
    return now.pose === 'game' && c % 11 > 9.9 ? 'stretch' : now.pose
  }

  function screen(a, t, crew) {
    const { p } = a,
      guest = guestOf(crew, a)
    if (p.paused) return 'off'
    if (guest && (!free(a) || !free(guest) || !GAMES.includes(a.mood?.channel))) return 'review'
    if (t < a.boss) return 'work'
    if (p.asks) return 'ask'
    if (p.busy) return ['work', 'terminal', 'chart', 'work'][Math.floor((t + a.seed) / 9) % 4]
    return a.at.kind === 'desk' ? (a.mood?.channel ?? 'saver') : 'saver'
  }

  function remark(a, t, channel) {
    if (a.phase !== 'settled') return a.hurry ? 'boss' : ''
    if (a.at.kind === 'pair') return 'pair'
    if (!free(a)) return channel === 'review' ? 'pair' : ''
    if (t < a.boss) return 'boss'
    if (a.at.kind !== 'desk') return a.at.kind
    return GAMES.includes(channel) ? 'game' : channel
  }

  function gaze(a, name, t, camera, crew) {
    if (a.phase !== 'settled') return 0
    const c = t + a.seed
    const towards = (b) => clamp(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw), 0.85)
    // Both look at the screen, with a glance at each other between remarks.
    if (a.at.kind === 'pair') return c % 7.5 > 6.4 ? towards(a.partner) : 0
    const guest = guestOf(crew, a)
    if (guest) return c % 8 > 6.6 ? towards(guest) : 0
    if (name === 'game' || name === 'play' || t < a.boss) return 0
    if (a.at.kind === 'window' || a.at.kind === 'rail') return 0.5 * Math.sin(c * 0.45)
    const mate = crew.find(
      (b) =>
        b !== a &&
        b.phase === 'settled' &&
        b.at.kind === a.at.kind &&
        b.y === a.y &&
        Math.hypot(b.x - a.x, b.z - a.z) < 4,
    )
    if (a.at.kind === 'coffee' && mate) return towards(mate)
    if (a.at.kind === 'table' && mate && c % 11 > 8) return towards(mate)
    const viewer = clamp(wrap(camera - a.yaw), 0.7)
    if (name === 'raise') return viewer * 0.9
    if (name === 'type') return c % 17 > 12 ? viewer * 0.5 : 0.05 * Math.sin(c * 0.9)
    if (name === 'mouse') return 0.12 * Math.sin(c * 0.7)
    return viewer * (0.55 + 0.35 * Math.sin(c * 0.5))
  }

  function update(crew, t, dt, acts, camera, still) {
    crew = crew.filter((a) => a.at)
    if (!still) outings(crew, t)
    const asking = new Set(),
      shown = new Map(),
      previews = []
    for (const a of crew) {
      if (!a.at) continue
      if (a.p.busy && !a.wasBusy) a.mood = null
      a.wasBusy = a.p.busy
      if (!a.p.busy) a.duty = false
      const away = a.phase === 'settled' && !a.next && !a.leaving && a.at !== a.base
      if (away && a.until === Infinity) a.until = t + a.stay
      // Work, a decision or the boss ends any stroll. So does the host leaving.
      const recall = a.p.asks || a.p.paused || t < a.boss || (a.p.busy && !a.duty)
      const alone =
        a.at.kind === 'pair' &&
        a.phase === 'settled' &&
        (a.partner?.at?.kind !== 'desk' || a.partner.dead)
      if (away && a.until && (t > a.until || (recall && t > a.party) || alone)) {
        const more = !still && !recall && free(a) && a.trip-- > 0 && wander(a, crew)
        if (!more && send(a, a.base, still)) Object.assign(a, { until: 0, partner: null, duty: false })
      }
      a.hurry = t < a.boss || (recall && a.phase !== 'settled')
      step(a, dt, crew)
      if (a.jolt > 0 && t >= a.jolt) crack(a, t)
      const airborne = a.jolt < 0 ? (t + a.jolt) / 0.62 : 1
      a.startled = airborne < 1
      const name = pose(a, t, acts, crew)
      a.groove +=
        ((acts.vinyl > t && a.phase === 'settled' ? 1 : 0) - a.groove) * (1 - Math.exp(-dt * 2.5))
      a.line = a.say && t > a.sayFrom && t < a.sayUntil ? a.say : ''
      const hop = a.party > t && !sits(a.at)
      a.look += (gaze(a, name, t, camera, crew) - a.look) * (1 - Math.exp(-dt * 4))
      a.anchor.position.set(a.x, floorY + a.y, a.z)
      a.anchor.rotation.y = a.yaw
      const upright = a.phase !== 'settled' ? !a.phase.startsWith('swivel') : !sits(a.at)
      a.state = a.walk > 0.05 ? 'walking' : upright ? 'standing' : 'seated'
      a.pose = name
      a.blob.visible = !!a.mesh && upright
      if (a.mesh) {
        a.grow = still ? 1 : Math.min(1, a.grow + dt * 2.6)
        const k = 1 - (1 - a.grow) ** 3
        a.mesh.body.scale.setScalar(Math.max(0.001, k))
        const nod = name === 'type' && t > a.boss && (t + a.seed) % 17 > 12 ? -0.1 : 0
        if (!a.away || a.grow < 1)
          a.mesh.tick(t + a.seed, dt, {
            pose: name,
            walk: a.walk,
            distance: a.distance,
            look: a.look,
            nod,
            hop,
            prop: holding(a, t) ? { coffee: 'cup', pizza: 'slice' }[a.gift.kind] : '',
            groove: a.groove,
            leap: a.startled ? 0.62 * Math.sin(Math.PI * airborne) : 0,
            rush: t < a.rush,
          })
        const drop = upright ? 0 : a.mesh.seatDrop
        a.height += (a.mesh.height - drop - a.height) * (dt ? 1 - Math.exp(-dt * 8) : 1)
      }
      const here = a.phase === 'settled' ? indexOf(a.at) : -1
      const channel = here >= 0 ? screen(a, t, crew) : ''
      if (channel) shown.set(here, channel)
      a.note = remark(a, t, channel)
      a.channel = channel
      const host = a.at.kind === 'pair' && a.phase === 'settled' ? a.partner?.at : a.at
      a.picture = host && peeking.has(indexOf(host)) && a.phase === 'settled' ? Math.sign(host.yaw) : 0
      if (
        a.mesh &&
        plan.desks[here] &&
        (channel === 'review' || GAMES.includes(channel) || ODDITIES.includes(channel))
      )
        previews.push([here, channel === 'review' ? 0 : GAMES.includes(channel) ? 1 : 2])
      if (a.mesh) serve(a, t, here)
      if (a.p.asks && here >= 0 && a.mesh) asking.add(here)
    }
    for (const a of crew) {
      const i = indexOf(a.base)
      if (a.base && i >= 0 && !shown.has(i) && plan.desks[i]) shown.set(i, 'saver')
    }
    guests.clear()
    for (const a of crew)
      if (a.partner && a.at?.kind === 'pair' && a.phase === 'settled') guests.add(indexOf(a.partner.at))
    // Two pictures at most, or the room turns into a video wall.
    previews.sort((a, b) => a[1] - b[1] || a[0] - b[0])
    // Desks 2n and 2n + 1 face each other, so an island shows one picture.
    const island = (i) => [...peeking].find((j) => j !== i && j >> 1 === i >> 1)
    for (const i of peeking) if (!previews.some((p) => p[0] === i)) peeking.delete(i)
    for (const [i, rank] of previews) {
      if (peeking.has(i)) continue
      const other = island(i)
      if (other !== undefined) {
        if (rank || previews.find((p) => p[0] === other)[1] === 0) continue
        peeking.delete(other)
      }
      if (peeking.size >= 2 && rank === 0)
        peeking.delete([...peeking].find((j) => previews.find((p) => p[0] === j)[1]))
      if (peeking.size < 2) peeking.add(i)
    }
    seats.forEach((s, i) => {
      office.beacon(i, asking.has(i))
      office.display(i, shown.get(i) ?? 'off')
      const held = holders.get(s)
      if (
        (!held ||
          (held.at !== s &&
            held.phase !== 'turn' &&
            held.phase !== 'lower' &&
            held.phase !== 'swivelIn') ||
          (held.at === s && held.phase === 'walk')) &&
        Math.abs(wrap(s.yaw - chairYaw[i])) > 0.001
      )
        chair(s, chairYaw[i] + clamp(wrap(s.yaw - chairYaw[i]), dt * 2.5))
    })
  }
  /** Hand the same people a freshly finished room. */
  function redress(next) {
    office = next
    seats.forEach((_, i) => office.swivel(i, chairYaw[i]))
  }
  return {
    redress,
    treat,
    settle,
    send,
    update,
    caught,
    peeking,
    guests,
    holders,
    leave: (a) => [...holders].forEach(([s, b]) => a === b && holders.delete(s)),
  }
}
