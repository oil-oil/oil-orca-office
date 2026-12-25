import { build } from 'esbuild'
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('assets/vendor/draco', { recursive: true })
await build({
  stdin: {
    contents: `
export {Box3, Vector3, Group, Scene, WebGLRenderer, OrthographicCamera, DirectionalLight, HemisphereLight, PointLight, PMREMGenerator, ACESFilmicToneMapping, PCFShadowMap, CanvasTexture, SRGBColorSpace, RepeatWrapping, AdditiveBlending, Shape, ExtrudeGeometry, IcosahedronGeometry, BufferGeometry, Float32BufferAttribute, TextureLoader, Fog, ShaderMaterial, InstancedBufferGeometry, InstancedBufferAttribute, CustomBlending, OneFactor, ZeroFactor, DstColorFactor, OneMinusSrcAlphaFactor, PlaneGeometry, BoxGeometry, SphereGeometry, CylinderGeometry, TorusGeometry, MeshStandardMaterial, MeshBasicMaterial, Mesh, InstancedMesh, Quaternion, Matrix4, BufferAttribute, AnimationMixer, Raycaster, Color, LoadingManager} from 'three'
export {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
export {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
export {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
export {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'
export {clone} from 'three/addons/utils/SkeletonUtils.js'
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
  outfile: 'assets/vendor/three.mjs',
})
for (const f of ['draco_decoder.wasm', 'draco_wasm_wrapper.js'])
  copyFileSync('node_modules/three/examples/jsm/libs/draco/gltf/' + f, 'assets/vendor/draco/' + f)
copyFileSync('node_modules/three/LICENSE', 'assets/vendor/THREE-LICENSE.txt')
writeFileSync(
  'assets/vendor/draco/LICENSE.txt',
  'Google Draco (glTF decoder) · Copyright The Draco Authors\n' +
    readFileSync('node_modules/playwright-core/LICENSE', 'utf8').replaceAll('\r', ''),
)
