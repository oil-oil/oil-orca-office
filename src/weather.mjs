// Snow, petals and leaves. The graphics card moves them, so they cost no
// script time at all. Outdoors only: flakes in front of the house start low
// enough that none seems to fall indoors.
import * as T from '../assets/vendor/three.mjs'
const MOST = 460
const kinds = {
  winter: { count: 460, fall: 0.75, drift: 0.35, size: 0.18, colors: ['#ffffff', '#f3f8ff'], flake: 1 },
  spring: { count: 300, fall: 0.55, drift: 0.9, size: 0.27, colors: ['#ee8fae', '#f7b0c6', '#fcd3de'] },
  autumn: { count: 110, fall: 0.6, drift: 1, size: 0.34, colors: ['#d8912f', '#c45a2c', '#e0b048'] },
}
export function weather(scene) {
  const g = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(1, 1)
  g.setAttribute('position', quad.attributes.position)
  g.setIndex(quad.index)
  const bits = Array.from({ length: MOST }, () => Array.from({ length: 6 }, Math.random))
  const attribute = (name, size) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(MOST * size), size)
    g.setAttribute(name, a)
    return a
  }
  const spot = attribute('spot', 3),
    dice = attribute('dice', 4),
    tint = attribute('tint', 3)
  bits.forEach(([, , ...rest], i) => dice.array.set(rest, i * 4))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: 2,
    uniforms: {
      time: { value: 0 },
      fall: { value: 1 },
      drift: { value: 1 },
      size: { value: 1 },
      flake: { value: 1 },
    },
    vertexShader: `
      attribute vec3 spot; attribute vec4 dice; attribute vec3 tint;
      uniform float time, fall, drift, size, flake;
      varying vec3 vTint; varying vec2 vAt; varying float vShade;
      void main() {
        float speed = fall * (0.7 + dice.y * 0.6);
        float k = fract(dice.x + time * speed / spot.z);
        vec3 p = vec3(
          spot.x + sin(time * (0.4 + dice.z * 0.5) + dice.x * 40.0) * drift - (1.0 - k) * 0.8,
          0.05 + (1.0 - k) * spot.z,
          spot.y + cos(time * (0.3 + dice.w * 0.4) + dice.y * 40.0) * drift * 0.6);
        // Grow in at the top and melt away on the ground.
        float s = size * (0.6 + dice.w * 0.8) * clamp(min(k * 8.0, (1.0 - k) * 10.0), 0.0, 1.0);
        vAt = position.xy * 2.0;
        vTint = tint;
        vShade = 1.0;
        vec4 view;
        if (flake > 0.5) {
          view = viewMatrix * vec4(p, 1.0);
          view.xy += position.xy * s;
        } else {
          // Tumble around an axis of its own.
          vec3 axis = normalize(vec3(dice.y - 0.5, dice.z + 0.05, dice.w - 0.5));
          float a = time * (1.0 + dice.z * 2.0) + dice.x * 40.0;
          vec3 v = vec3(position.x, 0.12 * (1.0 - vAt.x * vAt.x), position.y * 0.62);
          vec3 n = vec3(0.0, 1.0, 0.0);
          v = v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a));
          n = n * cos(a) + cross(axis, n) * sin(a) + axis * dot(axis, n) * (1.0 - cos(a));
          vShade = 0.78 + 0.22 * abs(n.y);
          view = viewMatrix * vec4(p + v * s, 1.0);
        }
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float flake;
      varying vec3 vTint; varying vec2 vAt; varying float vShade;
      void main() {
        float r = dot(vAt, vAt);
        float alpha = flake > 0.5
          ? smoothstep(1.0, 0.12, r)
          : 1.0 - smoothstep(0.86, 1.0, vAt.x * vAt.x + abs(vAt.y) * (0.55 + 0.45 * abs(vAt.x)));
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vTint * vShade, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const many = new T.Mesh(g, material)
  many.frustumCulled = false
  many.visible = false
  many.renderOrder = 6
  scene.add(many)
  const u = material.uniforms
  return {
    set(season, plan, night) {
      const kind = kinds[season]
      many.visible = !!kind
      if (!kind) return
      g.instanceCount = kind.count
      for (const key of ['fall', 'drift', 'size']) u[key].value = kind[key]
      u.flake.value = kind.flake ?? 0
      const R = plan.width / 2,
        F = plan.depth / 2,
        color = new T.Color()
      bits.forEach(([a, b], i) => {
        let x = (a - 0.5) * (plan.width + 36),
          z = -F - 14 + b * (plan.depth + 30)
        // Move anything over the house to the yard behind or in front.
        const inside = () => Math.abs(x) < R + 0.8 && z > -F - 0.8 && z < F + 0.8
        if (inside()) z = z < -F * 0.2 ? z - F - 6 : z + F * 1.4 + 1
        if (inside()) z = F + 1 + b * 12
        spot.array.set([x, z, z > F && Math.abs(x) < R + 2 ? 0.6 + (z - F) * 0.64 : 12], i * 3)
        color.set(kind.colors[i % kind.colors.length]).multiplyScalar(night ? 0.6 : 1)
        tint.array.set([color.r, color.g, color.b], i * 3)
      })
      spot.needsUpdate = tint.needsUpdate = true
    },
    tick(t) {
      u.time.value = t
    },
  }
}
