import * as T from '../assets/vendor/three.mjs'
import { figure } from './figures.mjs'
import { cylinder, box, group, bake } from './geometry.mjs'
import { skeleton, solveRig, animate } from './pose.mjs'
import { floorY, SHADOW_DEPTH } from './plan.mjs'
export { floorY }
const base = new URL('../assets/models/', import.meta.url)
const manager = new T.LoadingManager()
manager.setURLModifier((url) => {
  if (url.startsWith('blob:') || url.startsWith('data:')) return url
  const resource = new URL(url, base)
  if (
    !resource.href.startsWith(base.href) &&
    !resource.href.startsWith(new URL('../assets/vendor/draco/', import.meta.url).href)
  )
    throw Error('External resources are not allowed')
  return resource.href
})
const decoder = new T.DRACOLoader(manager)
  .setDecoderPath(new URL('../assets/vendor/draco/', import.meta.url).href)
  .setWorkerLimit(4)
const loader = new T.GLTFLoader(manager).setDRACOLoader(decoder)
const cache = new Map(),
  rigs = new Map(),
  strides = new Map()
export async function registry() {
  return (await fetch(new URL('manifest.json', base))).json()
}
function asset(file) {
  if (!file || !/^[a-z0-9_./-]+\.glb$/i.test(file) || file.includes('..') || file.startsWith('/'))
    throw Error('Invalid model path')
  if (!cache.has(file)) cache.set(file, loader.loadAsync(new URL(file, base).href))
  return cache.get(file)
}

// Transfer the source joint's change in rotation to each sculpt's own rest
// orientation. Copying the source's translations would change limb lengths.
function walkFor(root, shared) {
  const clip = shared?.animations[0]?.clone()
  if (!clip) return
  clip.tracks = clip.tracks.filter((track) => {
    const [name, prop] = track.name.split('.')
    const from = shared.scene.getObjectByName(name)
    const to = root.getObjectByName(name)
    if (prop !== 'quaternion' || !from?.isBone || !to?.isBone) return false
    const offset = to.quaternion.clone().multiply(from.quaternion.clone().invert())
    const sample = offset.clone()
    for (let i = 0; i < track.values.length; i += 4) {
      sample.fromArray(track.values, i).premultiply(offset).normalize().toArray(track.values, i)
    }
    return true
  })
  if (clip.tracks.length >= 10) return clip
}

// The soles are the only vertices that can touch the floor during the walk.
// Track them after skinning. Measuring a rest-pose box once leaves the figure
// hovering on the back step, especially for short legs.
function contact(root, bounds) {
  const point = new T.Vector3()
  const meshes = []
  const threshold = bounds.min.y + (bounds.max.y - bounds.min.y) * 0.145
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    const vertices = []
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y < threshold) vertices.push(i)
    }
    if (vertices.length) meshes.push({ mesh, vertices })
  })
  if (!meshes.length) return
  return (body) => {
    body.updateMatrixWorld(true)
    let low = Infinity
    for (const { mesh, vertices } of meshes) {
      for (const i of vertices) {
        const y = mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y
        if (y < low) low = y
      }
    }
    return low - body.matrixWorld.elements[13]
  }
}
export function displayHeight(spec) {
  return spec.agent ? 2.16 : 2.56
}

/** A paper cup with a lid and sleeve, resting on y. */
export function takeaway(p, y = 0) {
  cylinder(p, 0, y + 0.15, 0, 0.115, 0.3, '#f6f1e7', 0.085, 18)
  cylinder(p, 0, y + 0.15, 0, 0.116, 0.13, '#8a5a38', 0.103, 18)
  cylinder(p, 0, y + 0.315, 0, 0.122, 0.035, '#26282b', 0.122, 18)
  cylinder(p, 0, y + 0.335, 0, 0.09, 0.02, '#26282b', 0.1, 18)
}
export function slice(p, y = 0) {
  cylinder(p, 0, y + 0.02, 0.04, 0.24, 0.035, '#c98a43', 0.24, 3)
  cylinder(p, 0, y + 0.042, 0.05, 0.19, 0.014, '#efc25d', 0.19, 3)
  for (const [x, z] of [
    [0, 0.12],
    [-0.06, 0],
    [0.07, 0.01],
  ])
    cylinder(p, x, y + 0.052, z, 0.036, 0.01, '#a83b28', 0.036, 12)
  box(p, 0, y + 0.03, -0.08, 0.36, 0.05, 0.05, '#b5762f', 0.02)
}

