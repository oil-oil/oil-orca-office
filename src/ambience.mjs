// Dress a theme for the moment: light by the hour, planting by the season.
// Night themes stay at night whatever the clock says.
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export function mix(a, b, k) {
  const y = parts(b)
  return (
    '#' +
    parts(a)
      .map((v, i) =>
        Math.round(v + (y[i] - v) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
/** Blend two lights. Numbers, colours and directions all travel together. */
export function blend(a, b, k) {
  if (k <= 0) return a
  if (k >= 1) return b
  return Object.fromEntries(
    Object.entries(b).map(([key, v]) => {
      const u = a[key] ?? v
      if (Array.isArray(v)) return [key, v.map((n, i) => u[i] + (n - u[i]) * k)]
      return [key, typeof v === 'string' ? mix(u, v, k) : u + (v - u) * k]
    }),
  )
}

const airs = {
  spring: ['#f6e6ea', 0.3],
  summer: ['#dcefee', 0.25],
  autumn: ['#efd3a6', 0.35],
  winter: ['#dfe8f0', 0.55],
}
function lightAt(theme, phase, season) {
  const base = theme.light
  if (theme.dark) return { ...base, sun: [-12, 17, 9], fog: theme.world.fog, windows: 0.85 }
  const [air, amount] = airs[season]
  const fog = mix(theme.world.fog, air, amount)
  const cold = season === 'winter'
  if (phase === 'morning')
    return {
      ...base,
      sky: mix(base.sky, '#dcecff', 0.5),
      key: mix(base.key, '#fff6e4', 0.65),
      power: base.power * 0.86,
      hemi: base.hemi + 0.1,
      rim: mix(base.rim, '#d5e6ff', 0.4),
      exposure: base.exposure * (cold ? 0.92 : 1),
      sun: [-15, 11, 11],
      fog: mix(fog, '#f7f1e6', 0.35),
      windows: 0.14,
    }
  if (phase === 'dusk')
    return {
      ...base,
      sky: '#d9a9b4',
      ground: mix(base.ground, '#6b3f34', 0.5),
      hemi: 0.42,
      key: '#ff9148',
      power: 3.5,
      rim: '#a58bff',
      rimPower: 1.5,
      fill: 0.2,
      env: 0.17,
      exposure: 1,
      lamps: 36,
      glow: '#ffa552',
      pool: 0.46,
      ao: 1,
      sun: [-22, 7.6, 8],
      fog: mix(fog, '#e79a6c', 0.62),
      windows: 0.5,
    }
  if (phase === 'night')
    return {
      ...base,
      sky: '#6478b4',
      ground: '#2a2224',
      hemi: 0.36,
      key: '#86a2ee',
      power: cold ? 0.62 : 0.8,
      rim: '#7c98ff',
      rimPower: cold ? 0.8 : 1.1,
      fill: 0.16,
      env: 0.1,
      exposure: 1.08,
      lamps: 58,
      glow: '#ff9d42',
      pool: 0.6,
      ao: 1,
      sun: [-12, 17, 9],
      fog: cold ? '#222c44' : '#1a2138',
      windows: 0.85,
    }
  return {
    ...base,
    key: cold
      ? mix(base.key, '#ffe8cc', 0.5)
      : season === 'autumn'
        ? mix(base.key, '#ffc27a', 0.3)
        : base.key,
    sky: cold ? mix(base.sky, '#c9dcf5', 0.6) : base.sky,
    // Snow throws a lot of light back.
    exposure: base.exposure * (cold ? 0.88 : 1),
    sun: [-17, 15, 8],
    fog,
    windows: 0.12,
  }
}
export function lightFor(theme, { from, to, k, season }) {
  return blend(lightAt(theme, from, season), lightAt(theme, to, season), k)
}

const crowns = {
  spring: [
    ['#d97f9f', '#eba0b8', '#f5bccd', '#fcdbe4'],
    ['#7fa653', '#93b862', '#a8c973', '#c0da8a'],
    ['#e48fae', '#f2adc3', '#f8c8d6', '#fff0f3'],
  ],
  autumn: [
    ['#8a7a35', '#bf8a33', '#d8a23f', '#e8bc5c'],
    ['#8b3824', '#b2482a', '#cd5f36', '#dd7d45'],
    ['#6e7238', '#97863a', '#bd9640', '#d2ab4c'],
  ],
  winter: [
    ['#5b7264', '#93a89d', '#e3eaef', '#f7fafc'],
    ['#6f6358', '#a9aaa8', '#e6ecf1', '#fafcfd'],
    ['#4f6a5a', '#8aa297', '#dde6ec', '#f4f8fb'],
  ],
}
function planting(theme, season) {
  const g = theme.garden,
    // Night palettes carry their darkness in the paint itself.
    tone = (c) => (theme.dark ? mix(c, '#182336', 0.56) : c),
    tones = (list) => list.map(tone),
    soft = (list, c, k) => list.map((x) => mix(x, tone(c), k))
  if (season === 'summer') {
    const green = theme.id === 'loft' ? ['#3f6a34', '#4f7d3c', '#628f47', '#7aa556'] : g.crown
    return {
      ...g,
      crown: green,
      mix: [green, green.map((c) => mix(c, tone('#8fbf4d'), 0.18)), green],
      grass: soft(g.grass, '#6fa044', 0.42),
      hedge: soft(g.hedge, '#4f8a3d', 0.35),
    }
  }
  const mixed = crowns[season].map(tones)
  if (season === 'spring')
    return {
      ...g,
      second: g.tree === 'palm' ? 'leafy' : '',
      crown: g.tree === 'palm' ? g.crown : mixed[0],
      mix: mixed,
      grass: soft(g.grass, '#93bd5c', 0.55),
      hedge: soft(g.hedge, '#7fae55', 0.45),
      bloom: tones(['#ff9dbb', '#fff2a8', '#c9a4f0', '#ffffff']),
    }
  if (season === 'autumn')
    return {
      ...g,
      second: g.tree === 'palm' ? 'leafy' : '',
      crown: g.tree === 'palm' ? soft(g.crown, '#b59a45', 0.25) : mixed[0],
      mix: mixed,
      grass: soft(g.grass, '#a08f4c', 0.45),
      hedge: soft(g.hedge, '#8a7a3c', 0.4),
      bloom: tones(['#d8773f', '#f0b45c', '#a83f34']),
    }
  return {
    ...g,
    second: 'pine',
    crown: g.tree === 'palm' ? soft(g.crown, '#eef4f8', 0.4) : mixed[0],
    mix: mixed,
    pine: tones(['#2f5a47', '#3a6952', '#467a60']),
    snow: tone('#f3f7fb'),
    grass: tones(['#e3eaf1', '#edf2f7', '#d5dfe9']),
    stone: soft(g.stone, '#eef2f6', 0.45),
    wood: soft(g.wood, '#eef2f6', 0.18),
    hedge: tones(['#8fa69a', '#dfe8ee', '#b3c4bd', '#eef3f7']),
    bloom: tones(['#c23a34', '#f6f9fb', '#d95a4a']),
    reed: soft(g.reed, '#e8eef2', 0.4),
    water: tones(['#a5c4d6', '#f4fafd']),
  }
}
function surroundings(theme, garden, season) {
  const w = theme.world
  if (season !== 'winter') return w
  const snow = garden.snow,
    dust = (list, k) => list.map((c) => mix(c, snow, k))
  return {
    ...w,
    roof: dust(w.roof, 0.9),
    walk: dust(w.walk, 0.42),
    joint: mix(w.joint, snow, 0.25),
    kerb: mix(w.kerb, snow, 0.8),
    road: mix(w.road, snow, theme.dark ? 0.12 : 0.2),
  }
}

/** A complete finish for one moment, ready to build. */
export function dressed(theme, now) {
  const phase = theme.dark ? 'night' : now.phase
  const garden = planting(theme, now.season)
  return {
    ...theme,
    phase,
    season: now.season,
    festival: now.festival,
    year: now.year,
    dark: phase === 'night',
    evening: phase === 'night' || phase === 'dusk',
    sky:
      phase === 'night' ? 'night' : phase === 'dusk' ? 'dusk' : theme.sky === 'coast' ? 'coast' : 'day',
    light: lightFor(theme, now),
    garden,
    world: surroundings(theme, garden, now.season),
  }
}
