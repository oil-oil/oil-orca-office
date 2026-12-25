// Film the README demo from the live panel, one exact frame at a time.
//   node scripts/film.mjs [shot ...]        frames go to $OUT/<shot>/0001.png
// The page's clock only moves when a frame has been taken, so every take is smooth
// and identical, whatever the machine is doing. scripts/gif.sh turns them into a GIF.
import { mkdirSync, rmSync } from 'node:fs'
import { launch, office, team } from './demo.mjs'
const OUT = process.env.OUT ?? '/tmp/oil-office-film',
  FPS = 15,
  VIEW = { width: 960, height: 600, scale: 2 }

// CSS transitions run on the real clock. Hold each one and move it with the film.
const stepCss = (ms) => {
  const seen = (window.__css ??= new Map())
  for (const a of document.getAnimations()) {
    if (!seen.has(a)) {
      a.pause()
      seen.set(a, 0)
    } else seen.set(a, seen.get(a) + ms)
    const end = a.effect.getComputedTiming().endTime
    if (seen.get(a) >= end) {
      a.finish()
      seen.delete(a)
    } else a.currentTime = seen.get(a)
  }
}
const pointer =
  '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2.500v16.200l4.300-4 2.800 6.300 3-1.300-2.800-6.200h6Z" fill="#1d1f22" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg>'

async function shoot(browser, name, options, script) {
  const page = await office(browser, VIEW, options)
  await page.addStyleTag({
    content: `#toast { display: none !important }
      #caption { position: fixed; left: 20px; bottom: 20px; z-index: 30; padding: 9px 17px; border-radius: 30px;
        background: #211b17eb; color: #fff6e8; font: 650 17px/1.3 -apple-system, sans-serif }
      #cursor { position: fixed; left: -4px; top: -2px; z-index: 40; pointer-events: none; opacity: 0;
        filter: drop-shadow(0 2px 3px #0006) }`,
  })
  await page.evaluate((pointer) => {
    const add = (id) => {
      const node = document.createElement('div')
      node.id = id
      document.body.append(node)
      return node
    }
    add('caption').hidden = true
    add('cursor').innerHTML = pointer
  }, pointer)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  const dir = `${OUT}/${name}`
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  let n = 0,
    at = [480, 560]
  const pass = async (ms) => {
    await page.clock.runFor(ms)
    await page.evaluate(stepCss, ms)
  }
  const film = {
    page,
    /** Let time go by without filming. */
    skip: async (ms) => {
      for (let i = 0; i < ms; i += 200) await pass(200)
    },
    roll: async (seconds, each) => {
      const frames = Math.round(seconds * FPS)
      for (let i = 0; i < frames; i++) {
        await each?.((i + 1) / frames)
        await pass(1000 / FPS)
        await page.screenshot({ path: `${dir}/${String(++n).padStart(4, '0')}.png` })
      }
    },
    caption: (text) =>
      page.evaluate((text) => {
        const c = document.querySelector('#caption')
        c.hidden = !text
        c.textContent = text
      }, text),
    data: (change, arg) =>
      page.evaluate(`(${change})(window.data, ${JSON.stringify(arg ?? null)}); window.changed()`),
    perform: (kind) =>
      page.evaluate((kind) => {
        document.querySelector('#treats').click()
        document.querySelectorAll('.treat')[kind].click()
      }, kind),
    /** Glide the pointer to a spot while the camera rolls. */
    point: async (to, seconds) => {
      const from = at
      await film.roll(seconds, async (k) => {
        const e = 1 - (1 - k) ** 3
        at = [0, 1].map((i) => from[i] + (to[i] - from[i]) * e)
        await page.mouse.move(...at)
        await page.evaluate(([x, y]) => {
          Object.assign(document.querySelector('#cursor').style, {
            translate: `${x}px ${y}px`,
            opacity: 1,
          })
        }, at)
      })
    },
    where: (selector, i = 0) =>
      page.evaluate(
        ([selector, i]) => {
          const r = document.querySelectorAll(selector)[i].getBoundingClientRect()
          return [r.x + r.width / 2, r.y + r.height / 2]
        },
        [selector, i],
      ),
    /** Zoom towards a point, as a mouse wheel would, then let the view settle. */
    zoom: async (x, y, amount) => {
      await page.mouse.move(x, y)
      await page.mouse.wheel(0, -amount)
      await film.skip(1400)
      await page.mouse.move(470, 598)
    },
  }
  await film.skip(1200)
  await script(film)
  await page.close()
  console.log(name, n)
}

const shots = {
  // The same house through four themes, four moods, one camera.
  house: [
    {},
    async (f) => {
      const wear = (theme, scene, text) => {
        f.caption(text)
        return f.data(`(d, [theme, scene]) => { d.theme = theme; d.scene = scene }`, [theme, scene])
      }
      await f.caption('Industrial Loft · summer')
      await f.roll(1.6)
      await wear(
        'california',
        { time: 'day', season: 'summer', festival: 'off' },
        'California Oak · poolside',
      )
      await f.roll(1.9)
      await wear(
        'minimal',
        { time: 'day', season: 'spring', festival: 'off' },
        'Warm Minimal · cherry blossom',
      )
      await f.roll(1.9)
      await wear(
        'midnight',
        { time: 'night', season: 'winter', festival: 'christmas' },
        'New York Midnight · Christmas',
      )
      await f.roll(2.2)
    },
  ],
  // A lead upstairs calls three agents to the long table downstairs.
  stairs: [
    {
      scene: { time: 'dusk', season: 'autumn' },
      people: team.map((p) => (p.kind === 'agent' ? { ...p, owner: '' } : p)),
    },
    async (f) => {
      await f.zoom(600, 330, 850)
      await f.data(
        `(d) => { for (const p of d.people) if (/Gemini|Claude|Codex/.test(p.agent)) p.owner = 'devops' }`,
      )
      await f.caption('Teams meet at the long table')
      await f.skip(+(process.env.LEAD ?? 5300))
      await f.roll(1.7)
    },
  ],
  coffee: [
    { theme: 'loft' },
    async (f) => {
      await f.zoom(328, 392, 1150)
      await f.perform(0)
      await f.caption('Coffee for everyone')
      await f.skip(1800)
      await f.roll(2.1)
    },
  ],
  whip: [
    { theme: 'california' },
    async (f) => {
      await f.zoom(328, 392, 1150)
      await f.perform(4)
      await f.caption('…or a little motivation')
      await f.skip(200)
      await f.roll(1.8)
    },
  ],
  outfit: [
    { theme: 'loft' },
    async (f) => {
      await f.zoom(390, 470, 880)
      await f.caption('31 characters to pick from')
      const face = await f.where('[data-name=Growth]')
      await f.point([face[0], face[1] - 20], 0.5)
      await f.roll(0.35)
      await f.point(await f.where('.acts button', 1), 0.3)
      await f.page.mouse.down()
      await f.page.mouse.up()
      await f.page.waitForFunction(() =>
        [...document.querySelectorAll('.skin img')].every((i) => i.naturalWidth),
      )
      await f.roll(0.5)
      await f.point(await f.where('[data-skin=oncall]'), 0.4)
      await f.page.mouse.down()
      await f.page.mouse.up()
      await f.page.waitForTimeout(700)
      await f.roll(1.2)
    },
  ],
}
const browser = await launch()
try {
  const wanted = process.argv.slice(2)
  await Promise.all(
    Object.entries(shots)
      .filter(([name]) => !wanted.length || wanted.includes(name))
      .map(([name, [options, script]]) => shoot(browser, name, options, script)),
  )
} finally {
  await browser.close()
}