// Metres covered by one cycle, so the walking pace always matches the feet.
function strideOf(file, root, bones, live, clip, scale) {
  if (strides.has(file)) return strides.get(file)
  const foot = bones.find((b) => b.name === 'LeftFoot'),
    p = new T.Vector3()
  let low = Infinity,
    high = -Infinity
  for (let i = 0; i < 24; i++) {
    live.update('stand', 0, { walk: 1, phase: i / 24, snap: true })
    root.updateMatrixWorld(true)
    const z = foot.getWorldPosition(p).z
    low = Math.min(low, z)
    high = Math.max(high, z)
  }
  const stride = clip ? Math.max(0.5, (high - low) * 2) : scale
  strides.set(file, stride)
  return stride
}

const seatedPoses = new Set([
  'type',
  'mouse',
  'think',
  'raise',
  'relax',
  'sip',
  'stretch',
  'doze',
  'game',
])
// The shadow map is a few frames old, so a moving head would dip in and out of
// the shadow it cast a moment ago. People look past anything within three units
// towards the light: themselves. Walls and floors still shade them.
const REACH = 3
function withoutOwnShadow(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <shadowmap_vertex>',
      `#include <shadowmap_vertex>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[ 0 ].z -= ${(REACH / SHADOW_DEPTH).toFixed(5)};
      #endif`,
    )
  }
}
export async function model(spec, manifest) {
  let root,
    file,
    clip,
    shared = false
  try {
    file = spec.file
    let gltf
    try {
      gltf = await asset(file)
    } catch (e) {
      if (!spec.alternate) throw e
      file = spec.alternate
      gltf = await asset(file)
    }
    root = T.clone(gltf.scene)
    if (spec.sharedWalk) {
      clip = walkFor(root, await asset(manifest.walk).catch(() => null))
      shared = !!clip
    }
    clip ??= gltf.animations[0]
  } catch {
    file = ''
    root = figure({ ...spec, shape: spec.shape ?? 0, color: spec.color || '#ffbe5c' }, new T.Group())
  }
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    if (o.isSkinnedMesh) o.frustumCulled = false
    if (o.isSkinnedMesh) withoutOwnShadow(o.material)
  })
  root.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(root, true)
  const height = bounds.max.y - bounds.min.y
  const sole = contact(root, bounds)
  const body = new T.Group(),
    pivot = new T.Group()
  const scale = displayHeight(spec) / height
  body.add(pivot)
  pivot.add(root)
  pivot.scale.setScalar(scale)
  pivot.position.set(
    (-(bounds.max.x + bounds.min.x) * scale) / 2,
    -bounds.min.y * scale,
    (-(bounds.max.z + bounds.min.z) * scale) / 2,
  )
  body.updateMatrixWorld(true)
  const bones = skeleton(root)
  let live, rig
  if (bones) {
    if (!rigs.has(file)) rigs.set(file, solveRig(root, bones, displayHeight(spec) / 3.08))
    rig = rigs.get(file)
    live = animate(bones, rig, clip)
  }
  const stride = live ? strideOf(file, body, bones, live, clip, 1.2) : 1.2
  const hand = bones?.find((b) => b.name === 'RightHand') ?? root.getObjectByName('Right')
  const props = { cup: group(body), slice: group(body) }
  takeaway(props.cup, -0.06)
  slice(props.slice)
  for (const p of Object.values(props)) {
    bake(p)
    p.visible = false
  }
  const point = new T.Vector3()
  let phase = 0,
    first = true
  return {
    body,
    file,
    shared,
    posed: !!live,
    stride,
    rig,
    restHeight: height,
    restFloor: bounds.min.y,
    height: displayHeight(spec),
    seatDrop: rig?.seatDrop ?? 0.4,
    /** Lamplight on people: a hint of warmth from all around, instead of real lamps. */
    warm({ glow, lamps }) {
      root.traverse((o) => {
        const m = o.isMesh && o.material
        if (!m?.map) return
        m.emissiveMap = m.map
        m.emissive.set(glow).multiplyScalar(Math.min(0.085, lamps * 0.00146))
      })
    },
    /** Distance is the ground covered since the last frame. No distance, no walk cycle. */
    tick(
      t,
      dt,
      {
        pose = 'type',
        walk = 0,
        distance = 0,
        look = 0,
        nod = 0,
        hop = false,
        prop = '',
        groove = 0,
        leap = 0,
        rush = false,
      } = {},
    ) {
      const seated = seatedPoses.has(pose)
      phase = (phase + distance / stride) % 1
      if (live) {
        live.update(pose, dt, { walk, phase, snap: first })
        const calm = 1 - walk
        const breath = Math.sin(t * 1.7) * 0.012 * calm
        live.pitch('Spine01', breath)
        live.yaw('Head', look * calm)
        live.pitch('Head', (nod + Math.sin(t * 1.1) * 0.02) * calm)
        if (groove > 0.01) {
          // The record plays at one tempo, so the whole room moves together.
          const beat = groove * calm
          live.roll('Spine01', 0.1 * beat * Math.sin(t * 4))
          live.roll('Head', 0.13 * beat * Math.sin(t * 4 + 0.5))
          live.pitch('Head', 0.09 * beat * Math.max(0, Math.sin(t * 8)))
        }
        if (calm > 0.5) {
          if (pose === 'clap')
            for (const [side, k] of [
              ['Left', 1],
              ['Right', -1],
            ])
              live.yaw(side + 'ForeArm', 0.28 * k * Math.max(0, Math.sin(t * 15)))
          if (pose === 'type') {
            for (const [side, k] of [
              ['Left', 0],
              ['Right', 1.9],
            ]) {
              const tap = Math.max(
                0,
                Math.sin(t * (rush ? 27 : 13) + k) * (rush ? 1.5 : Math.sin(t * 2.3 + k * 2)),
              )
              live.pitch(side + 'ForeArm', -0.13 * tap)
              live.yaw(side + 'ForeArm', 0.07 * Math.sin(t * 3.1 + k))
            }
          } else if (pose === 'game' || pose === 'play') {
            // Button mashing, with the whole head following the action.
            for (const [side, k] of [
              ['Left', 0],
              ['Right', 1.3],
            ]) {
              live.pitch(side + 'ForeArm', -0.17 * Math.max(0, Math.sin(t * 24 + k)))
              live.yaw(side + 'ForeArm', 0.12 * Math.sin(t * 7 + k))
            }
            live.roll('Spine', 0.07 * Math.sin(t * 2.9))
            live.roll('Head', 0.09 * Math.sin(t * 3.7))
          } else if (pose === 'lean') live.pitch('Head', 0.1 * Math.max(0, Math.sin(t * 4.2)))
          else if (pose === 'point') live.yaw('RightArm', 0.09 * Math.sin(t * 3.6))
          else if (pose === 'mouse') live.yaw('RightForeArm', 0.1 * Math.sin(t * 2.2))
          else if (pose === 'raise') live.roll('RightArm', 0.13 * Math.sin(t * 5))
          else if (pose === 'cheer') {
            live.roll('RightArm', 0.2 * Math.sin(t * 9))
            live.roll('LeftArm', 0.2 * Math.sin(t * 9 + 1))
          } else if (pose === 'talk') live.pitch('LeftForeArm', 0.22 * Math.sin(t * 3.4))
          else if (pose === 'sip' || pose === 'standSip')
            live.pitch('RightArm', -0.16 * Math.max(0, Math.sin(t * 0.9)))
        }
      }
      first = false
      pivot.position.y = -bounds.min.y * scale
      const ground = walk > 0 ? -(sole?.(body) ?? 0) * walk : live || !seated ? 0 : -0.36
      pivot.position.y += ground + leap + (hop ? 0.22 * Math.abs(Math.sin(t * 5)) : 0)
      const held = walk < 0.5 ? prop || (pose === 'sip' || pose === 'standSip' ? 'cup' : '') : ''
      for (const [name, p] of Object.entries(props)) p.visible = name === held
      if (held && hand) {
        body.updateMatrixWorld(true)
        // Just past the fingertips, where the whole cup or slice can be seen.
        props[held].position.copy(body.worldToLocal(hand.getWorldPosition(point)))
        props[held].position.z += 0.1
        props[held].scale.setScalar(1.12)
      }
    },
    dispose() {
      body.removeFromParent()
      for (const p of Object.values(props)) p.children.forEach((o) => o.geometry?.dispose())
      root.traverse((o) => o.skeleton?.dispose())
      if (!file)
        root.traverse((o) => {
          if (o.isMesh) o.geometry.dispose()
        })
    },
  }
}
