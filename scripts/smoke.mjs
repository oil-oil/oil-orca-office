// Replay a local CLI snapshot through exactly the same projection as the worker.
// Fulfil plugin URLs in memory. No web server, external requests or persisted CLI data.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { strict as assert } from 'node:assert'
import { team as actors } from './demo.mjs'
const compiled = await build({
  stdin: {
    contents:
      "export * from './src/office.ts';export * from './src/bots.ts';export * from './src/registry.mjs'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
})
const { run, treeId, project, discover, Activity, onSite } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64')
)
const [{ worktrees }, team] = await Promise.all([run('worktree', 'ps', '--limit', '500'), discover()])
const agents = new Map(),
  tools = new Activity()
const spaces = worktrees.map((w) => {
  const id = treeId(w)
  agents.set(
    id,
    (w.agents || []).map((a) => {
      if (a.toolName && a.state === 'working')
        tools.change({ workspaceId: id, agent: a.agentType, tool: a.toolName }, true)
      return {
        title: a.displayName || a.conversationName,
        agent: a.agentType,
        task: a.taskTitle ? { title: a.taskTitle } : null,
        state: a.state,
        stateStartedAt: a.stateStartedAt,
        sessionId: a.orcaSessionId,
        terminalId: a.terminalId ?? null,
      }
    }),
  )
  return {
    id,
    name: w.displayName,
    kind: w.botHome ? 'folder' : 'worktree',
    project: w.repo,
    path: w.path,
    status: { state: w.status },
  }
})
const { snapshot } = project(spaces, [], agents, team, tools, {})
console.log({
  workspaces: spaces.length,
  bots: team.bots.length,
  people: snapshot.people.length,
  busy: snapshot.busy,
  asks: snapshot.asks,
  workers: snapshot.people.filter((x) => x.owner && x.busy).length,
})
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
const root = resolve('.'),
  base = 'https://office.test/',
  errors = [],
  external = []
const csp =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
mkdirSync('.orca/shots', { recursive: true })
const site = onSite(snapshot.people)
const overviewKey = (page) => page.keyboard.press('0')
const give = async (page, n) => {
  await page.locator('#treats').click()
  await page.locator('.treat').nth(n).click()
}
const wear = async (page, n) => {
  await page.locator('#theme').click()
  await page.locator('.finish').nth(n).click()
  await page.locator('#theme').click()
}
// Christmas Eve at eight, unless a check asks for another moment: snow, lights and
// decorations are the heaviest scene there is.
const eve = new Date(2026, 11, 24, 20)
async function open(
  width,
  height,
  data = snapshot,
  path = 'src/index.html',
  when = eve,
  locale = 'zh-CN',
) {
  const page = await browser.newPage({ viewport: { width, height }, offline: true, locale })
  await page.clock.setFixedTime(when)
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300))
  })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.stack?.slice(0, 400))
  })
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (!url.startsWith(base)) {
      external.push(url)
      return route.abort()
    }
    const path = resolve(root, url.slice(base.length))
    if (!path.startsWith(root + sep)) return route.abort()
    return route.fulfill({
      path,
      headers: { 'content-security-policy': csp },
      ...(/\.mjs$/.test(path) ? { contentType: 'text/javascript' } : {}),
    })
  })
  await page.addInitScript(
    ([data, locale]) => {
      window.data = data
      window.orca = {
        locale,
        plugin: {
          request: async (name, input) => {
            if (name === 'office.take') {
              const kind = window.order ?? ''
              window.order = ''
              return kind
            }
            if (name === 'office.wide') return (window.widened = true)
            if (name === 'office.lang') data.lang = input.lang
            if (name === 'office.scene') Object.assign((data.scene ??= {}), input)
            if (name === 'office.theme') data.theme = input.theme
            if (name === 'office.skin') data.people.find((p) => p.id === input.id).skin = input.skin
            return structuredClone(data)
          },
          on: (name, fn) => (window[name === 'office.changed' ? 'changed' : 'served'] = fn),
        },
      }
    },
    [structuredClone(data), locale],
  )
  await page.goto(base + path)
  return page
}
const arrived = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector('main:not(.loading)') &&
      document.querySelector('.pin') &&
      [...document.querySelectorAll('.pin')].every((p) => p.dataset.model),
    null,
    { timeout: 12000 },
  )
// Follow everybody for a while. A stride without ground covered is a failure.
const watch = (page, ms) =>
  page.evaluate(async (ms) => {
    const start = performance.now(),
      canvas = document.querySelector('#art'),
      n = Number(canvas.dataset.frames)
    const calls = [],
      states = {},
      trail = new Map()
    let marching = 0
    while (performance.now() - start < ms) {
      await new Promise(requestAnimationFrame)
      calls.push(Number(canvas.dataset.calls))
      for (const pin of document.querySelectorAll('.pin')) {
        const { state, at } = pin.dataset
        states[state] = (states[state] ?? 0) + 1
        const was = trail.get(pin)
        if (!was || was.at !== at || state !== 'walking')
          trail.set(pin, { at, since: performance.now() })
        else if (performance.now() - was.since > 400) marching++
      }
    }
    return {
      fps: Math.round((1000 * (Number(canvas.dataset.frames) - n)) / (performance.now() - start)),
      drawCalls: [Math.min(...calls), Math.max(...calls)],
      triangles: Number(canvas.dataset.triangles),
      states,
      marching,
    }
  }, ms)

