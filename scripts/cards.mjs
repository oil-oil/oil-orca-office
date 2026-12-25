// Compose the picture cards in assets/readme from the live panel and its models.
//   node scripts/cards.mjs [themes|cast|perks ...]
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { launch, office, page } from './demo.mjs'
const OUT = process.env.OUT ?? '/tmp/oil-office-cards'
mkdirSync(OUT, { recursive: true })
const browser = await launch()

/** The office without its controls. `look` is [x, y, wheel] in a 900 by 560 view. */
async function still({ theme, scene, when, look, act }) {
  const p = await office(browser, { width: 900, height: 564, scale: 1.5, time: when }, { theme, scene })
  await p.addStyleTag({ content: 'header, #pins, #toast { visibility: hidden }' })
  await p.waitForTimeout(500)
  if (look) {
    await p.mouse.move(look[0], look[1])
    for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -look[2] / 4)
  }
  await act?.(p)
  await p.waitForTimeout(1300)
  const shot = await p.screenshot()
  await p.close()
  return 'data:image/png;base64,' + shot.toString('base64')
}

const auto = { time: 'auto', season: 'auto', festival: 'auto' }
const cards = {
  async themes(p) {
    const panes = [
      ['Industrial Loft', 'autumn dusk', { theme: 'loft', scene: { time: 'dusk', season: 'autumn' } }],
      ['California Oak', 'summer', { theme: 'california' }],
      ['Warm Minimal', 'spring', { theme: 'minimal', scene: { season: 'spring' } }],
      ['New York Midnight', 'winter', { theme: 'midnight', scene: { time: 'night', season: 'winter' } }],
      ['Christmas', '', { scene: auto, when: new Date(2026, 11, 24, 20), look: [500, 440, 1100] }],
      ['New Year', '', { scene: auto, when: new Date(2026, 11, 31, 22), look: [500, 440, 1100] }],
      [
        'Lunar New Year',
        '',
        { scene: auto, when: new Date(2027, 1, 6, 18, 30), look: [500, 440, 1100] },
      ],
      ['Halloween', '', { scene: auto, when: new Date(2026, 9, 31, 20), look: [500, 440, 1100] }],
    ]
    const shots = []
    for (let i = 0; i < panes.length; i += 4)
      shots.push(...(await Promise.all(panes.slice(i, i + 4).map(([, , o]) => still(o)))))
    await p.evaluate(
      ([panes, shots]) => {
        document.body.innerHTML =
          '<div class="card" id="themes">' +
          panes
            .map(
              ([name, note], i) =>
                `<figure class="${note && 'big'}"><img src="${shots[i]}"><figcaption>${name}${note && ` <span>· ${note}</span>`}</figcaption></figure>`,
            )
            .join('') +
          '</div>'
      },
      [panes, shots],
    )
  },

  // A real set of shelves, lit like the studio, with everybody on it.
  async cast(p) {
    await p.evaluate(async () => {
      document.body.innerHTML = '<div class="card" id="cast"><canvas></canvas></div>'
      const T = await import('/assets/vendor/three.mjs')
      const { studioLights } = await import('/src/stage.mjs')
      const { themes } = await import('/src/themes.mjs')
      const { model, registry } = await import('/src/models.mjs')
      const manifest = await registry()
      const bots = manifest.models.filter((m) => !m.agent),
        agents = manifest.models.filter((m) => m.agent)
      const rows = [bots.slice(0, 9), bots.slice(9, 17), bots.slice(17), agents]
      const W = 14.4,
        RISE = 3.06,
        BOARD = 0.42,
        H = rows.length * RISE + 0.36
      const card = document.querySelector('#cast'),
        canvas = document.querySelector('canvas')
      const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(2)
      renderer.setSize(1200, Math.round((1200 * H) / W))
      const scene = new T.Scene()
      studioLights(
        scene,
        renderer,
      )({
        ...themes[0].light,
        hemi: 0.75,
        env: 0.42,
        power: 2.9,
        exposure: 1.04,
        sun: [-7, 10, 17],
      })
      const box = (x, y, z, w, h, d, color, rough = 0.8) => {
        const m = new T.Mesh(
          new T.BoxGeometry(w, h, d),
          new T.MeshStandardMaterial({ color, roughness: rough }),
        )
        m.position.set(x, y, z)
        m.castShadow = m.receiveShadow = true
        scene.add(m)
        return m
      }
      // The brick wall behind the shelves.
      const tints = themes[0].brick
      box(0, 0, -1.62, W + 2, H + 2, 0.1, '#6d5548')
      let n = 0
      for (let y = -H / 2; y < H / 2 + 0.3; y += 0.27, n++)
        for (let x = -W / 2 - 0.5 + (n % 2) * 0.35; x < W / 2 + 0.6; x += 0.7)
          box(x, y, -1.55, 0.67, 0.24, 0.1, tints[(Math.random() * tints.length) | 0], 0.95)
      for (const [r, row] of rows.entries()) {
        const y = H / 2 - (r + 1) * RISE + BOARD / 2 - 0.02
        box(0, y - BOARD / 2, -0.35, W + 1, BOARD, 2.3, '#4b3223', 0.7)
        const gap = r === 3 ? 2.15 : W / (row.length + (row.length === 9 ? 0.1 : 0.55))
        for (const [i, spec] of row.entries()) {
          const actor = await model(spec, manifest)
          const x = (i - (row.length - 1) / 2) * gap
          const pose = ['stand', 'stand', 'talk', 'stand', 'standSip', 'stand', 'cheer'][(i * 3 + r) % 7]
          // Settle into the pose, then hold it.
          for (let k = 0; k < 40; k++)
            actor.tick(k / 30, 1 / 30, { pose: spec.agent && i === 2 ? 'cheer' : pose })
          actor.body.scale.multiplyScalar(spec.agent ? 0.98 : 0.84)
          actor.body.position.set(x, y, -0.05)
          actor.body.rotation.y = -x * 0.028 + (i % 2 ? 0.12 : -0.08)
          scene.add(actor.body)
          const tag = document.createElement('span')
          tag.textContent = spec.en.split(' · ')[0]
          tag.style.left = ((x + W / 2) / W) * 100 + '%'
          tag.style.top = ((H / 2 - y + BOARD / 2 + 0.03) / H) * 100 + '%'
          card.append(tag)
        }
      }
      for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) box(x, 0, 0.75, 0.12, H + 1, 0.12, '#24272b', 0.5)
      const camera = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 60)
      camera.position.set(0, 0, 30)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
    })
  },

  async perks(p) {
    await p.evaluate(() => {
      const perks = [
        ['coffee', 'Coffee round', 'A cup in every hand', -4],
        ['pizza', 'Pizza time', 'Hot on the bar and the long table', 3],
        ['confetti', 'Bonus day', 'Everybody out of their chairs', -2],
        ['vinyl', 'Put a record on', 'The whole room sways', 4],
        ['whip', 'Crack the whip', 'Typing at double speed', -5],
        ['boss-key', 'Walk the floor', 'Games turn into code', 3],
      ]
      const lamp = (glow) =>
        `<svg viewBox="0 0 400 262" fill="none"><defs><radialGradient id="g${glow * 100}" cx=".5" cy="0" r="1" gradientTransform="translate(0 0) scale(1 1)"><stop stop-color="#ffc877" stop-opacity="${0.62 * glow}"/><stop offset="1" stop-color="#ffb566" stop-opacity="0"/></radialGradient></defs>
        <path d="M200 0v44" stroke="#0f1113" stroke-width="5"/><path d="M200 0v44" stroke="#50555c" stroke-width="2"/>
        <path d="M140 96 30 262h340L260 96Z" fill="url(#g${glow * 100})"/>
        <ellipse cx="200" cy="97" rx="26" ry="11" fill="${['#4b4e53', '#d49a58', '#fff0c9'][glow * 2]}"/>
        <path d="M188 44h24l6 16c26 5 42 20 44 37H138c2-17 18-32 44-37Z" fill="#121416" stroke="#5a6068" stroke-width="1.500"/></svg>`
      const gears = [
        [1, '60', 'while you look at it'],
        [0.5, '30', 'beside your other work'],
        [0, '0', 'when it is out of sight'],
      ]
      document.body.innerHTML =
        '<div class="card" id="perks"><div class="drawer">' +
        perks
          .map(
            ([id, name, note, turn]) =>
              `<div><img src="/assets/treats/treat-${id}.webp" style="rotate:${turn}deg"><strong>${name}</strong><small>${note}</small></div>`,
          )
          .join('') +
        '</div><div class="lamps">' +
        gears
          .map(
            ([glow, n, note]) =>
              `<div class="lamp">${lamp(glow)}<strong>${n} <em>fps</em></strong><small>${note}</small></div>`,
          )
          .join('') +
        '</div></div>'
    })
  },
}
try {
  const wanted = process.argv.slice(2)
  await Promise.all(
    Object.entries(cards)
      .filter(([name]) => !wanted.length || wanted.includes(name))
      .map(async ([name, compose]) => {
        const p = await page(browser, { width: 1200, height: 900, scale: 2 })
        await p.goto('https://office.test/scripts/cards.html')
        await compose(p)
        await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth))
        const file = `${OUT}/${name}.png`
        await p.locator('.card').screenshot({ path: file, omitBackground: true })
        execFileSync('cwebp', [
          '-quiet',
          '-q',
          '84',
          '-m',
          '6',
          '-resize',
          '2000',
          '0',
          file,
          '-o',
          `assets/readme/${name}.webp`,
        ])
        console.log(name)
      }),
  )
} finally {
  await browser.close()
}
