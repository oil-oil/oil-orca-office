import {
  group,
  box,
  ball,
  cylinder,
  rod,
  ring,
  bake,
  metal,
  lit,
  ivory,
  ink,
  navy,
  silver,
  peach,
  mint,
  oak,
  bronze,
  plum,
  aqua,
  cup,
} from './geometry.mjs'
const snow = '#fffdfb',
  dark = '#25223b',
  red = '#fb5839',
  bluet = '#438dbe',
  honey = '#ffce91'
function face(a, b) {
  let i = b.i,
    c = b.c,
    m = i === 10 || i === 12
  box(a, 0, 0, 0, 1.5, 1.26, 1.23, c, i === 12 ? 0.32 : 0.535)
  for (let d of [-1, 1]) {
    if ([0, 3].includes(i)) {
      let ear = group(a, d * 0.48, 0.6, 0)
      ear.rotation.z = -d * 0.32
      cylinder(ear, 0, 0, 0, 0.068, 0.59, c, 0.32, 4).rotation.y = 0.76
      cylinder(ear, 0, 0.04, 0.105, 0.032, 0.36, '#ff9a86', 0.199, 4).rotation.y = 0.76
    }
    if (i === 1) {
      let ear = group(a, d * 0.335, 0.72, 0)
      ear.rotation.z = -d * 0.18
      ball(ear, 0, 0, 0, 0.205, 0.52, 0.16, c)
      ball(ear, 0, 0.07, 0.08, 0.126, 0.373, 0.1, '#ffbfcd')
    }
    if ([2, 7, 11].includes(i)) {
      ball(a, d * 0.56, 0.52, -0.035, 0.254, 0.243, 0.183, i === 2 ? ink : c)
      ball(a, d * 0.566, 0.54, 0.056, 0.152, 0.146, 0.123, i === 2 ? '#4f4355' : '#ffb49d')
    }
    if (i === 11) {
      let h = group(a, d * 0.31, 0.59, -0.115)
      rod(h, [0, 0, 0], [0.12 * d, 0.42, 0], 0.063, '#754b36')
      rod(h, [d * 0.08, 0.21, 0], [d * 0.28, 0.32, 0], 0.055, '#754b36')
      ball(h, 0.12 * d, 0.42, 0, 0.064, 0.064, 0.064, '#754b36')
    }
    if (i === 5) ball(a, d * 0.662, 0.138, 0.205, 0.22, 0.545, 0.28, '#41509a').rotation.z = d * 0.2
    if (i === 6) {
      for (let j = 0; j < 3; j++)
        ball(a, d * (j * 0.215 + 0.106), -0.464, 0.381 - j * 0.12, 0.153, 0.216, 0.255, c)
    }
    if (i === 8) cylinder(a, d * 0.43, 0.587, 0, 0.018, 0.434, '#f6e9ac', 0.14).rotation.z = -0.42 * d
    if (i === 9) {
      ball(a, d * 0.34, 0.58, 0.16, 0.23, 0.238, 0.227, snow)
      ball(a, d * 0.34, 0.586, 0.354, 0.115, 0.134, 0.068, ink)
      ball(a, d * 0.31, 0.63, 0.413, 0.035, 0.035, 0.022, snow)
      let k = group(a, d * 0.917, 0.05, 0.21)
      k.rotation.z = -0.45 * d
      rod(k, [0, -0.4, 0], [0, 0.1, 0], 0.09, c)
      ball(k, 0, 0, 0, 0.248, 0.23, 0.187, c)
      for (let j of [-1, 1]) ball(k, j * 0.127, 0.151, 0, 0.095, 0.191, 0.113, c).rotation.z = -j * 0.4
    }
    if (i === 12) box(a, d * 0.75, 0.025, 0, 0.19, 0.46, 0.45, '#3287ab', 0.095)
  }
  if (i === 0)
    for (let j of [-1, 0, 1])
      ball(a, j * 0.22, 0.446, 0.443, 0.066, j ? 0.113 : 0.168, 0.06, '#d87532').rotation.x = -0.766
  if (i === 4) {
    for (let d of [-1, 1])
      ball(a, 0.08 * d, 0.64, 0, 0.103, 0.242, 0.078, '#ffb932').rotation.z = -d * 0.6
  }
  if (i === 10) {
    cylinder(a, 0, 0.73, -0.19, 0.03, 0.447, c, 0.206).rotation.z = -0.38
    ball(a, 0, -0.265, 0.461, 0.553, 0.346, 0.187, ivory)
    for (let d of [-1, 1])
      ball(a, d * 0.473, 0.2, 0.515, 0.207, 0.113, 0.066, snow).rotation.z = d * 0.29
  }
  if (i === 12) {
    cylinder(a, 0, 0.7, 0, 0.032, 0.27, dark)
    ball(a, 0, 0.847, 0, 0.103, 0.103, 0.103, peach)
    box(a, 0, 0.012, 0.563, 1.26, 0.803, 0.204, '#16263f', 0.1)
  }
  if ([0, 3, 5, 11].includes(i)) ball(a, 0, -0.255, 0.482, 0.54, 0.317, 0.178, ivory)
  if (i === 5) ball(a, 0, 0.1, 0.529, 0.185, 0.436, 0.115, ivory)
  if (i === 3) {
    for (let d of [-1, 1])
      ball(a, 0.475 + d * 0.109, 0.454, 0.406, 0.146, 0.11, 0.11, '#ffdc47').rotation.z = d * 0.51
    ball(a, 0.475, 0.454, 0.514, 0.074, 0.074, 0.074, peach)
  }
  if (i === 8) {
    for (let [z, q, m] of [
      [0.49, 0.53, snow],
      [0.637, 0.349, '#319dbf'],
      [0.71, 0.27, ink],
    ])
      ball(a, 0, 0.03, z, q, q, 0.154, m)
    ball(a, -0.105, 0.164, 0.855, 0.084, 0.084, 0.034, snow)
    ball(a, 0.111, -0.026, 0.872, 0.042, 0.042, 0.022, snow)
  }
  for (let d of [-1, 1]) {
    if (i === 2) ball(a, d * 0.32, 0.039, 0.576, 0.221, 0.231, 0.086, ink).rotation.z = d * 0.37
    if (i !== 8 && i !== 9) {
      let x = d * (i === 10 ? 0.226 : 0.296),
        y = i === 10 ? -0.036 : 0.04,
        z = i === 2 ? 0.683 : i === 12 ? 0.681 : i === 10 ? 0.66 : 0.623
      let col = i === 12 ? '#68fff8' : i === 2 ? snow : ink
      if (b.s === 2) ring(a, x, y, z, 0.09, 0.022, col, Math.PI)
      else {
        ball(a, x, y, z, 0.067, 0.113, 0.043, col)
        if (i !== 12)
          ball(
            a,
            x - 0.018,
            y + 0.045,
            z + 0.037,
            0.022,
            0.024,
            0.014,
            i === 2 || i === 10 ? dark : snow,
          )
      }
    }
    if (i !== 12 && i !== 8)
      ball(a, d * 0.46, -0.134, 0.562, 0.12, 0.061, 0.049, i === 6 ? '#c94c87' : '#ff8e81').rotation.y =
        0.37 * d
  }
  if (i === 6) {
    ring(a, 0, -0.123, 0.65, 0.121, 0.055, '#ffab82')
    ball(a, 0, -0.123, 0.636, 0.081, 0.081, 0.028, dark)
  } else if (i === 4) ball(a, 0, -0.132, 0.661, 0.173, 0.101, 0.144, '#ff8d14')
  else if (i !== 8) {
    let z = i === 12 ? 0.694 : 0.662
    if (!m && i !== 9) {
      ball(a, 0, -0.093, z, 0.08, 0.056, 0.047, dark)
      for (let d of [-1, 1])
        ring(a, d * 0.06, -0.164, z, 0.061, 0.015, ink, Math.PI).rotation.z = Math.PI
    } else ring(a, 0, -0.158, z, 0.098, 0.018, i === 12 ? '#56e7ef' : ink, Math.PI).rotation.z = Math.PI
  }
  if ([0, 6].includes(i)) {
    ring(a, 0, 0.09, 0, 0.807, 0.066, navy, Math.PI)
    for (let d of [-1, 1]) {
      ball(a, d * 0.765, 0.027, 0.046, 0.155, 0.33, 0.305, navy)
      ball(a, d * 0.86, 0.03, 0.048, 0.097, 0.219, 0.196, i ? peach : mint)
    }
  }
  if (i === 7) {
    for (let d of [-1, 1]) ring(a, d * 0.304, 0.049, 0.661, 0.213, 0.032, '#9e5934')
    rod(a, [-0.08, 0.064, 0.665], [0.08, 0.064, 0.665], 0.022, '#9e5934')
  }
}
function clapper(p, x, y, z, k = 1) {
  let a = group(p, x, y, z)
  a.scale.setScalar(k)
  box(a, 0, 0, 0, 1.037, 0.627, 0.112, ink, 0.034)
  for (let j = 0; j < 3; j++)
    box(a, -0.102, -0.007 - j * 0.108, 0.058, 0.695 - j * 0.135, 0.036, 0.011, ivory, 0)
  for (let j = 0; j < 2; j++) {
    let k = group(a, -0.512, 0.236 + j * 0.166, 0)
    k.rotation.z = j * 0.326
    box(k, 0.52, 0, 0, 1.044, 0.144, 0.151, ink, 0.021)
    for (let i = 0; i < 4; i++)
      box(k, 0.129 + i * 0.254, 0, 0.084, 0.137, 0.142, 0.013, snow, 0).rotation.z = -0.36
  }
  return a
}
function propBook(p, x, y, z, k = 1) {
  let a = group(p, x, y, z)
  a.scale.setScalar(k)
  a.rotation.x = -0.473
  for (let d of [-1, 1]) {
    let b = group(a, d * 0.319, 0, 0)
    b.rotation.y = -d * 0.249
    box(b, 0, 0, 0, 0.635, 0.824, 0.143, ivory)
    box(b, 0, 0, 0.074, 0.667, 0.88, 0.079, mint)
    for (let j = 0; j < 2; j++)
      box(b, 0, 0.246 - j * 0.106, 0.119, 0.451 - j * 0.146, 0.04, 0.014, ivory, 0)
  }
  return a
}
function file(p, x, y, z, c) {
  let a = group(p, x, y, z)
  box(a, 0, 0, 0, 0.866, 0.931, 0.113, c)
  box(a, 0, 0.009, 0.057, 0.74, 0.76, 0.032, snow)
  for (let j = 0; j < 3; j++) box(a, 0, 0.232 - j * 0.152, 0.08, 0.52, 0.058, 0.014, j ? navy : peach, 0)
  box(a, 0, 0.471, 0.049, 0.363, 0.137, 0.14, metal(silver))
  return a
}
function rig(parent, b, worker = false) {
  let root = group(parent),
    body = group(root),
    torso = group(body),
    head = group(body, 0, 1.906, 0),
    arms = [],
    feet = []
  for (let d of [-1, 1]) {
    let arm = group(body, d * 0.384, 1.091, 0.011)
    arms.push(arm)
    let foot = group(root, d * 0.24, 0.583, 0)
    feet.push(foot)
  }

  return { b, root, body, torso, head, arms, feet, worker }
}
function pack(q) {
  for (let e of [q.head, q.torso, ...q.feet, ...q.arms]) bake(e, false)
  return q
}
function resident(b, world) {
  let q = rig(world, b),
    { root, torso, head, arms, feet } = q,
    i = b.i,
    c = b.c
  let coat = [
    navy,
    plum,
    '#257c81',
    peach,
    '#e5773b',
    bluet,
    '#bb478f',
    mint,
    '#2c7e69',
    '#f49529',
    navy,
    '#4068a9',
    '#446797',
  ][i]
  face(head, b)
  head.rotation.x = -0.18
  ball(torso, 0, 0.936, 0, 0.506, 0.609, 0.427, coat)
  ball(torso, 0, 1.27, 0, 0.454, 0.155, 0.406, ivory)
  if ([3, 5, 10, 11, 12].includes(i)) {
    box(torso, 0, 0.927, 0.383, 0.58, 0.537, 0.107, ivory, 0.046)
    box(torso, 0.001, 0.953, 0.451, 0.383, 0.158, 0.051, b.c)
  }
  for (let [j, d] of [-1, 1].entries()) {
    let a = arms[j],
      foot = feet[j]
    rod(a, [0, 0, 0], [d * 0.18, -0.292, 0.39], 0.149, coat)
    ball(a, d * 0.179, -0.306, 0.422, 0.17, 0.182, 0.171, c)
    cylinder(foot, 0, -0.195, 0, 0.145, 0.44, coat)
    ball(foot, 0, -0.391, 0.093, 0.209, 0.191, 0.283, i === 2 ? ink : ivory)
  }
  if (i === 0) {
    for (let a of arms) a.rotation.x = -0.62
  }
  if (i === 1) clapper(torso, 0.049, 1.026, 0.653, 1.043).rotation.z = -0.112
  if (i === 2) {
    propBook(torso, 0, 1.059, 0.666, 1.032)
  }
  if (i === 3) {
    let p = arms[0]
    rod(p, [-0.057, -0.485, 0.5], [-0.817, 0.291, 0.59], 0.044, oak)
    ball(p, -0.826, 0.33, 0.598, 0.076, 0.182, 0.067, peach).rotation.z = 0.605
    let a = arms[1]
    ball(a, 0.177, -0.236, 0.621, 0.403, 0.283, 0.081, honey)
    for (let j = 0; j < 4; j++)
      ball(a, -0.07 + j * 0.133, -0.193, 0.711, 0.062, 0.074, 0.02, [red, mint, plum, ivory][j])
  }
  if (i === 4) rod(arms[0], [-0.136, -0.327, 0.409], [-1.333, 0.494, 0.174], 0.026, ink)
  if (i === 5 || i === 9) cup(arms[1], 0.193, -0.32, 0.533, i === 9 ? ivory : '#ffbc54', 1.135)
  if (i === 6) {
    for (let d of [-1, 1]) ball(torso, d * 0.668, 1.056, 0.519, 0.185, 0.195, 0.323, c)
  }
  if (i === 7) file(torso, 0, 1.001, 0.541, '#209d91').rotation.z = -0.114
  if (i === 8) {
    ring(arms[1], 0.32, 0.033, 0.544, 0.251, 0.042, navy)
    rod(arms[1], [0.186, -0.336, 0.47], [0.306, -0.21, 0.543], 0.053, navy)
  }
  if (i === 10) {
    let a = arms[1]
    rod(a, [0.166, -0.276, 0.453], [0.49, 0.649, 0.282], 0.125, navy)
    ball(a, 0.515, 0.734, 0.298, 0.231, 0.246, 0.186, ivory)
    for (let j = 0; j < 3; j++)
      ball(a, 0.379 + j * 0.127, 0.858 + (j % 2) * 0.061, 0.306, 0.067, 0.165, 0.106, ivory)
    a = arms[0]
    rod(a, [-0.161, -0.314, 0.443], [-0.602, 0.358, 0.386], 0.053, oak)
    let f = group(a, -0.662, 0.519, 0.391)
    cylinder(f, 0, 0, 0, 0.403, 0.133, '#ffb316', 0.403, 32).rotation.x = Math.PI / 2
    box(f, 0, 0.088, 0.082, 0.103, 0.312, 0.063, ink)
    ball(f, 0, -0.162, 0.082, 0.064, 0.063, 0.029, ink)
  }
  if (i === 11) {
    let a = arms[0]
    box(a, -0.211, -0.127, 0.511, 0.443, 0.503, 0.065, '#ffcf51')
    box(a, -0.212, -0.105, 0.556, 0.231, 0.07, 0.03, oak)
  }
  if (i === 12) {
    let a = arms[0]
    box(a, -0.128, -0.21, 0.582, 0.384, 0.537, 0.187, navy)
    box(a, -0.128, -0.159, 0.68, 0.302, 0.267, 0.041, aqua)
    cylinder(a, -0.208, 0.168, 0.555, 0.024, 0.391, ink)
  }
  return pack(q)
}
function agent(b, parent) {
  let q = rig(parent, b, true),
    { torso, head, arms, feet } = q,
    j = b.j,
    c = b.c
  const orange = '#ff763c',
    apricot = '#ffad63',
    sea = '#18978b',
    blue = '#4b5ceb',
    night = '#2e335c',
    shell = '#fbebc6'
  let coat = [orange, sea, blue, night, shell, '#6c64d7'][j],
    shoe = [oak, navy, '#f2714d', '#7f8cfb', '#5c4f75', '#394590'][j]
  if (j === 4) box(torso, 0, 0.914, 0, 0.933, 0.901, 0.709, shell, 0.15)
  else ball(torso, 0, 0.926, 0, 0.511, 0.573, 0.448, coat)
  for (let [r, d] of [-1, 1].entries()) {
    let arm = arms[r],
      boot = feet[r]
    rod(arm, [0, 0, 0], [d * 0.216, -0.281, 0.428], 0.139, coat)
    ball(arm, d * 0.219, -0.29, 0.411, 0.177, 0.174, 0.171, j === 0 ? apricot : j === 4 ? navy : snow)
    cylinder(boot, 0, -0.217, 0, 0.143, 0.455, coat)
    box(boot, 0, -0.408, 0.09, 0.387, 0.337, 0.574, shoe, 0.145)
    box(boot, 0, -0.538, 0.093, 0.38, 0.078, 0.534, j === 4 ? ink : ivory, 0.037)
  }
  function eyes(y, z, col = ink, w = 0.225) {
    for (let d of [-1, 1]) {
      ball(head, d * w, y, z, 0.069, 0.122, 0.047, col)
      ball(head, d * w - 0.019, y + 0.045, z + 0.044, 0.024, 0.026, 0.013, snow)
      ball(head, d * (w + 0.162), y - 0.127, z - 0.044, 0.094, 0.052, 0.031, '#ff9284')
    }
    ring(head, 0, y - 0.066, z + 0.039, 0.096, 0.022, col, Math.PI).rotation.z = Math.PI
  }
  switch (j) {
    case 5:
      ball(head, 0, 0, 0, 0.78, 0.72, 0.65, '#7062d8')
      ball(head, 0, -0.08, 0.27, 0.676, 0.565, 0.416, '#e3f6ff')
      eyes(-0.07, 0.644, night)
      for (let d of [-1, 1]) {
        let wing = group(head, d * 0.63, 0.26, 0)
        wing.rotation.z = -d * 0.55
        ball(wing, 0, 0.11, 0, 0.27, 0.56, 0.19, '#4d92f5')
        ball(wing, 0, 0.18, 0.12, 0.17, 0.35, 0.095, '#75e3f6')
      }
      for (let [p, y, z, k] of [
        [head, 0.5, 0.56, 0.29],
        [torso, 0.88, 0.49, 0.39],
      ]) {
        for (let d of [-1, 1]) {
          ball(p, 0, y, z, k * 0.32, k, k * 0.29, '#79f7f8').rotation.z = d * 1.57
          ball(p, 0, y, z, k * 0.32, k, k * 0.29, ivory)
        }
      }
      break
    case 0:
      for (let k = 0; k < 13; k++) {
        let a = (k * Math.PI * 2) / 13,
          z = group(head)
        z.rotation.z = a
        box(z, 0, 0.728, 0, 0.243, k % 2 ? 0.55 : 0.674, 0.348, k % 2 ? orange : '#ef5827', 0.115)
      }
      ball(head, 0, 0, 0, 0.746, 0.727, 0.619, orange)
      ball(head, 0, -0.047, 0.31, 0.616, 0.564, 0.393, '#ffdea0')
      eyes(-0.04, 0.658)
      for (let d of [-1, 1])
        ball(head, d * 0.331, 0.245, 0.595, 0.084, 0.027, 0.034, oak).rotation.z = -d * 0.23
      ring(torso, 0, 1.312, 0.007, 0.436, 0.095, '#ad322b').rotation.x = 1.571
      clapper(torso, 0, 0.793, 0.674, 0.941).rotation.z = 0.093
      break
    case 1:
      box(head, 0, 0, 0, 1.654, 1.407, 1.27, snow, 0.52)
      box(head, 0, -0.023, 0.473, 1.512, 1.108, 0.574, metal('#173d49'), 0.282)
      for (let d of [-1, 1]) {
        for (let k of [-1, 1])
          box(head, d * 0.289, k * 0.089, 0.777, 0.277, 0.081, 0.054, aqua, 0.026).rotation.z =
            -k * d * 0.754
        cylinder(head, 0.819 * d, 0, 0.005, 0.313, 0.177, metal(sea)).rotation.z = Math.PI / 2
        cylinder(head, 0.913 * d, 0, 0.005, 0.189, 0.057, snow).rotation.z = Math.PI / 2
      }
      box(head, 0, 0.641, 0.205, 0.426, 0.16, 0.421, sea, 0.065)
      box(head, 0, -0.241, 0.769, 0.223, 0.045, 0.031, aqua)
      let pad = group(torso, 0, 0.861, 0.647)
      pad.rotation.x = -0.204
      box(pad, 0, 0, 0, 1.154, 0.686, 0.091, navy, 0.045)
      box(pad, 0, 0, 0.058, 1.023, 0.568, 0.047, '#0b3548')
      for (let i = 0; i < 4; i++) {
        box(
          pad,
          -0.26 + i * 0.041,
          0.175 - i * 0.112,
          0.094,
          0.318 + i * 0.061,
          0.045,
          0.018,
          i % 2 ? mint : aqua,
          0,
        )
        box(pad, 0.266, 0.168 - i * 0.114, 0.094, 0.219, 0.037, 0.015, i % 2 ? ivory : '#ffb848', 0)
      }
      break
    case 2:
      ball(head, 0, 0, 0, 0.723, 0.767, 0.66, blue)
      ball(head, 0, -0.097, 0.32, 0.638, 0.566, 0.401, ivory)
      for (let d of [-1, 1]) {
        ball(head, d * 0.298, 0.074, 0.591, 0.331, 0.295, 0.157, bronze)
        ball(head, d * 0.298, 0.074, 0.676, 0.262, 0.229, 0.112, metal('#2a3d75'))
        ball(head, d * 0.298 - 0.066, 0.124, 0.766, 0.082, 0.055, 0.018, aqua)
        box(head, d * 0.68, 0.063, 0.036, 0.133, 0.297, 0.506, bronze, 0.056)
        let jet = group(torso, d * 0.598, 0.983, -0.24)
        cylinder(jet, 0, 0, 0, 0.201, 0.843, silver)
        cylinder(jet, 0, 0.562, 0, 0.027, 0.32, red, 0.201)
        cylinder(jet, 0, -0.516, 0, 0.179, 0.183, navy, 0.223)
        ball(jet, 0, -0.742, 0, 0.123, 0.263, 0.117, lit('#ffab37'))
      }
      cylinder(head, 0, -0.202, 0.739, 0.046, 0.261, bronze, 0.176, 5).rotation.x = Math.PI / 2
      let cap = ring(head, 0, 0.946, 0, 0.483, 0.044, metal(bronze))
      cap.rotation.x = 1.26
      box(torso, 0, 0.883, 0.419, 0.505, 0.453, 0.137, ivory)
      for (let d of [-1, 1])
        box(torso, d * 0.09, 0.904, 0.497, 0.106, 0.288, 0.029, blue).rotation.z = d * 0.528
      break
    case 3:
      for (let d of [-1, 1]) {
        let ear = group(head, d * 0.363, 0.75, -0.073)
        ear.rotation.z = d === 1 ? -0.54 : 0.12
        ball(ear, 0, 0.048, 0, 0.207, 0.624, 0.181, night)
        ball(ear, 0, 0.077, 0.111, 0.127, 0.46, 0.097, '#8193ff')
      }
      ball(head, 0, 0, 0, 0.793, 0.703, 0.678, night)
      ball(head, 0, -0.088, 0.379, 0.652, 0.526, 0.359, '#ecf2ff')
      eyes(-0.084, 0.702, night)
      ring(head, 0, 0.451, 0.575, 0.147, 0.047, '#ffcb51', 4.251).rotation.z = 1.143
      for (let d of [-1, 1]) {
        ball(head, d * 0.741, -0.041, 0.067, 0.193, 0.383, 0.302, '#7286fb')
        ball(head, d * 0.828, -0.038, 0.124, 0.124, 0.264, 0.201, ivory)
      }
      ring(torso, 0, 1.316, 0, 0.444, 0.098, '#829dff').rotation.x = Math.PI / 2
      let mail = group(torso, 0, 0.851, 0.569)
      mail.rotation.z = 0.126
      box(mail, 0, 0, 0, 1.067, 0.647, 0.101, '#ffcb57')
      for (let d of [-1, 1]) rod(mail, [d * 0.497, 0.264, 0.06], [0, -0.07, 0.06], 0.026, '#c57539')
      ball(mail, 0, -0.07, 0.077, 0.116, 0.116, 0.024, '#f45c43')
      break
    case 4:
      box(head, 0, 0, 0, 1.661, 1.386, 1.131, shell, 0.166)
      box(head, 0, 0.04, 0.541, 1.435, 1.081, 0.191, '#988ca2', 0.091)
      box(head, 0, 0.059, 0.612, 1.329, 0.976, 0.17, metal('#202735'), 0.081)
      for (let d of [-1, 1]) {
        box(head, -0.235, 0.061 + d * 0.107, 0.716, 0.362, 0.084, 0.055, aqua, 0.012).rotation.z =
          -d * 0.628
        box(head, 0.777 * d, 0.055, 0, 0.306, 0.691, 0.672, '#8974d7', 0.117)
        for (let k = 0; k < 3; k++)
          box(head, d * 0.931, -0.092 + k * 0.149, 0.011, 0.041, 0.057, 0.343, navy)
      }
      box(head, 0.266, -0.153, 0.718, 0.364, 0.09, 0.056, aqua)
      box(head, 0.424, -0.565, 0.594, 0.248, 0.059, 0.036, red)
      box(torso, 0, 0.896, 0.357, 0.763, 0.247, 0.079, navy)
      box(torso, -0.103, 0.897, 0.405, 0.451, 0.058, 0.013, '#9485df')
      let wrench = group(arms[1], 0.321, -0.132, 0.471)
      wrench.rotation.z = -0.353
      box(wrench, 0, 0, 0, 0.159, 0.81, 0.137, metal(silver))
      ring(wrench, 0, 0.432, 0, 0.194, 0.081, metal(silver), 4.711).rotation.z = 2.38
      ball(wrench, 0, -0.381, 0, 0.103, 0.138, 0.1, plum)
  }
  return pack(q)
}

export function figure(spec, parent) {
  const q = spec.agent
    ? agent({ j: spec.shape, c: spec.color }, parent)
    : resident({ i: spec.shape, c: spec.color }, parent)
  q.head.rotation.x = -0.18
  q.head.name = 'Head'
  q.body.name = 'Body'
  q.arms[0].name = 'Left'
  q.arms[1].name = 'Right'
  return q.root
}