async function overview(width) {
  const page = await open(width, 900)
  const start = Date.now()
  await arrived(page)
  const loaded = Date.now() - start
  await page.waitForTimeout(900)
  await page.screenshot({ path: '.orca/shots/office-' + width + 'x900.png' })
  const live = await watch(page, 2500)
  const details = await page.evaluate(() => {
    const pins = [...document.querySelectorAll('.pin')],
      { width, height } = document.querySelector('#art').getBoundingClientRect()
    const bots = pins.filter((p) => p.dataset.kind === 'bot').map((p) => p.dataset.model)
    const top = document.querySelector('#art').getBoundingClientRect().top
    return {
      people: pins.length,
      geometry: pins.filter((p) => p.dataset.model === 'geometry').length,
      bots: bots.length,
      distinctBots: new Set(bots).size,
      // Every name is on screen, and none sits on another name or a face.
      ...(() => {
        const rects = pins.map((p) => p.querySelector('.name').getBoundingClientRect())
        const faces = pins.map((p) => {
          const r = p.querySelector('.face').getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.top + r.height * 0.45 }
        })
        const shared = (a, b) =>
          Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
          Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        const area = (r) => r.width * r.height
        return {
          names: rects.filter((r) => r.width > 8 && r.left >= 0 && r.right <= innerWidth).length,
          stacked: rects.filter((r, i) => rects.some((q, j) => j < i && shared(r, q) > area(r) * 0.25))
            .length,
          onFaces: rects.filter((r) => faces.some((f) => shared(r, f) > area(r) * 0.4)).length,
        }
      })(),
      outside: pins.filter((p) => {
        const r = p.getBoundingClientRect()
        return r.x < 0 || r.x > width || r.y < top || r.y > top + height
      }).length,
      clutter: document.querySelectorAll('#zones, #bar, #status, #live, #view, footer').length,
    }
  })
  console.log(width, { loaded, ...live, ...details })
  assert.equal(details.people, site.length)
  assert.equal(details.bots, team.bots.length)
  if (team.bots.length <= 25) assert.equal(details.distinctBots, details.bots)
  assert.equal(details.geometry + details.outside + details.clutter + live.marching, 0)
  assert.ok(live.fps >= 24)
  assert.ok(live.drawCalls[1] < 100, 'Too many draw calls')
  assert.equal(details.names, site.length)
  assert.ok(details.stacked <= 2 && details.onFaces <= (width > 700 ? 2 : 4))
  // Pinned means pinned: a seated person's name does not move by a pixel.
  const drift = await page.evaluate(async () => {
    const seen = new Map(),
      start = performance.now()
    let worst = 0
    while (performance.now() - start < 3000) {
      await new Promise(requestAnimationFrame)
      for (const pin of document.querySelectorAll('.pin')) {
        const { x, y } = pin.querySelector('.name').getBoundingClientRect()
        const key = pin.dataset.at + pin.dataset.state + pin.dataset.seat
        const was = seen.get(pin)
        if (pin.dataset.state !== 'seated' || was?.key !== key)
          seen.set(pin, { key, x, y, at: performance.now() })
        // Allow the short glide right after sitting down.
        else if (performance.now() - was.at < 700) Object.assign(was, { x, y })
        else worst = Math.max(worst, Math.abs(x - was.x), Math.abs(y - was.y))
      }
    }
    return worst
  })
  console.log('Name drift', drift + ' px')
  assert.ok(drift < 0.5)
  // The sidebar throws the page away when it closes. Opening it again starts from nothing.
  const again = []
  for (let i = 0; i < 4; i++) {
    const from = Date.now()
    await page.goto(base + 'src/index.html', { waitUntil: 'commit' })
    await page.waitForFunction(() => document.querySelector('header button svg'))
    const controls = Date.now() - from
    await arrived(page)
    again.push([controls, Date.now() - from])
  }
  console.log('Reopened, ms to controls and to everybody seated', again)
  assert.ok(again.every(([, all]) => all < 2500))
  await page.close()
}

