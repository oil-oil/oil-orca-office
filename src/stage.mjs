import * as T from '../assets/vendor/three.mjs'
import { office as build, TOP } from './room.mjs'
import { person, director } from './crew.mjs'
import { effects } from './fx.mjs'
import { weather } from './weather.mjs'
import { themeOf } from './themes.mjs'
import { dressed, blend } from './ambience.mjs'
import { floorPlan, navigator, assignDesks, gather, floorY, SHADOW_DEPTH } from './plan.mjs'

export function studioLights(scene, renderer) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.info.autoReset = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  const studio = new T.RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio, 0.035).texture
  studio.dispose()
  pmrem.dispose()
  const hemi = new T.HemisphereLight(0xfffaf2, 0xb6ccff, 0.76)
  scene.add(hemi)
  function sun(color, power, x, y, z) {
    const light = new T.DirectionalLight(color, power)
    scene.add(light)
    light.position.set(x, y, z)
    return light
  }
  const key = sun(0xffefdb, 1.97, -17, 15, 8),
    rim = sun(0xfff3ec, 1.11, 2, 8, -9),
    fill = sun(0xdce6ff, 0.54, 9, 3, 6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -20,
    right: 20,
    top: 19,
    bottom: -19,
    near: 0.5,
    far: 0.5 + SHADOW_DEPTH,
  })
  key.shadow.normalBias = 0.012
  key.shadow.bias = -0.00011
  key.shadow.radius = 4
  const light = ({
    sky,
    ground,
    hemi: soft,
    key: warm,
    power,
    rim: edge,
    rimPower,
    fill: side,
    env,
    exposure,
    sun: from = [-17, 15, 8],
  }) => {
    hemi.color.set(sky)
    hemi.groundColor.set(ground)
    hemi.intensity = soft
    key.color.set(warm)
    key.intensity = power
    rim.color.set(edge)
    rim.intensity = rimPower
    fill.intensity = side
    scene.environmentIntensity = env
    renderer.toneMappingExposure = exposure
    key.position.set(...from).setLength(41)
  }
  // Spend the shadow map on the room that is actually on screen.
  light.fit = (radius) => {
    Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius })
    key.shadow.camera.updateProjectionMatrix()
  }
  return light
}

