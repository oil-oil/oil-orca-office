// Try the online demo the way a visitor would, over real HTTP.
//   node scripts/pages-smoke.mjs                      builds and serves it here
//   node scripts/pages-smoke.mjs https://…/           checks a published one
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { strict as assert } from 'node:assert'
import { assignModels } from '../src/registry.mjs'
import { team } from '../pages/team.mjs'

const root = resolve('.orca/pages'),
  shots = '.orca/shots/',
  prefix = '/oil-orca-office/'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
}
// Name parts to run only those: speed, room, people, phone.
const chosen = process.argv.slice(2).filter((a) => !/^http/.test(a)),
  wants = (part) => !chosen.length || chosen.includes(part)
let url = process.argv.slice(2).find((a) => /^http/.test(a)),
  server
if (!url) {
  execFileSync('node', ['scripts/pages.mjs'], { stdio: 'inherit' })
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost')
    const path = resolve(root, pathname.slice(prefix.length) || 'index.html')
    try {
      if (!pathname.startsWith(prefix) || !(path + sep).startsWith(root + sep)) throw Error('Outside')
      const body = readFileSync(path)
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${server.address().port}${prefix}`
}
mkdirSync(shots, { recursive: true })

// Speaking another language must not change anybody's looks.
const { models } = JSON.parse(readFileSync('assets/models/manifest.json', 'utf8'))
const cast = [0, 1].map((i) => {
  const people = team().map((p) => ({ ...p, name: p.name[i] }))
  return [...assignModels(models, people)]
    .map(([id, m]) => id + ':' + m.id)
    .sort()
    .join()
})
assert.equal(cast[0], cast[1])

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--use-angle=metal'],
})
const problems = [],
  outside = new Set()
async function visit(options) {
  const context = await browser.newContext({ locale: 'en-US', ...options })
  const page = await context.newPage()
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('requestfailed', (r) => problems.push(r.url() + ' ' + r.failure()?.errorText))
  page.on('response', (r) => r.status() >= 400 && problems.push(r.status() + ' ' + r.url()))
  page.on('request', (r) => /^http/.test(r.url()) && !r.url().startsWith(url) && outside.add(r.url()))
  await page.goto(url)
  await arrived(page)
  return page
}
const arrived = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector('main:not(.loading)') &&
      document.querySelectorAll('.pin').length > 15 &&
      [...document.querySelectorAll('.pin')].every((p) => p.dataset.model),
    null,
    { timeout: 60_000 },
  )
const fps = (page) =>
  page.evaluate(async () => {
    const canvas = document.querySelector('#art'),
      n = Number(canvas.dataset.frames),
      from = performance.now()
    await new Promise((done) => setTimeout(done, 3000))
    return Math.round((1000 * (Number(canvas.dataset.frames) - n)) / (performance.now() - from))
  })
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('oil-office-demo')))
const opened = (page, id) => page.waitForSelector(`#${id}[data-open=true]`)
const talking = (page) => page.waitForSelector('.pin.talking', { state: 'attached', timeout: 8000 })
/** Somebody seated whose face can really be reached. */
const face = (page) =>
  page.evaluate(() => {
    for (const f of document.querySelectorAll('.pin[data-state=seated] .face')) {
      const r = f.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height * 0.4
      if (y > 260 && y < innerHeight - 90 && document.elementFromPoint(x, y) === f)
        return { x, y, name: f.dataset.name }
    }
  })
const camera = (page) =>
  page.evaluate(() => {
    const seated = document.querySelector('.pin[data-state=seated]')
    const all = [...document.querySelectorAll('.hot')].map((p) => p.getBoundingClientRect())
    return { x: all[0].x + all[0].width / 2, y: all[0].y, size: all[0].width, seated: !!seated }
  })

const wide = { viewport: { width: 1440, height: 900 } },
  small = {
    viewport: { width: 420, height: 900 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  }
/** First impressions. Measured alone, so that nothing else takes the graphics card. */
async function speed(options, shot) {
  const page = await visit(options)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: shots + shot })
  const result = { fps: await fps(page), people: await page.locator('.pin').count() }
  console.log(shot, result)
  assert.ok(result.fps >= 50)
  await page.context().close()
}

async function room() {
  const page = await visit(wide)
  // Four themes, then every hour, season and holiday.
  await page.locator('#theme').click()
  for (const id of ['california', 'minimal', 'midnight', 'loft']) {
    await page.locator(`.finish[data-value=${id}]`).click()
    await page.waitForTimeout(500)
    assert.equal(await page.evaluate(() => document.body.dataset.theme), id)
    assert.equal((await stored(page)).theme, id)
  }
  for (const [key, values] of Object.entries({
    time: ['day', 'dusk', 'night'],
    season: ['spring', 'summer', 'autumn', 'winter'],
    festival: ['cny', 'halloween', 'christmas', 'off'],
  }))
    for (const value of values) {
      await page.locator(`.track[data-key=${key}] [data-value=${value}]`).click()
      await page.waitForTimeout(400)
      assert.equal((await stored(page)).scene[key], value)
    }
  const names = () => page.locator('.pin .name').allTextContents()
  await page.locator('.track[data-key=lang] [data-value=zh]').click()
  await page.waitForFunction(() => document.querySelector('.pin [data-name="管家"]'))
  assert.ok((await names()).join().includes('前端'))
  await page.locator('.track[data-key=lang] [data-value=en]').click()
  await page.waitForFunction(() => document.querySelector('.pin [data-name=Butler]'))
  await page.locator('#theme').click()

  // Every perk, and everything in the room that can be clicked.
  for (let i = 0; i < 6; i++) {
    await page.locator('#treats').click()
    await page.locator('.treat').nth(i).click()
    await talking(page)
    if (i === 0 || i === 4) {
      await page.waitForTimeout(900)
      await page.screenshot({ path: shots + (i ? 'gh-pages-whip.png' : 'gh-pages-coffee.png') })
    }
  }
  const spots = await page.locator('.hot').evaluateAll((all) =>
    all.map((b) => {
      b.click()
      return b.title
    }),
  )
  console.log('In the room', spots)

  await page.reload()
  await arrived(page)
  const now = await stored(page)
  assert.deepEqual([now.theme, now.scene.season, now.lang], ['loft', 'winter', 'en'])
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
  await page.context().close()
}

async function people() {
  const page = await visit(wide)
  // Rest on somebody, open them, dress them in all 31 outfits.
  const target = await face(page)
  await page.mouse.move(target.x, target.y)
  await opened(page, 'quick')
  await page.waitForTimeout(400)
  await page.locator('#quick .acts button').nth(0).click()
  await opened(page, 'hint')
  await page.waitForTimeout(400)
  await page.screenshot({ path: shots + 'gh-pages-hint.png' })
  assert.match(await page.locator('#hint-go').getAttribute('href'), /oil-orca-office#install$/)
  await page.locator('#hint-close').click()
  await page.locator('#wide').click()
  await opened(page, 'hint')
  await page.locator('#hint-close').click()
  await page.locator('#roster').click()
  await page.locator('#search').fill('butler')
  assert.equal(await page.locator('.person').count(), 1)
  await page.locator('.person .row').click()
  await page.locator('#drawer-close').click()
  await page.waitForTimeout(1500)
  await page.locator('.face[data-name=Butler]').click({ force: true })
  await opened(page, 'quick')
  await page.locator('#quick .acts button').nth(1).click()
  await opened(page, 'card')
  const outfits = await page
    .locator('.skin')
    .evaluateAll((all) => all.map((b) => b.dataset.skin).filter(Boolean))
  assert.equal(outfits.length, 31)
  for (const id of outfits) {
    await page.locator(`.skin[data-skin="${id}"]`).click()
    await page.waitForFunction(
      (file) =>
        document.querySelector('.pin:has([data-name=Butler])')?.dataset.model === file &&
        !document.querySelector('.pin:has([data-name=Butler])').hidden,
      models.find((m) => m.id === id).file,
      { timeout: 20_000 },
    )
  }
  await page.locator('.skin[data-skin=cloud]').click()
  await page.waitForTimeout(500)

  // Choices are still there after a reload.
  await page.reload()
  await arrived(page)
  const now = await stored(page)
  assert.equal(now.skins.butler, 'cloud')
  assert.equal(
    await page.locator('.pin:has([data-name=Butler])').getAttribute('data-model'),
    'bots/' +
      models
        .find((m) => m.id === 'cloud')
        .file.split('/')
        .pop(),
  )

  // The day goes on by itself.
  const look = () =>
    page.locator('.pin').evaluateAll((all) => all.map((p) => p.className + p.textContent))
  const before = JSON.stringify(await look())
  const until = Date.now() + 25_000
  while (JSON.stringify(await look()) === before) {
    assert.ok(Date.now() < until, 'Nothing happens in the office')
    await page.waitForTimeout(500)
  }
  await page.context().close()
}

async function phone() {
  const page = await visit(small)
  await page.waitForTimeout(800)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    })
  // One finger moves the picture by as much as the finger.
  const a = await camera(page)
  await touch('touchStart', [200, 620])
  for (let i = 1; i <= 10; i++) await touch('touchMove', [200 + i * 6, 620])
  await touch('touchEnd')
  await page.waitForTimeout(500)
  const b = await camera(page)
  assert.ok(Math.abs(b.x - a.x - 60) < 4, `Panned ${b.x - a.x} px`)
  // Two fingers zoom, and the page itself stays as it is.
  await touch('touchStart', [170, 450], [250, 450])
  for (let i = 1; i <= 10; i++) await touch('touchMove', [170 - i * 8, 450], [250 + i * 8, 450])
  await touch('touchEnd')
  await page.waitForTimeout(700)
  const c = await camera(page)
  assert.ok(c.size > b.size * 1.5, `Zoomed from ${b.size} to ${c.size}`)
  assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  // A tap on somebody opens their menu, and it stays.
  const target = await face(page)
  await page.touchscreen.tap(target.x, target.y)
  await opened(page, 'quick')
  await page.waitForTimeout(1200)
  await opened(page, 'quick')
  await page.screenshot({ path: shots + 'gh-pages-phone-menu.png' })
  await page.locator('#quick .acts button').nth(2).tap()
  await talking(page)
  await page.locator('#quick .acts button').nth(0).tap()
  await opened(page, 'hint')
  await page.waitForTimeout(400)
  await page.screenshot({ path: shots + 'gh-pages-phone-hint.png' })
  await page.locator('#hint-close').tap()
  // Two taps on empty ground bring back the whole view.
  // Chrome moves a tap to a button close by, so stay well clear of those.
  const ground = await page.evaluate(() => {
    const free = (x, y) => document.elementFromPoint(x, y)?.id === 'art'
    const around = [-36, 0, 36]
    for (let y = innerHeight - 110; y > 110; y -= 12)
      for (let x = 40; x < innerWidth - 40; x += 20)
        if (around.every((i) => around.every((j) => free(x + i, y + j)))) return [x, y]
  })
  await page.touchscreen.tap(...ground)
  await page.touchscreen.tap(...ground)
  await page.waitForTimeout(1200)
  const d = await camera(page)
  assert.ok(
    Math.abs(d.size - a.size) < 2,
    `Back from ${c.size} to ${d.size}, not ${a.size}, at ${ground}`,
  )
  for (const id of ['theme', 'treats', 'roster']) {
    await page.locator('#' + id).tap()
    await page.waitForTimeout(500)
    await page.screenshot({ path: shots + `gh-pages-phone-${id}.png` })
  }
  await page.context().close()
}

try {
  if (wants('speed')) {
    await speed(wide, 'gh-pages-demo.png')
    await speed(small, 'gh-pages-phone.png')
  }
  // The rest does not depend on each other. Report every failure, not only the first.
  const parts = await Promise.allSettled(
    [room, people, phone].filter((part) => wants(part.name)).map((part) => part()),
  )
  for (const { reason } of parts) if (reason) problems.push(reason.stack.slice(0, 600))
  assert.equal(problems.length, 0, 'See the list above')
  assert.deepEqual([...outside], [])
  console.log('The demo works at', url)
} finally {
  if (problems.length) console.log(problems)
  await browser.close()
  server?.close()
}
