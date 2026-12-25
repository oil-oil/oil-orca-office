// Pose the shared 24-joint skeleton in body space. Every sculpt rests in the
// same A-pose facing +Z but with its own bone axes and proportions, so poses are
// solved as rotations away from rest, with two-bone IK for hands and feet.
import * as T from '../assets/vendor/three.mjs'
import { DESK, SEAT } from './plan.mjs'
const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1)
const vec = (x, y, z) => new T.Vector3(x, y, z)
const euler = (x = 0, y = 0, z = 0) =>
  new T.Quaternion()
    .setFromAxisAngle(Y, y)
    .multiply(new T.Quaternion().setFromAxisAngle(X, x))
    .multiply(new T.Quaternion().setFromAxisAngle(Z, z))

export function skeleton(root) {
  const bones = []
  root.traverse((o) => {
    if (o.isBone) bones.push(o)
  })
  return bones.length >= 24 && bones.some((b) => b.name === 'Hips') ? bones : null
}

/** Measure a sculpt at rest and solve all of its office poses once. */
export function solveRig(root, bones, k) {
  const index = new Map(bones.map((b, i) => [b.name, i]))
  const rest = bones.map((b) => ({
    p: b.getWorldPosition(vec()),
    q: b.getWorldQuaternion(new T.Quaternion()),
    parent: bones.indexOf(b.parent),
  }))
  const hipParent = bones[index.get('Hips')].parent
  const armature = hipParent.getWorldQuaternion(new T.Quaternion()),
    toHip = hipParent.matrixWorld.clone().invert()
  const at = (name) => rest[index.get(name)].p
  const vertices = weights(root, bones)

  function solve({ hip, lean = [0, 0], head = 0, headRoll = 0, arms, feet }) {
    const delta = [],
      pos = []
    const [low, high] = lean
    const fixed = {
      Hips: euler(low),
      Spine02: euler(low + (high - low) * 0.4),
      Spine01: euler(low + (high - low) * 0.75),
      Spine: euler(high),
      neck: euler(high * 0.5 + head * 0.4),
      Head: euler(head, 0, headRoll),
    }
    const limb = (side, names, target, pole, end) => {
      const [a, b, c] = names.map((n) => index.get(side + n))
      const parent = rest[a].parent
      const origin = rest[a].p
        .clone()
        .sub(rest[parent].p)
        .applyQuaternion(delta[parent])
        .add(pos[parent])
      const one = rest[b].p.clone().sub(rest[a].p),
        two = rest[c].p.clone().sub(rest[b].p)
      const l1 = one.length(),
        l2 = two.length()
      const line = target.clone().sub(origin)
      const d = Math.min(line.length(), (l1 + l2) * 0.995)
      line.normalize()
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
      const off = pole.clone().addScaledVector(line, -pole.dot(line)).normalize()
      const elbow = origin
        .clone()
        .addScaledVector(line, along)
        .addScaledVector(off, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
      const hand = origin.clone().addScaledVector(line, d)
      const base = delta[parent]
      const aim = (from, to) =>
        new T.Quaternion()
          .setFromUnitVectors(from.clone().applyQuaternion(base).normalize(), to.normalize())
          .multiply(base)
      const over = new Map([
        [a, aim(one, elbow.clone().sub(origin))],
        [b, aim(two, hand.clone().sub(elbow))],
      ])
      if (end) over.set(c, end)
      return over
    }
    const override = new Map()
    for (let i = 0; i < bones.length; i++) {
      const { parent, p } = rest[i],
        name = bones[i].name
      if (parent < 0) pos[i] = name === 'Hips' ? hip.clone() : p.clone()
      else pos[i] = p.clone().sub(rest[parent].p).applyQuaternion(delta[parent]).add(pos[parent])
      const side = name.startsWith('Left') ? 'Left' : 'Right',
        s = side === 'Left' ? 1 : -1
      if (name === side + 'Arm') {
        const a = arms[s > 0 ? 0 : 1]
        for (const [k, q] of limb(side, ['Arm', 'ForeArm', 'Hand'], a.at, a.pole)) override.set(k, q)
      }
      if (name === side + 'UpLeg' && feet) {
        const target = feet(s, at(side + 'Foot'))
        for (const [k, q] of limb(
          side,
          ['UpLeg', 'Leg', 'Foot'],
          target,
          vec(s * 0.18, 0.75, 1),
          euler(0, s * 0.12),
        ))
          override.set(k, q)
      }
      delta[i] =
        override.get(i) ?? fixed[name] ?? (parent < 0 ? new T.Quaternion() : delta[parent].clone())
    }
    const world = delta.map((d, i) => d.clone().multiply(rest[i].q))
    const above = rest.map((r) => (r.parent < 0 ? armature : world[r.parent]))
    return {
      q: world.map((q, i) => above[i].clone().invert().multiply(q)),
      above,
      hip: hip.clone().applyMatrix4(toHip),
      pos,
    }
  }

  // Seat height and backrest contact depend on the sculpt, so measure the
  // skinned surface rather than guessing from its joints.
  let lift = 0
  const seated = (hip, extra) => {
    const shoulder = (s) =>
      at(s > 0 ? 'LeftArm' : 'RightArm')
        .clone()
        .sub(at('Hips'))
        .add(hip)
    return solve({
      hip,
      feet: (s, foot) => vec(foot.x * 0.92, foot.y + lift, hip.z + 0.55 * k),
      ...extra(shoulder),
    })
  }
  const down = (shoulder, s) => ({
    at: shoulder(s).add(vec(s * 0.06, -0.47, 0.3).multiplyScalar(k)),
    pole: vec(s * 0.7, -0.2, -1),
  })
  const neutral = (shoulder) => ({ arms: [1, -1].map((s) => down(shoulder, s)) })
  const hip = vec(at('Hips').x, SEAT + 0.24 * k, 0)
  for (let i = 0; i < 2; i++) {
    const pose = seated(hip, neutral)
    const back = [],
      under = []
    for (const v of vertices(pose)) {
      if (/UpLeg$/.test(v.bone) && v.z > hip.z - 0.3 * k && v.z < hip.z + 0.08 * k) under.push(v.y)
      if (/^Spine/.test(v.bone)) back.push(v.z)
    }
    under.sort((a, b) => a - b)
    back.sort((a, b) => a - b)
    hip.y += SEAT - 0.035 - (under[Math.floor(under.length * 0.08)] ?? hip.y - 0.24 * k)
    hip.z += -0.37 - (back[Math.floor(back.length * 0.04)] ?? hip.z - 0.4 * k)
  }
  // Tails and wide trouser legs can hide the real seat. Nobody perches.
  hip.y = Math.min(hip.y, at('Hips').y * 0.8)
  // Short arms move up to the edge of the chair until they reach the keys.
  const span = at('LeftArm').distanceTo(at('LeftForeArm')) + at('LeftForeArm').distanceTo(at('LeftHand'))
  const gap = at('LeftArm')
    .clone()
    .sub(at('Hips'))
    .add(hip)
    .distanceTo(vec(0.2, DESK + 0.13, 0.55))
  hip.z += Math.max(0, Math.min(0.2, gap - span * 0.98))
  // Bent ankles push heels through the carpet on some sculpts.
  for (let i = 0; i < 3; i++) {
    let low = Infinity
    for (const v of vertices(seated(hip, neutral))) low = Math.min(low, v.y)
    lift -= low
  }
  const key = (s, x = 0.2, z = 0.55, y = 0.13) => ({
    at: vec(s * x, DESK + y, z),
    pole: vec(s * 1, -0.7, -0.3),
  })
  const both = (f) => [f(1), f(-1)]
  const stand = at('Hips').clone()
  const upright = (extra) => {
    const shoulder = (s) => at(s > 0 ? 'LeftArm' : 'RightArm').clone()
    return solve({ hip: stand, ...extra(shoulder) })
  }
  const mouth = (shoulder, s, z = 0.5) => {
    const p = shoulder(s)
    return { at: vec(s * 0.24 * k, p.y + 0.02, p.z + z * k), pole: vec(s, -0.8, 0) }
  }
  const up = (shoulder, s, x = 0.2) => ({
    at: shoulder(s).add(vec(s * (x + 0.24), 0.62, 0.16).multiplyScalar(k)),
    pole: vec(s, -0.2, -0.1),
  })
  const hang = (shoulder, s) => ({
    at: shoulder(s).add(vec(s * 0.24, -0.55, 0.1).multiplyScalar(k)),
    pole: vec(s, 0, -1),
  })
  const poses = {
    type: seated(hip, () => ({ lean: [0.06, 0.2], head: 0.02, arms: both((s) => key(s)) })),
    mouse: seated(hip, () => ({ lean: [0.05, 0.16], head: 0, arms: [key(1), key(-1, 0.48, 0.52)] })),
    think: seated(hip, (sh) => ({
      lean: [0.03, 0.05],
      head: -0.1,
      headRoll: 0.1,
      arms: [key(1), mouth(sh, -1, 0.42)],
    })),
    raise: seated(hip, (sh) => ({
      lean: [0, 0.02],
      head: -0.08,
      headRoll: 0.09,
      arms: [key(1), up(sh, -1, 0.34)],
    })),
    relax: seated(hip, (sh) => ({ lean: [-0.06, -0.15], head: -0.06, arms: both((s) => down(sh, s)) })),
    sip: seated(hip, (sh) => ({ lean: [-0.04, -0.09], head: 0, arms: [down(sh, 1), mouth(sh, -1)] })),
    stretch: seated(hip, (sh) => ({ lean: [-0.06, -0.2], head: -0.2, arms: both((s) => up(sh, s)) })),
    doze: seated(hip, (sh) => ({
      lean: [0, 0.08],
      head: 0.32,
      headRoll: 0.12,
      arms: both((s) => down(sh, s)),
    })),
    stand: upright((sh) => ({ head: -0.04, arms: both((s) => hang(sh, s)) })),
    standSip: upright((sh) => ({ head: -0.02, arms: [hang(sh, 1), mouth(sh, -1)] })),
    talk: upright((sh) => ({
      lean: [0, 0.05],
      head: 0,
      arms: [
        { at: sh(1).add(vec(0.08, -0.2, 0.46).multiplyScalar(k)), pole: vec(1, -0.8, 0) },
        hang(sh, -1),
      ],
    })),
    // Shoulders over the keys, elbows out: nobody types a report like this.
    game: seated(hip, () => ({
      lean: [0.1, 0.27],
      head: -0.1,
      arms: both((s) => key(s, 0.24, 0.52, 0.15)),
    })),
    lean: upright((sh) => ({
      lean: [0, 0.36],
      head: 0.2,
      arms: [
        hang(sh, 1),
        { at: sh(-1).add(vec(0.05, -0.32, 0.36).multiplyScalar(k)), pole: vec(-1, -0.4, -0.6) },
      ],
    })),
    point: upright((sh) => ({
      lean: [0, 0.34],
      head: 0.16,
      arms: [
        hang(sh, 1),
        { at: sh(-1).add(vec(0.16, -0.06, 0.9).multiplyScalar(k)), pole: vec(-1, -0.6, 0) },
      ],
    })),
    play: upright((sh) => ({
      lean: [0, 0.16],
      head: 0.08,
      arms: both((s) => ({
        at: vec(s * 0.24 * k, sh(s).y - 0.26 * k, 0.62 * k),
        pole: vec(s, -0.6, -0.2),
      })),
    })),
    clap: upright((sh) => ({
      lean: [0, 0.04],
      head: -0.06,
      arms: both((s) => ({ at: vec(s * 0.13 * k, sh(s).y - 0.1 * k, 0.56 * k), pole: vec(s, -0.7, 0) })),
    })),
    cheer: upright((sh) => ({ head: -0.15, arms: both((s) => up(sh, s)) })),
  }
  return { index, poses, seatDrop: stand.y - hip.y, forward: hip.z }

  function weights(root, bones) {
    const list = [],
      point = vec(),
      skinned = []
    root.traverse((m) => {
      if (m.isSkinnedMesh) skinned.push(m)
    })
    for (const mesh of skinned) {
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes
      const step = Math.max(1, Math.floor(position.count / 5000))
      for (let i = 0; i < position.count; i += step) {
        const p = mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).clone(),
          mix = []
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k)
          if (w > 0.01) mix.push([bones.indexOf(mesh.skeleton.bones[skinIndex.getComponent(i, k)]), w])
        }
        mix.sort((a, b) => b[1] - a[1])
        if (mix.length) list.push({ p, mix })
      }
    }
    // Skin on the CPU against a solved pose without touching the live skeleton.
    return function* (pose) {
      const spin = pose.q.map((_, i) => {
        const above = pose.above[i].clone().multiply(pose.q[i])
        return above.multiply(rest[i].q.clone().invert())
      })
      for (const { p, mix } of list) {
        const out = vec(0, 0, 0)
        let sum = 0
        for (const [b, w] of mix) {
          out.addScaledVector(p.clone().sub(rest[b].p).applyQuaternion(spin[b]).add(pose.pos[b]), w)
          sum += w
        }
        out.divideScalar(sum)
        yield { x: out.x, y: out.y, z: out.z, bone: bones[mix[0][0]].name }
      }
    }
  }
}