export function stage(
  manifest,
  { hover, spotNames, remarks, lines, act, progress, moved: onMove, attend },
) {
  const canvas = document.querySelector('#art'),
    pins = document.querySelector('#pins'),
    surface = canvas.parentElement
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-16, 16, 9, -9, 0.1, 160)
  const illuminate = studioLights(scene, renderer)
  scene.fog = new T.Fog('#ffffff', 80, 130)
  const fx = effects(scene),
    sky = weather(scene)
  const acts = {},
    crew = new Map(),
    tmp = new T.Vector3(),
    pointers = new Map()
  let room,
    plan,
    crewDirector,
    desks = new Map(),
    people = [],
    spots = [],
    signature = '',
    t = 0,
    frame = 0,
    last = 0,
    rendered = 0,
    manual = matchMedia('(prefers-reduced-motion: reduce)').matches,
    w = 0,
    h = 0,
    visible = true,
    dirty = true,
    opened = false,
    theme = null,
    finish = '',
    light = null,
    target = null,
    lightAge = 1,
    lightFrom = null,
    slow = 0,
    ratio = 0,
    cap = 2,
    due = 0,
    timer = 0,
    mode = '',
    activeUntil = performance.now() + 4000,
    shadowAt = 0,
    motionUntil = 0,
    spotsAt = 0,
    highlight = '',
    highlightUntil = 0
  let fit = { scale: 30, x: 0, z: 0 },
    touched = false
  const view = { yaw: 0.3, pitch: 0.75, zoom: 1, x: 0, z: 0 },
    goal = { ...view }
  const axes = ({ yaw, pitch }) => ({
    right: [Math.cos(yaw), 0, -Math.sin(yaw)],
    up: [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)],
  })
  const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z

  // Scale and centre so the whole office is in view from this angle.
  function measure(v) {
    const { right, up } = axes(v),
      W = plan.width / 2,
      D = plan.depth / 2,
      // The outermost planting may run off the frame a little.
      X = W + plan.plot.side * 0.84,
      front = plan.plot.front * 0.86
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      top = -Infinity
    for (const [x, y, z] of [
      [-W, TOP, -D],
      [W, TOP, -D],
      [-W, TOP, plan.edge],
      [-X, -0.9, D + front],
      [X, -0.9, D + front],
      [X, 0, -D],
      [-X, 0, -D],
    ]) {
      const a = dot(right, x, y, z),
        c = dot(up, x, y, z)
      l = Math.min(l, a)
      r = Math.max(r, a)
      b = Math.min(b, c)
      top = Math.max(top, c)
    }
    const scale = Math.min((w - 24) / (r - l), (h - 64) / (top - b))
    const a = (l + r) / 2,
      g = ((b + top) / 2 + 26 / scale) / Math.sin(v.pitch)
    return {
      scale,
      x: a * Math.cos(v.yaw) - g * Math.sin(v.yaw),
      z: -a * Math.sin(v.yaw) - g * Math.cos(v.yaw),
    }
  }
  function overview() {
    touched = false
    goal.yaw = plan.narrow ? 0.08 : 0.2
    goal.pitch = plan.narrow ? 0.76 : 0.6
    goal.zoom = 1
    fit = measure(goal)
    goal.x = fit.x
    goal.z = fit.z
  }
  function limit() {
    goal.zoom = Math.max(0.75, Math.min(8, goal.zoom))
    goal.yaw = Math.max(-0.35, Math.min(1.45, goal.yaw))
    goal.pitch = Math.max(0.36, Math.min(1.3, goal.pitch))
    goal.x = Math.max(-plan.width / 2 - 2, Math.min(plan.width / 2 + 2, goal.x))
    goal.z = Math.max(-plan.depth / 2 - 10, Math.min(plan.depth / 2 + 2, goal.z))
  }
  function ground(px, py, v = goal) {
    const s = fit.scale * v.zoom,
      a = (px - w / 2) / s,
      b = (h / 2 - py) / s / Math.sin(v.pitch)
    return [
      v.x + a * Math.cos(v.yaw) - b * Math.sin(v.yaw),
      v.z - a * Math.sin(v.yaw) - b * Math.cos(v.yaw),
    ]
  }
  function aim(snap) {
    limit()
    if (snap || manual) Object.assign(view, goal)
    dirty = true
    schedule()
  }
  function glide(dt) {
    const k = 1 - Math.exp(-dt * 11)
    let moving = false
    for (const key in goal) {
      const d = goal[key] - view[key]
      if (Math.abs(d) < 0.0004) view[key] = goal[key]
      else {
        view[key] += d * k
        moving = true
      }
    }
    return moving
  }
  function place() {
    const { yaw, pitch, zoom, x, z } = view,
      s = fit.scale * zoom
    camera.position.set(
      x + Math.sin(yaw) * Math.cos(pitch) * 70,
      Math.sin(pitch) * 70,
      z + Math.cos(yaw) * Math.cos(pitch) * 70,
    )
    camera.lookAt(x, 0, z)
    Object.assign(camera, { left: -w / 2 / s, right: w / 2 / s, top: h / 2 / s, bottom: -h / 2 / s })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // Haze begins behind the house, wherever the camera has moved to.
    const deep = Math.max(
      ...[-1, 1].map(
        (k) =>
          k * (plan.width / 2) * -Math.sin(yaw) * Math.cos(pitch) +
          (plan.depth / 2) * Math.cos(yaw) * Math.cos(pitch),
      ),
    )
    const here = 70 + x * Math.sin(yaw) * Math.cos(pitch) + z * Math.cos(yaw) * Math.cos(pitch)
    scene.fog.near = here + deep + 5
    scene.fog.far = scene.fog.near + 46
  }
  const project = (x, y, z) => {
    tmp.set(x, y, z).project(camera)
    return [((1 + tmp.x) * w) / 2, ((1 - tmp.y) * h) / 2]
  }
  /** Names are HTML, so the picture can stay within a fixed budget of pixels. */
  function sharpen() {
    ratio = Math.max(1, Math.min(cap, Math.max(devicePixelRatio, 1.4), Math.sqrt(3.3e6 / (w * h))))
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
  }
  function layout() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return visibility()
    sharpen()
    if (!people.length && !plan) return
    arrange()
    if (touched) fit = measure({ yaw: goal.yaw, pitch: goal.pitch })
    else overview()
    aim(true)
    visibility()
  }

  // Names are pinned to the ground under each person. Nothing about typing,
  // breathing or the neighbours moves them. Only walking does.
  function label(now, dt) {
    const s = fit.scale * view.zoom,
      list = [...crew.values()].filter((a) => a.mesh && !a.leaving)
    pins.classList.toggle('far', s < 58)
    for (const a of list) {
      const [x, y] = project(a.x, floorY + a.y, a.z),
        kind = a.at?.kind,
        // The chair counts from the moment somebody is in it until they stand.
        seat = a.state === 'seated' ? (a.phase === 'swivelIn' ? a.to : a.at) : null
      const body = (a.mesh.height - (seat ? a.mesh.seatDrop : 0)) * s * Math.cos(view.pitch)
      a.sx = x
      // Nobody off the edge of the picture needs drawing or animating.
      const margin = 3 * s
      a.away = x < -margin || x > w + margin || y < -margin || y > h + margin * 1.5
      a.anchor.visible = !a.away
      a.foot = y
      a.sy = y - body
      // Touch the page only where something changed.
      const set = (key, value, apply) => {
        if (a.dom[key] !== value) apply((a.dom[key] = value))
      }
      const mark = (key, value) => set(key, value, () => (a.pin.dataset[key] = value))
      set(
        'move',
        'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)',
        (v) => (a.pin.style.transform = v),
      )
      set('tall', (body + 4).toFixed(0) + 'px', (v) => (a.face.style.height = v))
      set('wide', Math.max(26, 1.2 * s).toFixed(0) + 'px', (v) => (a.face.style.width = v))
      set('rise', (body + 6).toFixed(0) + 'px', (v) => (a.speech.style.bottom = v))
      set('size', s < 58, () => (a.nameWidth = a.name.offsetWidth))
      // Two fixed offsets by seat: outwards at the long table, where rows are
      // tight, and one line lower for the right-hand desk of a small island.
      const aside =
          seat?.kind === 'table' ? Math.sign(seat.x - plan.table.x) * (a.nameWidth / 2 + 0.5 * s) : 0,
        below = seat?.kind === 'desk' && seat.yaw < 0 && s < 34 ? 13 : 0
      const k = a.tag && dt ? 1 - Math.exp(-dt * 9) : 1
      a.tag ??= [0, 0]
      a.tag[0] += (aside - a.tag[0]) * k
      a.tag[1] += (below - a.tag[1]) * k
      const spot =
        'translate(calc(-50% + ' + a.tag[0].toFixed(1) + 'px),' + (a.tag[1] + 5).toFixed(1) + 'px)'
      if (a.spot !== spot) a.name.style.transform = a.spot = spot
      if (a.shownLine !== a.line) {
        a.shownLine = a.line
        a.pin.classList.toggle('talking', !!a.line)
        if (a.line) {
          a.speech.textContent = a.line
          stack(a, list)
        }
      }
      mark('state', a.state)
      mark('pose', a.pose)
      mark('side', (kind === 'pair' ? a.partner?.at : a.at)?.yaw < 0 ? 'right' : 'left')
      mark('screen', a.channel ?? '')
      mark('seat', kind ?? '')
      mark('at', a.x.toFixed(2) + ',' + a.z.toFixed(2) + ',' + a.y.toFixed(2))
    }
    if (now < spotsAt) return
    spotsAt = now + (dirty ? 0 : 200)
    for (const spot of spots) {
      const [x, y] = project(spot.x, spot.y, spot.z)
      const size = Math.max(24, s * 1.2)
      Object.assign(spot.pin.style, {
        width: size + 'px',
        height: size + 'px',
        transform: 'translate(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px)',
      })
    }
  }
  /** Choose a free height for a bubble once, when it appears. */
  function stack(a, list) {
    const width = a.speech.offsetWidth
    const clash = (b, lift) =>
      Math.abs(a.sx - b.sx) < (width + b.said.width) / 2 + 4 &&
      Math.abs(a.sy - lift - b.sy + b.said.lift) < 32
    let lift = 0
    while (lift < 96 && list.some((b) => b !== a && b.line && b.said && clash(b, lift))) lift += 8
    a.said = { width, lift }
    a.speech.style.marginBottom = lift + 'px'
  }

  /** Something nice for the team. Returns false while the room is still loading. */
  function perform(kind, who) {
    if (!crewDirector || !opened) return false
    const lasts = {
      coffee: 14,
      pizza: 14,
      confetti: 9,
      vinyl: 26,
      boss: 8,
      lan: 20,
      wave: 3.5,
      whip: 12,
      festive: 8,
    }[kind]
    if (!who || kind === 'wave') acts[kind] = t + lasts
    if (kind === 'pizza' && !who) acts.lunch = t + 90
    if (kind === 'boss' || (kind === 'whip' && !who)) acts.lan = 0
    if (kind === 'lan') acts.boss = 0
    if (kind === 'wave') acts.who = who
    const people = crewDirector.treat(
      kind === 'festive' ? theme.festival : kind,
      [...crew.values()],
      t,
      who,
    )
    if (kind === 'whip') for (const a of people) fx.strike(a, a.jolt)
    motionUntil = Math.max(motionUntil, t + lasts)
    schedule()
    return true
  }
  function makeSpot(spot) {
    const pin = document.createElement('button')
    pin.className = 'hot'
    pin.title = spotNames[spot.act]
    pin.setAttribute('aria-label', pin.title)
    pin.onclick = () => act(spot.act)
    pins.append(pin)
    return { ...spot, pin }
  }
  function paint(a, p) {
    a.p = p
    const key = JSON.stringify([
      p.name,
      p.agent,
      p.asks,
      p.busy,
      p.tool,
      p.canOpen,
      p.owner,
      p.paused,
      a.note,
    ])
    if (a.painted === key) return
    a.painted = key
    a.pin.className = 'pin ' + (p.asks ? 'ask' : p.busy ? 'busy' : '')
    const line = (a.name = document.createElement('span')),
      name = document.createElement('span')
    const title = p.kind === 'agent' && p.agent ? p.agent : p.name
    line.className = 'name'
    // The role is in the hover menu. Labels only need to tell people apart.
    name.textContent = title.replace(/\s*负责人(?=\s|$)/, '') || title
    line.append(document.createElement('i'), name)
    const status = p.asks
      ? remarks.asks
      : a.note === 'pair'
        ? remarks.pair
        : p.tool || (p.busy && p.owner ? '↳ ' + p.owner : (remarks[a.note] ?? ''))
    if (status) {
      const tip = document.createElement('b')
      const more = document.createElement('em')
      more.textContent = status
      tip.append(more, p.asks ? String(p.asks) : '')
      line.append(tip)
    }
    const face = (a.face = document.createElement('button'))
    face.className = 'face'
    face.dataset.name = p.name
    face.setAttribute('aria-label', p.name)
    face.setAttribute('aria-haspopup', 'true')
    face.onpointerenter = (e) => e.pointerType === 'mouse' && !pointers.size && hover(p.id)
    face.onpointerleave = () => hover('')
    face.onclick = () => {
      // A friendly wave, or a scramble for the boss key.
      if (!manual && crewDirector?.caught(a, t))
        Object.assign(a, { say: remarks.caught, sayFrom: t, sayUntil: t + 2.5 })
      else perform('wave', p.id)
      hover(p.id, true)
    }
    a.speech = document.createElement('span')
    a.speech.className = 'say'
    a.speech.textContent = a.line ?? ''
    a.pin.replaceChildren(line, a.speech, face)
    a.pin.classList.toggle('mark', highlight === p.id)
    a.pin.classList.toggle('talking', !!a.line)
    a.spot = ''
    a.dom = {}
  }

  // The plan only changes when the team outgrows it or the panel changes shape.
  function arrange() {
    const narrow = w < h * 1.12
    const want = floorPlan(people.length, narrow)
    const keep =
      plan && plan.narrow === narrow && plan.pairs >= want.pairs && plan.pairs <= want.pairs + 2
    if (!keep) {
      room?.dispose()
      plan = want
      room = build(scene, plan, theme)
      room.shine(light)
      sky.set(theme.season, plan, theme.dark)
      crewDirector = director(room, plan, navigator(plan), lines)
      mountSpots()
      illuminate.fit(Math.hypot(plan.width, plan.depth) / 2 + 2.4)
      desks = new Map([...desks].filter(([, i]) => i < plan.desks.length))
      for (const [id, a] of crew) {
        // The way out is gone with the old room, so anyone leaving has left.
        if (a.leaving) {
          a.dispose()
          crew.delete(id)
        } else Object.assign(a, { at: null, to: null, next: null, partner: null })
      }
      touched = false
    }
    desks = assignDesks(plan.desks, people, desks)
    const table = gather(people, plan.meeting.length)
    for (const p of people) {
      const a = crew.get(p.id)
      const spot = table.indexOf(p.id)
      const base = spot >= 0 ? plan.meeting[spot] : plan.desks[desks.get(p.id)]
      a.base = base
      if (!a.at) {
        // Newcomers use the door. Everybody else is already at work.
        if (opened && keep && !manual) {
          crewDirector.settle(a, { ...plan.door })
          crewDirector.send(a, base)
        } else if (!crewDirector.send(a, base, true)) crewDirector.settle(a, plan.desks[desks.get(p.id)])
        a.until = 0
      } else if (a.at !== base && !a.until) crewDirector.send(a, base, manual)
    }
    if (!keep) {
      renderer.shadowMap.needsUpdate = true
      overview()
      aim(true)
    }
    return keep
  }
  function ready() {
    const all = [...crew.values()].filter((a) => !a.leaving),
      count = all.filter((a) => a.mesh).length
    progress(count, all.length)
    if (count === all.length) opened = true
    if (opened) dirty = true
  }
  function show(list) {
    const ids = new Set(list.map((p) => p.id))
    const next = JSON.stringify([list.map((p) => [p.id, p.model.id, p.lead, p.busy])])
    for (const [id, a] of crew) {
      const p = list.find((q) => q.id === id)
      if (p && p.model.id === a.p.model.id) continue
      if (!p && opened && !manual && crewDirector && a.at && a.mesh && crew.size > 1 && !a.leaving) {
        // Leave through the door, then free the desk.
        a.leaving = true
        a.pin.remove()
        a.until = 0
        crew.delete(id)
        crew.set('gone-' + id, a)
        crewDirector.send(a, { ...plan.door })
        continue
      }
      if (a.leaving) continue
      const spot = a.at
      crewDirector?.leave(a)
      a.dispose()
      a.pin.remove()
      crew.delete(id)
      if (p) {
        const b = enter(p)
        if (spot) crewDirector?.settle(b, a.base ?? spot)
      }
    }
    people = list
    for (const id of desks.keys()) if (!ids.has(id)) desks.delete(id)
    for (const p of list) {
      const a = crew.get(p.id) ?? enter(p)
      paint(a, p)
    }
    if (signature !== next) {
      signature = next
      if (w && h) arrange()
    }
    ready()
    dirty = true
    schedule()
  }
  function enter(p) {
    const a = person(scene, manifest, p, () => {
      a.mesh.warm(light)
      a.pin.dataset.model = a.mesh.file || 'geometry'
      a.pin.hidden = false
      renderer.shadowMap.needsUpdate = true
      ready()
      schedule()
    })
    a.pin = document.createElement('div')
    a.pin.dataset.kind = p.kind
    a.pin.hidden = true
    pins.append(a.pin)
    crew.set(p.id, a)
    paint(a, p)
    return a
  }
  function mountSpots() {
    for (const s of spots) s.pin.remove()
    spots = room.spots.map(makeSpot)
    spotsAt = 0
  }
  function shine(next) {
    light = next
    illuminate(light)
    scene.background ??= new T.Color()
    scene.background.set(light.fog)
    scene.fog.color.set(light.fog)
    room?.shine(light)
    for (const a of crew.values()) a.mesh?.warm(light)
  }
  /** Dress the house for a theme and a moment. The house is only rebuilt when
   * something visible changes, and light always glides to its new level. */
  function dress(id, now) {
    const next = dressed(themeOf(id), now)
    const key = [next.id, next.phase, next.season, next.festival, next.year].join()
    if (key !== finish) {
      finish = key
      theme = next
      acts.festive = 0
      if (room) {
        room.dispose()
        room = build(scene, plan, theme)
        crewDirector.redress(room)
        mountSpots()
        sky.set(theme.season, plan, theme.dark)
      }
    } else if (JSON.stringify(target) === JSON.stringify(next.light)) return
    target = next.light
    if (!light || manual) {
      shine(target)
      lightAge = 1
    } else {
      lightFrom = light
      lightAge = 0
      shine(light)
    }
    renderer.shadowMap.needsUpdate = true
    dirty = true
    schedule()
  }
  // Three gears. Live runs at 60 frames while the window has focus or somebody
  // points at the room. Ambient keeps it company at 30. Hidden does nothing.
  const shown = () => visible && !document.hidden && w > 0 && h > 0
  const engaged = () => document.hasFocus() || performance.now() < activeUntil || motionUntil > t
  function gear() {
    const next = !shown() ? 'hidden' : engaged() ? 'live' : 'ambient'
    if (next === mode) return
    mode = canvas.dataset.mode = next
    attend(mode)
  }
  function halt() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    frame = timer = 0
  }
  function schedule() {
    if (frame || timer || !plan || !shown()) return
    if (!dirty && manual && motionUntil <= t) return
    if (mode === 'ambient')
      // Sleep through the frames in between instead of waking up to skip them.
      timer = setTimeout(
        () => {
          timer = 0
          frame = requestAnimationFrame(draw)
        },
        Math.max(0, due - performance.now() - 8),
      )
    else frame = requestAnimationFrame(draw)
  }
  /** Any sign of a person brings back full speed on the very next frame. */
  function wake() {
    activeUntil = performance.now() + 4000
    if (mode !== 'ambient') return
    gear()
    halt()
    due = 0
    schedule()
  }
  for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus'])
    addEventListener(type, wake, { passive: true, capture: true })
  function draw(now) {
    frame = 0
    if (!shown()) return
    gear()
    // A steady beat with some slack: vsync times wobble by a millisecond or two.
    const beat = mode === 'live' ? 1000 / 60 : 1000 / 30
    if (now < due - (mode === 'live' ? 4 : 9)) return schedule()
    due = now - due > beat ? now + beat : Math.min(due, now) + beat
    // Give up a little sharpness when the machine cannot keep up.
    slow = mode === 'live' && now - last > 30 && now - last < 300 ? slow + 1 : Math.max(0, slow - 2)
    if (slow > 90 && ratio > 1) {
      cap = Math.max(1, ratio - 0.3)
      slow = 0
      sharpen()
    }
    const real = Math.max(0, Math.min((now - last) / 1000, 0.067))
    last = now
    dirty = false
    const live = !manual || motionUntil > t,
      dt = live ? real : 0
    t += dt
    if (glide(real)) dirty = true
    if (highlight && now > highlightUntil) {
      crew.get(highlight)?.pin.classList.remove('mark')
      highlight = ''
    }
    place()
    room.cull(camera)
    if (lightAge < 1) {
      lightAge = Math.min(1, lightAge + real / 1.4)
      shine(blend(lightFrom, target, lightAge * lightAge * (3 - 2 * lightAge)))
      renderer.shadowMap.needsUpdate = true
      dirty = true
    }
    room.tick(t, acts, fit.scale * view.zoom * ratio, camera, mode !== 'live')
    sky.tick(t)
    fx.tick(t, acts, plan, room.turntable, camera)
    const all = [...crew.values()]
    crewDirector.update(all, t, dt, acts, view.yaw, manual)
    // From the side the right-hand monitors face the viewer. No picture needed.
    const facing = view.yaw > 0.6 && fit.scale * view.zoom > 58
    room.peek(
      new Set([...crewDirector.peeking].filter((i) => !facing || plan.desks[i].yaw > 0)),
      crewDirector.guests,
      camera,
      dt,
    )
    for (const a of all)
      if (a.noted !== a.note && !a.leaving) {
        a.noted = a.note
        paint(a, a.p)
      }
    for (const [id, a] of crew)
      if (a.leaving && a.phase === 'settled' && !a.next) {
        crewDirector.leave(a)
        a.dispose()
        crew.delete(id)
      }
    label(now, dt)
    const moving = all.some((a) => a.phase !== 'settled' || a.grow < 1)
    // Walkers need a shadow that keeps up. Seated people hardly change theirs.
    if (now > shadowAt) {
      shadowAt = now + (moving ? (mode === 'live' ? 60 : 125) : 1500)
      renderer.shadowMap.needsUpdate = true
    }
    renderer.info.reset()
    renderer.render(scene, camera)
    canvas.dataset.calls = String(renderer.info.render.calls)
    canvas.dataset.geometries = String(renderer.info.memory.geometries)
    canvas.dataset.textures = String(renderer.info.memory.textures)
    canvas.dataset.triangles = String(renderer.info.render.triangles)
    canvas.dataset.frames = String(++rendered)
    schedule()
  }
  function visibility() {
    gear()
    if (mode === 'hidden') halt()
    else {
      due = 0
      dirty = true
      schedule()
    }
  }
  document.addEventListener('visibilitychange', visibility)
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    visibility()
  }).observe(canvas)
  new ResizeObserver(layout).observe(canvas)

  function zoomAt(px, py, factor) {
    const before = ground(px, py)
    goal.zoom = Math.max(0.75, Math.min(8, goal.zoom * factor))
    const after = ground(px, py)
    goal.x += before[0] - after[0]
    goal.z += before[1] - after[1]
    touched = true
    onMove()
    aim()
  }
  /** Move the picture by this many pixels, right under the fingers. */
  function slide(dx, dy) {
    const a = ground(0, 0),
      b = ground(dx, dy)
    goal.x -= b[0] - a[0]
    goal.z -= b[1] - a[1]
    touched = true
    onMove()
    aim(true)
  }
  function magnify(amount) {
    if (amount === 0) {
      overview()
      aim()
    } else zoomAt(w / 2, h / 2, amount)
  }
  function focus(id) {
    const a = crew.get(id)
    if (!a) return false
    const from = a.next ?? a.to ?? a.at
    // Look from the side where faces, and any guest at the desk, are in the open.
    const desk = from.kind === 'pair' ? a.partner?.at : from
    if (goal.yaw < 0.6)
      goal.yaw = desk?.kind === 'desk' && desk.yaw < 0 ? -0.22 : plan.narrow ? 0.08 : 0.22
    goal.zoom = Math.max(1, Math.min(8, Math.min(w, h) / 8 / fit.scale))
    const lift = (from.y + 1.3) / Math.tan(goal.pitch)
    goal.x = from.x - Math.sin(goal.yaw) * lift
    goal.z = from.z - Math.cos(goal.yaw) * lift
    crew.get(highlight)?.pin.classList.remove('mark')
    highlight = id
    highlightUntil = performance.now() + 4500
    a.pin.classList.add('mark')
    touched = true
    aim()
    return true
  }
  // Two fingers on a trackpad slide the picture and a pinch zooms, as on a map. A
  // mouse wheel zooms. Chrome reports trackpads as exactly three wheel units per
  // pixel. Decide once per gesture, so its last slow steps cannot change meaning.
  let glided = -1e9,
    sliding = false
  surface.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!plan) return
      const r = canvas.getBoundingClientRect(),
        fine = e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.wheelDeltaY + 3 * e.deltaY) < 0.5)
      if (e.timeStamp - glided > 220) sliding = fine
      glided = e.timeStamp
      if (e.ctrlKey || e.metaKey || !sliding)
        zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)))
      else slide(-e.deltaX, -e.deltaY)
    },
    { passive: false },
  )

  // Drag to pan, right-drag or Shift-drag to turn, two fingers to do both.
  // Gestures may start on a character, so a click only counts without movement.
  // Fingertips are never quite still, so they get more slack than a mouse.
  let moved = 0,
    slack = 5
  surface.addEventListener('contextmenu', (e) => e.preventDefault())
  surface.addEventListener('pointerdown', (e) => {
    // The first finger down means no other is, even if one was never seen leaving.
    if (e.isPrimary) pointers.clear()
    if (!pointers.size) moved = 0
    slack = e.pointerType === 'touch' ? 12 : 5
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.shiftKey })
  })
  addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId)
    if (!p || !plan) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy))
    if (moved < slack) return
    surface.classList.add('dragging')
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const spread =
        Math.hypot(e.clientX - other.x, e.clientY - other.y) /
        Math.max(1, Math.hypot(p.x - other.x, p.y - other.y))
      const r = canvas.getBoundingClientRect()
      goal.yaw -=
        Math.atan2(e.clientY - other.y, e.clientX - other.x) -
          Math.atan2(p.y - other.y, p.x - other.x) || 0
      zoomAt((e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top, spread)
    } else if (p.turn) {
      goal.yaw -= dx * 0.005
      goal.pitch += dy * 0.004
    } else {
      slide(dx, dy)
    }
    p.x = e.clientX
    p.y = e.clientY
    touched = true
    onMove()
    aim(true)
  })
  for (const type of ['pointerup', 'pointercancel'])
    addEventListener(type, (e) => {
      pointers.delete(e.pointerId)
      if (!pointers.size) surface.classList.remove('dragging')
    })
  surface.addEventListener(
    'click',
    (e) => {
      if (moved < slack) return
      e.stopPropagation()
      e.preventDefault()
      moved = 0
    },
    true,
  )
  surface.addEventListener('dblclick', (e) => {
    if (!e.target.closest('.pin, .hot')) magnify(0)
  })
  /** Say everything again in another language. `remarks`, `lines` and `spotNames`
   * have already changed. */
  function relabel() {
    fx.relabel()
    if (room) mountSpots()
    for (const a of crew.values()) {
      Object.assign(a, { say: '', line: '', painted: '' })
      paint(a, a.p)
    }
    dirty = true
    schedule()
  }
  /** Give the graphics memory back now, not whenever the page is collected. */
  function close() {
    halt()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return {
    show,
    relabel,
    close,
    dress,
    magnify,
    focus,
    perform,
    /** Where to hang a menu for somebody, in window coordinates. */
    anchor(id) {
      const a = crew.get(id)
      if (!a?.mesh || a.sx === undefined) return null
      const r = canvas.getBoundingClientRect()
      return {
        x: r.left + a.sx,
        y: r.top + a.sy,
        foot: r.top + a.foot,
        half: 0.6 * fit.scale * view.zoom,
      }
    },
  }
}