async function interactions() {
  const page = await open(1440, 900)
  await arrived(page)
  // Zoom in on the team at the long table, or on the busiest person without one.
  const member = await page.evaluate(
    () =>
      document.querySelector('.pin[data-seat=table] .face')?.dataset.name ??
      document.querySelector('.busy .face')?.dataset.name ??
      '',
  )
  await page.locator('#roster').click()
  await page.locator('#search').fill(member)
  await page.locator('.person .row').first().click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1600)
  await page.screenshot({ path: '.orca/shots/seated-collab-closeup.png' })
  await overviewKey(page)
  // Finishing a job sends its worker on a real walk back to the desk.
  const walkers = await page.evaluate(() => {
    const jobs = window.data.people.filter((p) => p.owner && p.busy)
    for (const p of jobs) Object.assign(p, { busy: false, recent: true })
    window.changed()
    return jobs.length
  })
  const walk = await watch(page, 9000)
  console.log('Table to desk', walkers, walk.states, walk.fps + ' FPS')
  assert.equal(walk.marching, 0)
  if (walkers > 1) assert.ok(walk.states.walking > 60)

  // Refinishing the house keeps everybody exactly where they are.
  const where = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll('.pin')]
          .filter((p) => p.dataset.state === 'seated')
          .map((p) => p.title + p.dataset.at).length,
    )
  const before = await where()
  for (const n of [1, 3, 2, 0]) {
    await wear(page, n)
    await page.waitForTimeout(250)
  }
  assert.equal(await page.evaluate(() => window.data.theme), 'loft')
  assert.ok(Math.abs((await where()) - before) <= 4)
  // Resting on somebody opens their menu. It survives the trip up to it, and
  // clicking a person never leaves the room.
  const spotOf = (n) =>
    page.evaluate((n) => {
      const clear = [...document.querySelectorAll('.pin[data-state=seated] .face')].filter((f) => {
        const r = f.getBoundingClientRect()
        const x = r.x + r.width / 2,
          y = r.y + r.height * 0.3
        return r.y > 230 && r.x > 330 && r.x < 820 && document.elementFromPoint(x, y) === f
      })
      const r = clear[n % clear.length].getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height * 0.3]
    }, n)
  const menuOpen = () => page.locator('#quick').getAttribute('data-open')
  await page.mouse.move(700, 880)
  await page.mouse.move(...(await spotOf(0)), { steps: 3 })
  await page.waitForTimeout(550)
  assert.equal(await menuOpen(), 'true')
  assert.equal(await page.locator('.acts button').count(), 4)
  const target = await page.locator('.acts button').nth(1).boundingBox()
  await page.mouse.move(target.x + 20, target.y + 20, { steps: 14 })
  await page.waitForTimeout(500)
  assert.equal(await menuOpen(), 'true')
  await page.mouse.click(target.x + 20, target.y + 20)
  await page.waitForTimeout(500)
  assert.equal(await menuOpen(), 'false')
  assert.equal(await page.locator('#card').getAttribute('data-open'), 'true')
  assert.equal(await page.locator('select, dialog').count(), 0)
  assert.equal(await page.locator('.skin').count(), 32)
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.skin img')].every((i) => i.naturalWidth === 192),
  )
  const box = await page.locator('#card').boundingBox()
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900)
  await page.mouse.move(...(await spotOf(2)), { steps: 3 })
  await page.waitForTimeout(700)
  assert.equal(await menuOpen(), 'true')
  await page.screenshot({ path: '.orca/shots/hover-menu-and-skin.png' })
  await page.mouse.move(700, 880)
  await page.waitForTimeout(650)
  assert.equal(await menuOpen(), 'false')
  await page.locator('.skin[data-skin=gemini]').click()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.pin[data-kind=bot]')].some(
      (p) => p.dataset.model === 'workers/worker-gemini.glb',
    ),
  )
  await arrived(page)
  await page.keyboard.press('Escape')
  await page.locator('#roster').click()
  for (const tab of [1, 2, 0]) await page.locator('#filters button').nth(tab).click()
  assert.equal(await page.locator('.person').count(), site.length)
  await page.locator('#search').fill('zzzz-nobody')
  assert.equal(await page.locator('.person').count(), 0)
  await page.keyboard.press('Escape')
  await overviewKey(page)
  await page.mouse.move(700, 700)
  await page.mouse.wheel(0, -500)
  await page.mouse.down()
  await page.mouse.move(600, 640, { steps: 4 })
  await page.mouse.up()
  assert.equal(await menuOpen(), 'false')

  // Trackpad: two fingers slide the picture, a pinch zooms. A wheel still zooms.
  const gesture = (init, wheelDeltaY) =>
    page.evaluate(
      async ([init, wheelDeltaY]) => {
        await new Promise((done) => setTimeout(done, 700))
        const pins = () =>
          [...document.querySelectorAll('.pin[data-state=seated]')].map((p) => {
            const r = p.querySelector('.name').getBoundingClientRect()
            return [p.dataset.at, r.x + r.width / 2, r.y]
          })
        const before = new Map(pins().map(([at, x, y]) => [at, [x, y]]))
        const e = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: 720,
          clientY: 450,
          ...init,
        })
        Object.defineProperty(e, 'wheelDeltaY', { value: wheelDeltaY })
        document.querySelector('#art').dispatchEvent(e)
        await new Promise((done) => setTimeout(done, 700))
        const moves = pins().flatMap(([at, x, y]) =>
          before.has(at) ? [[Math.round(x - before.get(at)[0]), Math.round(y - before.get(at)[1])]] : [],
        )
        return { x: moves.map((m) => m[0]), y: moves.map((m) => m[1]) }
      },
      [init, wheelDeltaY],
    )
  const near = (list, value) => list.length > 3 && list.every((v) => Math.abs(v - value) <= 2)
  const slid = await gesture({ deltaX: 60, deltaY: 40 }, -120)
  assert.ok(near(slid.x, -60) && near(slid.y, -40))
  const down = await gesture({ deltaX: 0, deltaY: -40 }, 120)
  assert.ok(near(down.x, 0) && near(down.y, 40))
  const spread = (m) => Math.max(...m.x) - Math.min(...m.x)
  assert.ok(spread(await gesture({ deltaY: -20, ctrlKey: true }, 60)) > 40)
  assert.ok(spread(await gesture({ deltaY: 100 }, -120)) > 40)
  console.log('Trackpad pans, pinch and wheel zoom')

  // Without focus the room idles along at half speed. One twitch of the pointer
  // brings it back.
  const pace = (ms) =>
    page.evaluate(async (ms) => {
      const art = document.querySelector('#art'),
        n = +art.dataset.frames
      await new Promise((done) => setTimeout(done, ms))
      return { mode: art.dataset.mode, fps: ((+art.dataset.frames - n) * 1000) / ms }
    }, ms)
  await page.evaluate(() => {
    document.hasFocus = () => false
  })
  await page.waitForTimeout(4600)
  const calm = await pace(2000)
  await page.mouse.move(610, 640)
  const woken = await pace(1000)
  console.log('Ambient and back', calm, woken)
  assert.ok(calm.mode === 'ambient' && calm.fps > 18 && calm.fps < 33)
  assert.ok(woken.mode === 'live' && woken.fps > calm.fps)
  await page.evaluate(() => delete document.hasFocus)

  const frames = () => page.locator('#art').getAttribute('data-frames')
  await page.evaluate(() => (document.querySelector('main').style.display = 'none'))
  await page.waitForTimeout(300)
  const hidden = await frames()
  // Not a frame, not a callback, not a request, however busy the worker is.
  const quiet = await page.evaluate(async () => {
    let raf = 0,
      asked = 0
    const [real, request] = [window.requestAnimationFrame, window.orca.plugin.request]
    window.requestAnimationFrame = (f) => (raf++, real(f))
    window.orca.plugin.request = (...a) => (asked++, request(...a))
    const noise = setInterval(() => window.changed(), 100)
    await new Promise((done) => setTimeout(done, 3000))
    clearInterval(noise)
    window.requestAnimationFrame = real
    window.orca.plugin.request = request
    return { raf, asked }
  })
  console.log('Hidden for 3 s', quiet)
  assert.deepEqual(quiet, { raf: 0, asked: 0 })
  assert.equal(await frames(), hidden)
  await page.evaluate(() => (document.querySelector('main').style.display = ''))
  await page.waitForTimeout(400)
  assert.notEqual(await frames(), hidden)
  console.log('Skins, roster, camera, night, hidden stage OK')
  await page.close()
}

