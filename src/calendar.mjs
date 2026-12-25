// What time, season and holiday it is, from the local clock alone. Pure data.
export const TIMES = ['auto', 'day', 'dusk', 'night']
export const SEASONS = ['auto', 'spring', 'summer', 'autumn', 'winter']
export const FESTIVALS = ['auto', 'christmas', 'cny', 'halloween', 'off']
export const defaults = { time: 'auto', season: 'auto', festival: 'auto' }
const options = { time: TIMES, season: SEASONS, festival: FESTIVALS }

/** Keep valid choices only. Anything else falls back to automatic. */
export function tidy(prefs) {
  return Object.fromEntries(
    Object.entries(options).map(([k, list]) => [k, list.includes(prefs?.[k]) ? prefs[k] : 'auto']),
  )
}
export function valid(patch) {
  const entries = patch && typeof patch === 'object' ? Object.entries(patch) : []
  return (
    entries.length > 0 && entries.every(([k, v]) => Object.hasOwn(options, k) && options[k].includes(v))
  )
}

// Light holds for a while in each part of the day and drifts in between.
const day = [
  [0, 'night'],
  [5.5, 'night'],
  [7, 'morning'],
  [10.5, 'morning'],
  [13, 'afternoon'],
  [15.5, 'afternoon'],
  [17.2, 'dusk'],
  [18.6, 'dusk'],
  [19.8, 'night'],
  [24, 'night'],
]
export function daylight(date) {
  const hour = date.getHours() + date.getMinutes() / 60
  const i = day.findIndex(([h]) => hour < h)
  const [[h0, from], [h1, to]] = [day[i - 1], day[i]]
  const k = from === to ? 0 : (hour - h0) / (h1 - h0)
  return { from, to, k, phase: k < 0.5 ? from : to }
}
export function seasonOf(date) {
  return ['winter', 'spring', 'summer', 'autumn'][Math.floor(((date.getMonth() + 1) % 12) / 3)]
}

// The 28th of the last lunar month to the 15th of the first, as MMDD.
const lunar = {
  2025: [127, 212],
  2026: [215, 303],
  2027: [204, 220],
  2028: [124, 209],
  2029: [211, 227],
  2030: [131, 217],
  2031: [121, 206],
  2032: [209, 225],
  2033: [128, 214],
  2034: [216, 305],
  2035: [205, 222],
}
export function festivalOf(date) {
  const md = (date.getMonth() + 1) * 100 + date.getDate()
  if (md >= 1220 && md <= 1226) return 'christmas'
  if (md >= 1231 || md <= 103) return 'newyear'
  if (md >= 1028 && md <= 1101) return 'halloween'
  const [from, to] = lunar[date.getFullYear()] ?? []
  return md >= from && md <= to ? 'cny' : ''
}

/** Manual choices win over the clock, each on its own. */
export function moment(prefs, date = new Date()) {
  const { time, season, festival } = tidy(prefs)
  const fixed = { day: 'afternoon', dusk: 'dusk', night: 'night' }[time]
  return {
    ...(fixed ? { from: fixed, to: fixed, k: 0, phase: fixed } : daylight(date)),
    season: season === 'auto' ? seasonOf(date) : season,
    festival: festival === 'auto' ? festivalOf(date) : festival === 'off' ? '' : festival,
    // The number on the balloons: the year being welcomed.
    year: date.getFullYear() + (date.getMonth() === 11 ? 1 : 0),
  }
}
