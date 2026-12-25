// Offline inspection sheet, rendered from the same assets, rigs and lighting as the panel.
import * as T from '../assets/vendor/three.mjs'
import { themes } from '../src/themes.mjs'
import { studioLights } from '../src/stage.mjs'
import { model, registry, floorY } from '../src/models.mjs'
import { shadow } from '../src/room.mjs'
import { cylinder, group } from '../src/geometry.mjs'
const manifest = await registry()
const agents = manifest.models.filter((m) => m.agent)
const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
renderer.setPixelRatio(1.5)
renderer.setSize(innerWidth, innerHeight, false)
const scene = new T.Scene()
studioLights(scene, renderer)(themes[0].light)
const height = 7.46,
  width = (height * innerWidth) / innerHeight
const camera = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 90)
const pitch = 0.17
camera.position.set(0, 1.14 + Math.sin(pitch) * 38, Math.cos(pitch) * 38)
camera.lookAt(0, 1.14, 0)
camera.updateMatrixWorld()
const actors = await Promise.all(agents.map((spec) => model(spec, manifest)))
for (const [i, actor] of actors.entries()) {
  const spec = agents[i]
  if (actor.file !== spec.file || !actor.shared) throw Error('Missing rig ' + spec.id)
  const x = ((i % 3) - 1) * width * 0.312,
    z = ((Math.floor(i / 3) - 0.5) * height * 0.5) / Math.sin(pitch)
  const stand = group(scene, x, 0, z)
  cylinder(stand, 0, floorY - 0.097, 0, 1.138, 0.131, spec.color, 1.099, 96)
  cylinder(stand, 0, floorY - 0.056, 0, 1.144, 0.112, '#fffaf1', 1.148, 96)
  shadow(stand, 0, floorY - 0.17, 0.1, 3.44, 3.4, 0.38)
  shadow(stand, 0, floorY + 0.003, 0.03, 2.27, 1.52, 0.54)
  shadow(stand, 0, floorY + 0.004, 0.09, 1.09, 0.85, 0.61)
  stand.add(actor.body)
  actor.body.position.y = floorY
  actor.tick(0.34 + i * 0.44, 0, { pose: i % 2 ? 'talk' : 'standSip' })
  actor.body.rotation.y = [0.16, 0.015, -0.21, 0.19, -0.04, -0.17][i]
  const point = new T.Vector3(x, -0.42, z).project(camera)
  const label = document.createElement('span')
  label.textContent = spec.en.split(' · ')[0]
  label.style.setProperty('--accent', spec.color)
  label.style.left = (point.x + 1) * 50 + '%'
  label.style.top = (1 - point.y) * 50 + '%'
  document.body.append(label)
}
renderer.shadowMap.needsUpdate = true
renderer.render(scene, camera)
canvas.dataset.loaded = String(actors.length)