// Call three agents to an upstairs lead. The whole team meets at the long
// table on the ground floor, so everybody has to use the stairs.
async function stairs() {
  const data = structuredClone(snapshot)
  for (const p of data.people) if (p.kind === 'bot') Object.assign(p, { asks: 0, busy: false })
  const crew = data.people.filter((p) => p.kind === 'agent').slice(0, 3)
  data.people = data.people.filter((p) => p.kind === 'bot' || crew.includes(p))
  for (const p of crew) Object.assign(p, { busy: true, asks: 0, owner: '' })
  const page = await open(1440, 900, data)
  await arrived(page)
  await page.waitForTimeout(400)
  const called = await page.evaluate(
    (ids) => {
      const high = [...document.querySelectorAll('.pin[data-kind=bot]')].find(
        (p) => +p.dataset.at.split(',')[2] > 1,
      )
      if (!high) return false
      const name = high.querySelector('.face').dataset.name
      const lead = window.data.people.find((p) => p.name === name)
      const r = document.querySelector('#art').getBoundingClientRect()
      for (let i = 0; i < 5; i++)
        document.querySelector('#art').dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: -80,
            clientX: r.width * 0.47,
            clientY: r.top + r.height * 0.42,
            bubbles: true,
            cancelable: true,
          }),
        )
      for (const p of window.data.people) if (ids.includes(p.id)) p.owner = lead.id
      window.changed()
      return true
    },
    crew.map((p) => p.id),
  )
  if (!called || crew.length < 2) return console.log('No upstairs team to call, stairs skipped')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.pin')].filter((p) => {
        const y = +p.dataset.at.split(',')[2]
        return p.dataset.state === 'walking' && y > 1 && y < 3.6
      }).length > 0,
    null,
    { timeout: 15000 },
  )
  await page.screenshot({ path: '.orca/shots/stairs-closeup.png' })
  const live = await watch(page, 3000)
  console.log('Stairs', live.states)
  assert.equal(live.marching, 0)
  await overviewKey(page)
  await wear(page, 2)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '.orca/shots/theme-midnight.png' })
  await page.close()
}

