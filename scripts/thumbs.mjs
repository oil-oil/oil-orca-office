// Render a small portrait of every sculpt for the wardrobe and roster.
// Run `node scripts/thumbs.mjs` after adding a model, then commit assets/portraits.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
const root = resolve('.'),
  base = 'https://office.test/'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--use-angle=metal'],
})
try {
  const page = await browser.newPage()
  await page.route('**/*', (route) => {
    const path = resolve(root, new URL(route.request().url()).pathname.slice(1))
    if (path === root) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (!path.startsWith(root + sep)) return route.abort()
    return route.fulfill({ path, ...(/\.mjs$/.test(path) ? { contentType: 'text/javascript' } : {}) })
  })
  await page.goto(base)
  const shots = await page.evaluate(async () => {
    const T = await import('/assets/vendor/three.mjs')
    const { studioLights } = await import('/src/stage.mjs')
    const { themes } = await import('/src/themes.mjs')
    const { model, registry } = await import('/src/models.mjs')
    const manifest = await registry()
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(192, 192, false)
    const scene = new T.Scene()
    studioLights(scene, renderer)({ ...themes[0].light, hemi: 1, env: 0.5, power: 2.6, exposure: 1.05 })
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
    const out = {}
    for (const spec of manifest.models) {
      const actor = await model(spec, manifest)
      actor.tick(1, 0, { pose: 'stand' })
      actor.body.rotation.y = 0.32
      scene.add(actor.body)
      const h = actor.height,
        r = h * 0.31
      Object.assign(camera, { left: -r, right: r, top: r, bottom: -r })
      camera.updateProjectionMatrix()
      camera.position.set(0, h * 0.71 + 2, 20)
      camera.lookAt(0, h * 0.71, 0)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
      out[spec.id] = renderer.domElement.toDataURL('image/webp', 0.86).split(',')[1]
      actor.dispose()
    }
    return out
  })
  mkdirSync('assets/portraits', { recursive: true })
  for (const [id, data] of Object.entries(shots))
    writeFileSync('assets/portraits/' + id + '.webp', Buffer.from(data, 'base64'))
  console.log(Object.keys(shots).length + ' portraits')
} finally {
  await browser.close()
}
