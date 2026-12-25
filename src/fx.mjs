// Confetti and music notes. Both are pooled and cost nothing while idle.
import * as T from '../assets/vendor/three.mjs'
const COUNT = 420
const tints = ['#d8a24a', '#f3ead9', '#b5523b', '#4d7f79', '#e6c27a', '#8a94a3']

export function effects(scene) {
  const paper = new T.InstancedMesh(
    new T.PlaneGeometry(0.27, 0.15),
    new T.MeshBasicMaterial({ side: 2, toneMapped: false }),
    COUNT,
  )
  const color = new T.Color()
  for (let i = 0; i < COUNT; i++) paper.setColorAt(i, color.set(tints[i % tints.length]))
  paper.frustumCulled = false
  paper.visible = false
  scene.add(paper)
  const bits = Array.from({ length: COUNT }, () => Array.from({ length: 5 }, Math.random))
  const place = new T.Matrix4(),
    spin = new T.Quaternion(),
    axis = new T.Vector3(),
    at = new T.Vector3(),
    one = new T.Vector3(1, 1, 1)

  const notes = ['♪', '♫'].map((s) => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    g.font = '700 104px "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 12
    g.strokeStyle = '#2a211a'
    g.strokeText(s, 64, 68)
    g.fillStyle = '#ffd27a'
    g.fillText(s, 64, 68)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  })
  const sheet = new T.PlaneGeometry(0.62, 0.62)
  const tune = Array.from({ length: 9 }, (_, i) => {
    const m = new T.Mesh(sheet, notes[i % 2])
    m.visible = false
    scene.add(m)
    return m
  })

  // ---- The whip: the lash swings in, a bright arc follows, then a burst.
  const sprite = (map) =>
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    })
  const lash = new T.TextureLoader().load(
    new URL('../assets/treats/treat-whip.webp', import.meta.url).href,
  )
  lash.colorSpace = T.SRGBColorSpace
  const draw = (paint) => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    g.save()
    paint(g)
    g.restore()
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    return sprite(map)
  }
  const arc = draw((g) => {
    const a = g.createLinearGradient(40, 0, 230, 200)
    a.addColorStop(0, 'rgba(255,246,214,0)')
    a.addColorStop(0.55, 'rgba(255,226,150,.85)')
    a.addColorStop(1, 'rgba(255,255,255,1)')
    g.fillStyle = a
    g.beginPath()
    g.arc(128, 150, 116, Math.PI * 0.98, Math.PI * 1.9)
    g.arc(138, 172, 104, Math.PI * 1.86, Math.PI * 1.02, true)
    g.fill()
  })
  const crack = (g) => {
    const star = (x, y, points, outer, inner, turn = 0) => {
      g.beginPath()
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 ? inner : outer,
          a = turn + (i * Math.PI) / points
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      g.closePath()
    }
    g.lineJoin = 'round'
    for (const [r, c] of [
      [104, '#2b2320'],
      [95, '#ffd45e'],
      [72, '#fff7df'],
    ]) {
      star(128, 132, 11, r, r * 0.68, 0.2)
      g.fillStyle = c
      g.fill()
    }
    for (const [x, y, r] of [
      [32, 48, 17],
      [226, 40, 21],
      [232, 214, 14],
      [28, 220, 13],
    ]) {
      star(x, y, 4, r, r * 0.38)
      g.fillStyle = '#ffb52e'
      g.fill()
    }
    const zh = document.documentElement.lang.startsWith('zh')
    g.font = '900 ' + (zh ? 58 : 33) + 'px "PingFang SC", "Helvetica Neue", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.translate(128, 134)
    g.rotate(-0.14)
    g.fillStyle = '#d2452d'
    g.fillText(zh ? '啪！' : 'CRACK!', zh ? 8 : 0, 0)
  }
  const burst = draw(crack)
  const SIZE = 2.5
  // The handle is the pivot, and the picture is mirrored to strike leftwards.
  const whipSheet = new T.PlaneGeometry(SIZE, SIZE).translate(SIZE * 0.25, SIZE * 0.28, 0)
  const square = new T.PlaneGeometry(1, 1)
  const strikes = Array.from({ length: 14 }, () => {
    const g = new T.Group(),
      hand = new T.Group()
    const add = (parent, geometry, material) => {
      const m = new T.Mesh(geometry, material.clone())
      m.renderOrder = 20
      parent.add(m)
      return m
    }
    g.add(hand)
    const whip = add(hand, whipSheet, sprite(lash))
    hand.scale.x = -1
    const swing = add(g, square, arc),
      star = add(g, square, burst)
    star.renderOrder = 21
    g.visible = false
    scene.add(g)
    return { g, hand, whip, swing, star, on: null, at: 0 }
  })
  // Drawn over everything, so a lash is never lost behind a monitor.

  return {
    /** The burst carries a word, so paint it again in the new language. */
    relabel() {
      const g = burst.map.image.getContext('2d')
      g.save()
      g.clearRect(0, 0, 256, 256)
      crack(g)
      g.restore()
      burst.map.needsUpdate = true
    },
    /** Lash out at somebody. `at` is the moment of impact. */
    strike(target, at) {
      const s = strikes.find((s) => !s.on) ?? strikes[0]
      Object.assign(s, { on: target, at })
    },
    tick(t, acts, plan, source, camera) {
      for (const s of strikes) {
        if (!s.on) continue
        const age = t - s.at
        s.g.visible = age > -0.3
        if (age > 0.75 || s.on.dead) {
          s.on = null
          s.g.visible = false
          continue
        }
        if (!s.g.visible) continue
        s.g.quaternion.copy(camera.quaternion)
        s.g.position.set(s.on.x, s.on.y + 1.5, s.on.z)
        const wind = Math.min(1, (age + 0.3) / 0.3),
          fade = age < 0.35 ? 1 : Math.max(0, 1 - (age - 0.35) / 0.35)
        s.hand.position.set(1.75, -0.35, 0)
        s.hand.rotation.z = -1.15 + 1.75 * wind ** 3 - Math.max(0, age) * 0.35
        s.whip.material.opacity = Math.min(1, wind * 3) * fade
        s.swing.position.set(1.55, -0.1, -0.01)
        s.swing.scale.setScalar(4.4)
        s.swing.rotation.z = -0.5 + wind * 0.7
        s.swing.material.opacity = wind < 0.55 ? 0 : age < 0 ? 1 : Math.max(0, 1 - age / 0.3)
        const pop = age < 0 ? 0 : Math.min(1, age / 0.1)
        s.star.visible = age >= 0
        s.star.position.set(-0.85, 0.85, 0.02)
        s.star.scale.setScalar(1.75 * (pop + 0.25 * Math.sin(Math.PI * pop)))
        s.star.material.opacity = fade
      }
      const left = (acts.confetti ?? 0) - t
      paper.visible = left > 0
      if (paper.visible) {
        const age = 9 - left
        for (let i = 0; i < COUNT; i++) {
          const [a, b, c, d, e] = bits[i]
          const fall = 9.4 + b * 3 - (age - c * 1.6) * (1.6 + d * 1.1)
          at.set(
            (a - 0.5) * plan.width + Math.sin(t * (1 + e) + i) * 0.4,
            // Paper stops at whichever floor it reaches first.
            Math.max((e - 0.5) * plan.depth < plan.edge ? 4.36 : 0.16, fall),
            (e - 0.5) * plan.depth,
          )
          axis.set(a - 0.5, b, c - 0.5).normalize()
          spin.setFromAxisAngle(axis, fall < 0.3 ? 1.5 : t * (3 + d * 5) + i)
          place.compose(
            at,
            spin,
            fall > 9.5 + b * 3 || left < 0.6
              ? at.clone().setScalar(Math.max(0.001, Math.min(1, left)))
              : one,
          )
          paper.setMatrixAt(i, place)
        }
        paper.instanceMatrix.needsUpdate = true
      }
      const music = acts.vinyl > t
      for (const [i, m] of tune.entries()) {
        m.visible = music
        if (!music) continue
        const k = (t * 0.22 + i / tune.length) % 1
        m.position.set(
          source.x + Math.sin(t * 0.9 + i * 2) * (0.4 + k * 1.5),
          source.y + 0.3 + k * 4,
          source.z + 1 + k * 1.6,
        )
        m.scale.setScalar(Math.sin(Math.PI * k) * 1.25 + 0.001)
        m.quaternion.copy(camera.quaternion)
      }
    },
  }
}