// Slacking: a LAN party, the boss key, a real task, then two people at one screen.
const playing = /^(pacman|snake|tetris)$/
async function locate(page, name) {
  await page.locator('#roster').click()
  await page.locator('#search').fill(name)
  await page.locator('.person .row').first().click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1300)
}
async function mischief() {
  const data = structuredClone(snapshot)
  // Guarantee a few people with nothing to do, whatever the real day looks like.
  const spare = data.people.filter((p) => p.kind === 'bot').slice(0, 5)
  for (const p of spare) Object.assign(p, { busy: false, asks: 0, paused: false, tool: '' })
  const page = await open(1440, 900, data)
  await arrived(page)
  const party = () => page.evaluate(() => document.querySelectorAll('.hot')[3].click())
  const screens = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.pin')].map((p) => ({
        name: p.querySelector('.face').dataset.name,
        channel: p.dataset.screen,
        seat: p.dataset.seat,
        engaged: p.matches('.busy, .ask'),
      })),
    )
  await party()
  await page.waitForTimeout(700)
  const players = (await screens()).filter((p) => playing.test(p.channel))
  console.log('LAN party', players.length)
  assert.ok(players.length >= 2 && players.every((p) => !p.engaged))
  await locate(page, players[0].name)
  await page.screenshot({ path: '.orca/shots/easter-gaming-closeup.png' })
  // The boss key works before the details open.
  const name = players[0].name
  await page.evaluate(
    (name) => [...document.querySelectorAll('.face')].find((f) => f.dataset.name === name).click(),
    name,
  )
  await page.waitForTimeout(250)
  assert.equal((await screens()).find((p) => p.name === name).channel, 'work')
  assert.equal(await page.locator('#quick').getAttribute('data-open'), 'true')
  await page.keyboard.press('Escape')
  await give(page, 5)
  await page.waitForTimeout(400)
  assert.ok((await screens()).every((p) => !playing.test(p.channel)))
  // Real work ends the game at once.
  await overviewKey(page)
  await party()
  await page.waitForTimeout(8500)
  await page.evaluate((name) => {
    window.data.people.find((p) => p.name === name).busy = true
    window.changed()
  }, players[1].name)
  await page.waitForTimeout(300)
  assert.ok(!playing.test((await screens()).find((p) => p.name === players[1].name).channel))
  console.log('Boss key and new tasks clear the screens')
  await page.close()
}
// Every treat has to reach people: a cup in the hand, slices, applause, thanks.
async function treats() {
  const page = await open(1440, 900)
  await arrived(page)
  const poses = () =>
    page.evaluate(() => {
      const count = {}
      for (const p of document.querySelectorAll('.pin'))
        count[p.dataset.pose] = (count[p.dataset.pose] ?? 0) + 1
      count.lines = [...document.querySelectorAll('.talking .say')].map((s) => s.textContent)
      return count
    })
  await give(page, 0)
  await page.waitForTimeout(4200)
  const coffee = await poses()
  console.log('Coffee', coffee)
  assert.ok((coffee.sip ?? 0) + (coffee.standSip ?? 0) >= site.length * 0.6 && coffee.lines.length >= 3)
  await page.waitForTimeout(11000)
  // A second round, seen from close by, with the menu open.
  await page.mouse.move(430, 560)
  await page.mouse.wheel(0, -640)
  await give(page, 0)
  await page.waitForTimeout(3300)
  await page.locator('#treats').click()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.treat img')].every((i) => i.naturalWidth === 384),
  )
  await page.waitForTimeout(500)
  await page.screenshot({ path: '.orca/shots/treat-coffee-closeup.png' })
  await page.keyboard.press('Escape')
  await overviewKey(page)
  await page.waitForTimeout(9000)
  await give(page, 2)
  await page.waitForTimeout(4200)
  const bonus = await poses()
  console.log('Bonus', bonus)
  assert.ok((bonus.cheer ?? 0) + (bonus.clap ?? 0) >= site.length * 0.6)
  await page.screenshot({ path: '.orca/shots/treat-confetti.png' })
  const back = await watch(page, 9500)
  assert.equal(back.marching, 0)
  await give(page, 3)
  await page.waitForTimeout(4000)
  await page.screenshot({ path: '.orca/shots/treat-vinyl.png' })
  await page.close()
}
// The calendar: what each moment looks like, the dials, and the house's own clock.
async function almanac() {
  const auto = { time: 'auto', season: 'auto', festival: 'auto' }
  const shoot = async (file, theme, scene, when, act) => {
    const page = await open(
      1440,
      900,
      { ...snapshot, theme, scene: { ...auto, ...scene } },
      undefined,
      when,
    )
    await arrived(page)
    await page.waitForTimeout(act ? 500 : 1300)
    await act?.(page)
    await page.screenshot({ path: '.orca/shots/' + file + '.png' })
    return page
  }
  const light = async (page) => {
    await page.evaluate(() => document.querySelector('.hot[title=点亮节日]').click())
    // People answer one after another, and not all of them do.
    await page.waitForFunction(() => document.querySelectorAll('.talking').length >= 2, null, {
      timeout: 7000,
    })
    await page.waitForTimeout(500)
  }
  await Promise.all([
    shoot('season-christmas-night', 'loft', {}, eve).then(async (page) => {
      await light(page)
      assert.equal((await watch(page, 1500)).marching, 0)
      const tree = await page.evaluate(() => {
        const r = document.querySelector('.hot[title=点亮节日]').getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2 - 30]
      })
      await page.mouse.move(...tree)
      await page.mouse.wheel(0, -640)
      await page.mouse.move(20, 880)
      await page.waitForTimeout(9000)
      await page.screenshot({ path: '.orca/shots/christmas-tree-closeup.png' })
      await page.close()
    }),
    shoot('season-spring-day', 'loft', { time: 'day', season: 'spring', festival: 'off' }, eve).then(
      async (page) => {
        assert.equal(await page.locator('.hot[title=点亮节日]').count(), 0)
        await page.close()
      },
    ),
    shoot('festival-cny', 'loft', {}, new Date(2027, 1, 6, 18, 30), light).then((page) => page.close()),
    shoot('festival-halloween', 'loft', {}, new Date(2026, 9, 31, 20)).then((page) => page.close()),
    shoot('festival-newyear', 'minimal', {}, new Date(2026, 11, 31, 22)).then((page) => page.close()),
    shoot('season-autumn-dusk', 'loft', {}, new Date(2026, 9, 12, 18)).then((page) => page.close()),
  ])
  const page = await shoot('theme-panel-seasons', 'loft', {}, eve, async (page) => {
    await page.locator('#theme').click()
    await page.waitForTimeout(700)
  })
  const fits = await page.evaluate(() => {
    const menu = document.querySelector('#menu'),
      r = menu.getBoundingClientRect()
    return (
      menu.scrollHeight <= menu.clientHeight + 1 &&
      r.right <= innerWidth &&
      [...menu.querySelectorAll('button')].every((b) => b.scrollWidth <= b.clientWidth + 1)
    )
  })
  assert.ok(fits)
  const dial = (key, value) => page.locator(`[data-key=${key}] [data-value=${value}]`).click()
  // Quick taps across rows. The menu stays open and each choice sticks.
  await dial('time', 'dusk')
  await dial('season', 'autumn')
  await dial('festival', 'halloween')
  await page.waitForTimeout(300)
  assert.deepEqual(await page.evaluate(() => window.data.scene), {
    time: 'dusk',
    season: 'autumn',
    festival: 'halloween',
  })
  assert.equal(await page.locator('#menu [aria-checked=true]').count(), 5)
  assert.equal(await page.evaluate(() => document.body.dataset.night), 'false')
  for (const key of ['time', 'season', 'festival']) await dial(key, 'auto')
  // Left open past midnight and into a plain January morning.
  await page.clock.setFixedTime(new Date(2027, 0, 8, 9))
  await page.evaluate(async () => {
    const turn = (hidden) => {
      Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    turn(true)
    await new Promise((done) => setTimeout(done, 200))
    turn(false)
  })
  await page.waitForTimeout(1800)
  assert.equal(await page.evaluate(() => document.body.dataset.night), 'false')
  assert.equal(await page.locator('.hot[title=点亮节日]').count(), 0)
  assert.equal(
    await page
      .locator('[data-key=festival]')
      .evaluate((n) => n.parentNode.querySelector('small').textContent),
    '现在是平常日子',
  )
  // Rebuilding the house over and over must not leave anything behind.
  const heap = () => page.evaluate(() => ({ ...document.querySelector('#art').dataset }))
  const before = await heap()
  for (let i = 0; i < 3; i++)
    for (const value of ['christmas', 'cny', 'halloween', 'off']) await dial('festival', value)
  await dial('festival', 'auto')
  await page.waitForTimeout(500)
  const after = await heap()
  console.log('Almanac', {
    geometries: [before.geometries, after.geometries],
    textures: [before.textures, after.textures],
  })
  assert.ok(after.geometries - before.geometries < 40 && after.textures - before.textures < 6)
  await page.setViewportSize({ width: 400, height: 640 })
  await page.waitForTimeout(500)
  assert.ok(
    await page.evaluate(
      () => document.querySelector('#menu').getBoundingClientRect().bottom <= innerHeight,
    ),
  )
  await page.close()
}
// The whip, for everyone and then for one person from the hover menu.
async function whip() {
  const page = await open(1440, 900, {
    ...snapshot,
    theme: 'california',
    scene: { time: 'day', season: 'summer', festival: 'off' },
  })
  await arrived(page)
  await page.waitForTimeout(700)
  await page.screenshot({ path: '.orca/shots/theme-california.png' })
  await page.mouse.move(430, 600)
  await page.mouse.wheel(0, -430)
  await page.waitForTimeout(700)
  await page.locator('#treats').click()
  await page.locator('.treat').nth(4).click()
  await page.locator('#treats').click()
  await page.waitForTimeout(1050)
  await page.screenshot({ path: '.orca/shots/treat-whip-closeup.png' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(2400)
  const after = await page.evaluate(() => {
    const pins = [...document.querySelectorAll('.pin')]
    return {
      work: pins.filter((p) => p.dataset.screen === 'work' && p.dataset.pose === 'type').length,
      games: pins.filter((p) =>
        /^(pacman|snake|tetris|cats|video|stocks|compile)$/.test(p.dataset.screen),
      ).length,
    }
  })
  console.log('Whip', after)
  assert.ok(after.work >= site.length * 0.6 && after.games === 0)
  assert.equal((await watch(page, 2500)).marching, 0)
  await page.waitForTimeout(6500)
  // One lash, one person: they jump, then their screen shows code.
  const victim = await page.evaluate(() => {
    const face = document.querySelector('.pin[data-state=seated] .face')
    face.click()
    return [...document.querySelectorAll('.pin')].indexOf(face.parentNode)
  })
  await page.locator('.acts button').nth(3).click()
  const reacts = (test) => page.waitForFunction(test, victim, { timeout: 5000 })
  await reacts((n) => /stretch|cheer/.test(document.querySelectorAll('.pin')[n].dataset.pose))
  await reacts((n) => document.querySelectorAll('.pin')[n].dataset.screen === 'work')
  await page.close()
}
// Somebody walks out while the panel changes shape and the house is rebuilt.
async function resizing() {
  const page = await open(1440, 900)
  await arrived(page)
  for (const [width, height] of [
    [420, 900],
    [1300, 760],
  ]) {
    const gone = await page.evaluate(() => {
      const leaver = window.data.people.findLast((p) =>
        document.querySelector(`[data-name="${CSS.escape(p.name)}"]`),
      )
      window.data.people = window.data.people.filter((p) => p !== leaver)
      window.changed()
      return leaver.name
    })
    await page.waitForTimeout(700)
    await page.setViewportSize({ width, height })
    const live = await watch(page, 2600)
    console.log('Resize while leaving', !!gone, live.fps + ' FPS')
    assert.ok(live.fps >= 24 && live.marching === 0)
  }
  // One person leaves in the same update that brings in enough others to
  // need a bigger house.
  await page.evaluate(() => {
    const { people } = window.data
    const [leaver, model] = [
      people.find((p) => p.kind === 'bot'),
      people.find((p) => p.kind === 'agent'),
    ]
    window.data.people = people
      .filter((p) => p !== leaver)
      .concat(
        Array.from({ length: 9 }, (_, i) => ({
          ...model,
          id: 'new' + i,
          busy: true,
          asks: 0,
          owner: '',
        })),
      )
    window.changed()
  })
  const grown = await watch(page, 4000)
  console.log('Leaving while the house grows', grown.fps + ' FPS')
  assert.ok(grown.fps >= 24 && grown.marching === 0)
  // Scenery reaches every edge, from the widest view and from the side.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(500)
  await overviewKey(page)
  for (let i = 0; i < 4; i++) await page.keyboard.press('-')
  await page.waitForTimeout(800)
  await page.screenshot({ path: '.orca/shots/world-wide.png' })
  await page.keyboard.down('Shift')
  await page.mouse.move(500, 860)
  await page.mouse.down()
  await page.mouse.move(330, 860, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.waitForTimeout(500)
  await page.screenshot({ path: '.orca/shots/world-side.png' })
  await page.close()
}
async function pairing() {
  const page = await open(1440, 900)
  await arrived(page)
  const at = (side) =>
    page.waitForSelector('.pin:is([data-pose=lean], [data-pose=point])' + side, {
      state: 'attached',
      timeout: 40000,
    })
  // Visits are random. The first one usually starts within 15 seconds.
  await at('')
  // Everyone else picks up a controller while these two keep reviewing.
  const name = await page.evaluate(() => {
    document.querySelectorAll('.hot')[3].click()
    const pins = [...document.querySelectorAll('.pin:is([data-pose=lean], [data-pose=point])')]
    return (pins.find((p) => p.matches('.busy')) ?? pins[0]).querySelector('.face').dataset.name
  })
  await locate(page, name)
  await page.keyboard.press('-')
  await page.waitForTimeout(700)
  await page.screenshot({ path: '.orca/shots/pair-and-gaming-closeup.png' })
  const live = await watch(page, 9000)
  console.log('Pairing and strolling', live.states)
  assert.equal(live.marching, 0)
  await overviewKey(page)
  await page.waitForTimeout(600)
  await page.screenshot({ path: '.orca/shots/office-slacking.png' })
  await page.close()
}

// Every sculpt must sit on the seat, reach the keys, keep its feet down and
// touch the carpet on each step.
async function rigs() {
  const page = await open(400, 300)
  const result = await page.evaluate(async () => {
    const { model, registry } = await import('./models.mjs')
    const { DESK, SEAT } = await import('./plan.mjs')
    const { Box3, Vector3 } = await import('../assets/vendor/three.mjs')
    const m = await registry(),
      files = [],
      p = new Vector3()
    const worst = { step: 0, rest: 0, scale: 0, hand: 0, reach: 9, foot: 0, knee: 9, still: 0 }
    const max = (k, v) => (worst[k] = Math.max(worst[k], v)),
      min = (k, v) => (worst[k] = Math.min(worst[k], v))
    for (const spec of m.models) {
      const actor = await model(spec, m)
      if (actor.file !== spec.file || !actor.shared || !actor.posed)
        throw Error('Wrong rig for ' + spec.id)
      max('scale', Math.abs(actor.restHeight - (spec.agent ? 1.25 : 1.6)))
      max('rest', Math.abs(actor.restFloor))
      const skin = actor.body.getObjectByProperty('isSkinnedMesh', true)
      if (
        skin?.skeleton.bones.length !== 24 ||
        !['map', 'normalMap', 'roughnessMap', 'metalnessMap'].every(
          (k) => skin.material[k]?.image?.width === 512,
        )
      )
        throw Error('Invalid skin or texture on ' + spec.id)
      const at = (name) => actor.body.getObjectByName(name).getWorldPosition(p).clone()
      actor.tick(0, 1, { pose: 'type' })
      actor.body.updateMatrixWorld(true)
      for (const side of ['Left', 'Right']) {
        const hand = at(side + 'Hand'),
          hip = at(side + 'UpLeg'),
          knee = at(side + 'Leg')
        max('hand', Math.abs(hand.y - DESK - 0.13))
        min('reach', hand.z)
        min('knee', knee.z - hip.z)
      }
      // The hidden mug still counts towards bounds, so measure the skin alone.
      const seated = new Box3().setFromObject(skin, true)
      max('foot', Math.abs(seated.min.y))
      if (seated.max.y < SEAT + 1.2 || seated.max.y > 3) throw Error('Not seated: ' + spec.id)
      // Standing still never moves the legs.
      actor.tick(1, 1, { pose: 'stand' })
      const leg = actor.body.getObjectByName('LeftUpLeg').quaternion.clone()
      actor.tick(3, 0.5, { pose: 'stand' })
      max('still', leg.angleTo(actor.body.getObjectByName('LeftUpLeg').quaternion))
      for (let j = 0; j < 12; j++) {
        actor.tick(j / 12, 0.08, { pose: 'stand', walk: 1, distance: actor.stride / 12 })
        actor.body.updateMatrixWorld(true)
        max('step', Math.abs(new Box3().setFromObject(skin, true).min.y))
      }
      files.push(actor.file)
      actor.dispose()
    }
    const alt = await model({ ...m.models[0], file: undefined }, m)
    const fallback = await model({ ...m.models[0], file: undefined, alternate: undefined }, m)
    fallback.tick(1, 0.1, { pose: 'type' })
    return { files, worst, alt: alt.file, altPosed: alt.posed, fallback: fallback.body.children.length }
  })
  console.log('Rigs', result.files.length, result.worst)
  assert.equal(new Set(result.files).size, 31)
  const { step, rest, scale, hand, reach, foot, knee, still } = result.worst
  assert.ok(step < 0.01 && rest < 0.005 && scale < 0.005 && still < 0.01)
  assert.ok(hand < 0.13 && reach > 0.2 && foot < 0.05 && knee > 0.12)
  assert.equal(result.alt, 'bots/bot-orca-butler-walk.glb')
  assert.ok(result.altPosed && result.fallback)
  await page.close()
}
// Every word on screen, in both languages. An invented team, whose names are English,
// so whatever is Chinese comes from us.
async function words() {
  const han = /[\u3400-\u9fff\uff00-\uffef]/
  const data = {
    people: actors,
    busy: 0,
    asks: 0,
    partial: false,
    theme: 'loft',
    scene: {},
    lang: 'auto',
  }
  async function tour(locale, act) {
    const page = await open(1280, 800, data, undefined, new Date(2026, 5, 10, 14), locale)
    // Keep everything that was ever shown, not only what is there at the end.
    await page.evaluate(() => {
      const heard = (window.heard = new Set())
      const note = (n) => {
        if (n.nodeType === 3) return n.data.trim() && heard.add(n.data.trim())
        if (n.nodeType !== 1 || /^(STYLE|SCRIPT)$/.test(n.tagName)) return
        for (const a of ['title', 'aria-label', 'placeholder', 'alt'])
          if (n.getAttribute(a)) heard.add(n.getAttribute(a))
        n.childNodes.forEach(note)
      }
      window.sweep = () => (note(document.head.querySelector('title')), note(document.body))
      new MutationObserver((list) => {
        for (const m of list) (note(m.target), m.addedNodes.forEach(note))
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
      window.sweep()
    })
    await arrived(page)
    const dial = (key, value) => page.locator(`[data-key=${key}] [data-value=${value}]`).click()
    for (let i = 0; i < 6; i++) {
      await give(page, i)
      await page.waitForTimeout(2600)
    }
    await page.locator('#theme').click()
    for (const n of [1, 2, 3, 0]) await page.locator('.finish').nth(n).click()
    for (const t of ['day', 'dusk', 'night', 'auto']) await dial('time', t)
    for (const s of ['spring', 'summer', 'autumn', 'winter', 'auto']) await dial('season', s)
    for (const f of ['christmas', 'cny', 'halloween']) {
      await dial('festival', f)
      await page.waitForTimeout(300)
      await page.evaluate(() => [...document.querySelectorAll('.hot')].at(-1).click())
      await page.waitForTimeout(1800)
      // Lighting it up puts the menu away.
      await page.locator('#theme').click()
    }
    await dial('festival', 'off')
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `.orca/shots/ui-${locale.slice(0, 2)}-theme.png` })
    await page.keyboard.press('Escape')
    await page.locator('#roster').click()
    for (const n of [1, 2, 0]) await page.locator('#filters button').nth(n).click()
    await page.locator('#search').fill('zzzz')
    await page.keyboard.press('Escape')
    await page.evaluate(() => document.querySelector('[data-name=Security]').click())
    await page.waitForTimeout(400)
    await page.locator('.acts button').nth(1).click()
    await page.waitForTimeout(500)
    await page.evaluate(() =>
      document.querySelector('[data-name=Backend]').dispatchEvent(new Event('focus')),
    )
    await act?.(page)
    const heard = await page.evaluate(() => (window.sweep(), [...window.heard]))
    return { page, heard }
  }
  const [en, zh] = await Promise.all([tour('en-US'), tour('zh-CN')])
  const leaks = en.heard.filter((s) => han.test(s))
  // Names, agents, brands and the language switch are the same everywhere.
  const known = new Set(actors.flatMap((p) => [p.name, p.agent, p.group, '↳ ' + p.name]))
  const latin = zh.heard.filter(
    (s) =>
      /[a-z]{3}/i.test(s) &&
      !han.test(s) &&
      !known.has(s) &&
      !/^(Oil Office( …)?|Agent \d+|[A-Z][a-z]+)$/.test(s),
  )
  console.log('Words', { en: en.heard.length, zh: zh.heard.length, leaks, latin })
  assert.ok(en.heard.length > 150 && zh.heard.length > 150)
  assert.deepEqual(leaks, [])
  assert.deepEqual(
    latin.filter((s) => !/ · |OpenCode|Antigravity/.test(s)),
    [],
  )
  // A perk ordered from the command palette lands here, and only once.
  await zh.page.evaluate(() => {
    window.order = 'coffee'
    window.served()
  })
  await zh.page.waitForFunction(() => document.querySelectorAll('.talking').length > 2)
  assert.equal(await zh.page.evaluate(() => window.order), '')
  // Switch on the spot: same people, same seats, other words.
  const { page } = en
  await page.keyboard.press('Escape')
  await page.locator('#wide').click()
  assert.ok(await page.evaluate(() => window.widened))
  await page.locator('#theme').click()
  const seats = () =>
    page.evaluate(() => [...document.querySelectorAll('.pin')].map((p) => p.dataset.seat).join())
  const before = await seats()
  await page.locator('[data-key=lang] [data-value=zh]').click()
  await page.waitForTimeout(300)
  assert.equal(await page.locator('#theme span').textContent(), '主题')
  assert.equal(await page.evaluate(() => document.documentElement.lang + window.data.lang), 'zh-CNzh')
  assert.equal((await seats()).split(',').length, before.split(',').length)
  await page.locator('[data-key=lang] [data-value=auto]').click()
  assert.equal(await page.locator('#theme span').textContent(), 'Theme')
  await page.evaluate(() => (window.heard.clear(), window.sweep()))
  assert.deepEqual(
    await page.evaluate(() => [...window.heard].filter((s) => /[\u3400-\u9fff]/.test(s))),
    [],
  )
  await Promise.all([page.close(), zh.page.close()])
}
async function portraits() {
  const page = await open(1560, 1080, snapshot, 'scripts/portraits.html')
  await page.waitForSelector('canvas[data-loaded="6"]', { timeout: 10000 })
  await page.screenshot({ path: '.orca/shots/agents-closeup.png' })
  await page.close()
}

try {
  // `npm run smoke` does everything. Name a part to run it by itself. Frame rates
  // need the machine to themselves, the other parts can run side by side.
  const part = process.argv[2] ?? 'all',
    wants = (name) => part === 'all' || part === name
  assert.ok(
    ['all', 'speed', 'office', 'play', 'almanac', 'words'].includes(part),
    'Unknown part ' + part,
  )
  if (wants('speed')) {
    await overview(1440)
    await overview(420)
  }
  if (wants('office')) await Promise.all([interactions(), stairs(), rigs()])
  if (wants('play'))
    await Promise.all([mischief(), pairing(), treats(), whip(), resizing(), portraits()])
  if (wants('almanac')) await almanac()
  if (wants('words')) await words()
  console.log({ external, errors })
  assert.deepEqual(external, [])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
