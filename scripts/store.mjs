// Draw the plugin's icon, cover and screenshots in assets/store, on the invented team.
//   node scripts/store.mjs [icon|cover|day|night|team|evening|outfit|perks ...]
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch, office, page } from './demo.mjs'
const OUT = process.env.OUT ?? '/tmp/oil-office-store'
mkdirSync(OUT, { recursive: true })
mkdirSync('assets/store', { recursive: true })
const browser = await launch()
const save = (name, png, quality) => {
  writeFileSync(`${OUT}/${name}.png`, png)
  execFileSync('cwebp', [
    '-quiet',
    '-m',
    '6',
    '-q',
    quality,
    `${OUT}/${name}.png`,
    '-o',
    `assets/store/${name}.webp`,
  ])
}
/** 1600 by 1000 pixels. `look` is [x, y, wheel]: where to zoom in, and how far. */
async function shoot(name, options, { look, act, clean, quality = 88 } = {}) {
  const p = await office(browser, { width: 1280, height: 800, scale: 1.25 }, options)
  await p.addStyleTag({
    content: '#toast, #wide { display: none }' + (clean ? 'header, #pins { opacity: 0 }' : ''),
  })
  await p.waitForTimeout(500)
  if (look) {
    await p.mouse.move(look[0], look[1])
    for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -look[2] / 4)
    await p.waitForTimeout(900)
    await p.mouse.move(640, 798)
  }
  await act?.(p)
  await p.waitForTimeout(1200)
  save(name, await p.screenshot(), String(quality))
  await p.close()
}
const night = { theme: 'midnight', scene: { time: 'night', season: 'winter', festival: 'christmas' } }
const close = [430, 520, 800]
const shots = {
  day: () => shoot('day', {}),
  night: () => shoot('night', night),
  team: () => shoot('team', { theme: 'california' }, { look: close }),
  evening: () =>
    shoot('evening', { scene: { time: 'night', season: 'autumn', festival: 'off' } }, { look: close }),
  outfit: () =>
    shoot(
      'outfit',
      {},
      {
        look: [520, 560, 800],
        act: async (p) => {
          await p.evaluate(() => document.querySelector('[data-name=Growth]').click())
          await p.waitForTimeout(300)
          await p.locator('.acts button').nth(1).click()
          await p.waitForFunction(() =>
            [...document.querySelectorAll('.skin img')].every((i) => i.naturalWidth),
          )
        },
      },
    ),
  perks: () =>
    shoot(
      'perks',
      {},
      {
        look: [430, 390, 500],
        act: async (p) => {
          await p.locator('#treats').click()
          await p.locator('.treat').first().click()
          await p.waitForTimeout(3300)
          await p.locator('#treats').click()
        },
      },
    ),
  cover: () =>
    shoot(
      'cover',
      { scene: { time: 'dusk', season: 'autumn', festival: 'off' } },
      {
        clean: true,
        act: (p) =>
          p.evaluate(() => {
            const d = document.createElement('div')
            d.style.cssText =
              "position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;justify-content:flex-end;padding:0 0 50px 60px;color:#fff4df;background:radial-gradient(ellipse 75% 55% at 0 105%,#1a0d07e6,#1a0d0700);font:800 104px/1.05 'Helvetica Neue',Arial,sans-serif;letter-spacing:-3px"
            d.innerHTML =
              'Oil Office<span style="font:500 31px/1.5 \'Helvetica Neue\',Arial,sans-serif;letter-spacing:-.3px;color:#ffe2b8;padding-left:5px">A live 3D office for your bots and agents</span>'
            document.body.append(d)
          }),
      },
    ),
  // The butler, under a studio lamp.
  async icon() {
    const p = await page(browser, { width: 256, height: 256, scale: 1 })
    await p.evaluate(async () => {
      document.body.style.cssText = 'margin:0;background:none'
      const T = await import('/assets/vendor/three.mjs')
      const { studioLights } = await import('/src/stage.mjs')
      const { themes } = await import('/src/themes.mjs')
      const { model, registry } = await import('/src/models.mjs')
      const manifest = await registry()
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(4)
      renderer.setSize(256, 256)
      renderer.domElement.style.cssText =
        'width:256px;height:256px;border-radius:58px;background:radial-gradient(circle at 50% 30%,#ffc987,#e08b4f 48%,#a4492f)'
      document.body.append(renderer.domElement)
      const scene = new T.Scene()
      studioLights(
        scene,
        renderer,
      )({ ...themes[0].light, hemi: 1, env: 0.55, power: 2.9, exposure: 1.12, sun: [-9, 12, 17] })
      const actor = await model(manifest.models[0], manifest)
      actor.tick(1, 0, { pose: 'stand' })
      actor.body.rotation.y = 0.3
      scene.add(actor.body)
      const r = actor.height * 0.3,
        y = actor.height * 0.735
      const camera = new T.OrthographicCamera(-r, r, r, -r, 0.1, 50)
      camera.position.set(0, y + 1.6, 20)
      camera.lookAt(0, y, 0)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
    })
    save('icon', await p.screenshot({ omitBackground: true }), '94')
    await p.close()
  },
}
try {
  const wanted = process.argv.slice(2)
  const queue = Object.keys(shots).filter((n) => !wanted.length || wanted.includes(n))
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (let name; (name = queue.shift());) await shots[name]()
    }),
  )
} finally {
  await browser.close()
}
