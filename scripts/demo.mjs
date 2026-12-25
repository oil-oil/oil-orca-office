// An invented team, and a browser page that shows it. Everything in assets/readme
// is filmed with this data, so no real workspace, project or bot name can slip in.
import { chromium } from 'playwright-core'
import { resolve, sep } from 'node:path'

const bot = (name, more = {}) => ({ kind: 'bot', name, agent: 'claude', group: 'Bot', ...more })
const agent = (name, task, owner, more = {}) => ({
  kind: 'agent',
  name: task,
  agent: name,
  group: 'acme-app',
  owner,
  busy: true,
  ...more,
})
export const team = [
  bot('Butler', { busy: true }),
  bot('Frontend', { busy: true, skin: 'builder' }),
  bot('Backend', { busy: true }),
  bot('Design', { busy: true }),
  bot('Docs'),
  bot('Growth'),
  bot('QA', { asks: 1 }),
  bot('DevOps', { busy: true }),
  bot('Research'),
  bot('Security', { busy: true }),
  bot('Release'),
  bot('Support'),
  agent('Claude', 'Checkout flow', 'Frontend'),
  agent('Codex', 'Unit tests', 'Frontend'),
  agent('Antigravity', 'Landing page', 'Design'),
  agent('Kimi', 'Translations', 'Docs'),
  agent('OpenCode', 'Query planner', 'Backend'),
  agent('Gemini', 'Release notes', 'Release'),
].map((p) => ({
  id: p.name.toLowerCase().replace(/\W/g, '-'),
  busy: false,
  asks: 0,
  tool: '',
  skin: '',
  canOpen: true,
  paused: false,
  recent: false,
  ...p,
  owner: p.owner?.toLowerCase() ?? '',
}))

const root = resolve('.'),
  base = 'https://office.test/'
export const launch = () =>
  chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-webgl', '--use-angle=metal'] })

/** Serve the repository from memory. Nothing else can be reached. */
export async function page(browser, { width, height, scale = 2, time }) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    offline: true,
    locale: 'en-US',
  })
  page.on('pageerror', (e) => console.error(e.stack))
  await page.route('**/*', (route) => {
    const path = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname.slice(1)))
    if (!route.request().url().startsWith(base) || !(path + sep).startsWith(root + sep))
      return route.abort()
    if (path === root) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    return route.fulfill({ path, ...(/\.mjs$/.test(path) ? { contentType: 'text/javascript' } : {}) })
  })
  if (time) await page.clock.install({ time })
  // The same dice every time, so a take can be repeated.
  await page.addInitScript(() => {
    let seed = 20
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  })
  await page.goto(base)
  return page
}

/** Open the real panel on the invented team. */
export async function office(browser, view, { theme = 'loft', scene = {}, people = team } = {}) {
  const p = await page(browser, { time: new Date(2026, 5, 10, 14), ...view })
  await p.addInitScript(
    (data) => {
      window.data = data
      window.orca = {
        locale: 'en',
        plugin: {
          request: async (name, input) => {
            if (name === 'office.take') return ''
            if (name === 'office.scene') Object.assign(data.scene, input)
            if (name === 'office.theme') data.theme = input.theme
            if (name === 'office.skin') data.people.find((p) => p.id === input.id).skin = input.skin
            return structuredClone(data)
          },
          on: (name, fn) => (window[name === 'office.changed' ? 'changed' : 'served'] = fn),
        },
      }
    },
    {
      people: structuredClone(people),
      busy: 0,
      asks: 0,
      partial: false,
      theme,
      scene: { time: 'day', season: 'summer', festival: 'off', ...scene },
    },
  )
  await p.goto(base + 'src/index.html')
  await p.waitForFunction(
    () =>
      document.querySelector('main:not(.loading)') &&
      document.querySelector('.pin') &&
      [...document.querySelectorAll('.pin')].every((p) => p.dataset.model),
  )
  return p
}