/** Blend between solved poses and layer small live movements on top. */
export function animate(bones, rig, clip) {
  const { index, poses } = rig
  const current = poses.type.q.map((q) => q.clone()),
    hip = poses.type.hip.clone()
  const tracks = (clip?.tracks ?? [])
    .map((track) => [index.get(track.name.split('.')[0]), track.createInterpolant()])
    .filter(([i]) => i !== undefined)
  const step = new T.Quaternion(),
    turnBy = new T.Quaternion(),
    inverse = new T.Quaternion()
  const hips = index.get('Hips')
  let pose = poses.type,
    stride = 0
  function add(name, axis, angle) {
    const i = index.get(name)
    inverse.copy(pose.above[i]).invert()
    turnBy.setFromAxisAngle(axis, angle)
    bones[i].quaternion.premultiply(step.copy(inverse).multiply(turnBy).multiply(pose.above[i]))
  }
  return {
    /** `walk` blends the stride cycle in. It is non-zero only while travelling. */
    update(name, dt, { walk = 0, phase = 0, snap = false } = {}) {
      pose = poses[name] ?? poses.type
      const k = snap ? 1 : 1 - Math.exp(-dt * 7)
      hip.lerp(pose.hip, k)
      for (let i = 0; i < bones.length; i++) {
        current[i].slerp(pose.q[i], k)
        bones[i].quaternion.copy(current[i])
      }
      bones[hips].position.copy(hip)
      stride = walk
      if (walk > 0 && clip)
        for (const [i, track] of tracks) {
          step.fromArray(track.evaluate(phase * clip.duration))
          bones[i].quaternion.slerp(step, walk)
        }
      if (walk > 0) bones[index.get('Head')].rotateX(-0.22 * walk)
    },
    add,
    pitch: (name, angle) => add(name, X, angle),
    yaw: (name, angle) => add(name, Y, angle),
    roll: (name, angle) => add(name, Z, angle),
    get walking() {
      return stride > 0
    },
  }
}
