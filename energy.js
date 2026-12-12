'use strict'
// Projection of each animated emitter in the offline 1280 x 720 view plates.
// Live 3D always supplies the actual position from the active rig.
const emitters = [
  [
    [699.5, 442.8],
    [700, 439.1],
    [704, 429.8],
    [706.2, 422.5],
    [684.4, 437.2],
    [669.5, 431.7],
    [654.7, 426.2],
    [640, 420.8],
    [695, 404],
  ],
  [
    [711.3, 453.7],
    [713, 444.9],
    [717.5, 429.8],
    [728.8, 424.9],
    [693.2, 447],
    [675.4, 440.3],
    [657.6, 433.7],
    [640, 427.2],
    [709.4, 420],
  ],
  [
    [685.4, 430.7],
    [686.8, 424.1],
    [692.1, 408.4],
    [692.2, 400.2],
    [673.9, 426.4],
    [662.5, 422],
    [651.2, 417.7],
    [640, 413.4],
    [677.9, 386],
  ],
  [
    [691.6, 426.6],
    [693.1, 422.3],
    [694.7, 409.1],
    [699.4, 400.9],
    [678.5, 423.1],
    [665.6, 419.6],
    [652.8, 416.1],
    [640, 412.6],
    [681, 385.2],
  ],
  [
    [704, 437.1],
    [708.6, 424.9],
    [716, 405.8],
    [717.9, 395.6],
    [687.8, 433.5],
    [671.7, 429.8],
    [655.8, 426.1],
    [640, 422.5],
    [695.7, 401.2],
  ],
  [
    [691, 427.3],
    [692.5, 421.1],
    [693.4, 400.2],
    [700.2, 391.6],
    [678.1, 427.1],
    [665.3, 426.8],
    [652.6, 426.6],
    [640, 426.4],
    [680.3, 385.7],
  ],
]
const discharges = [],
  trialTargets = [
    { x: 0, z: 6.8, y: 1.38 },
    { x: -2.08, z: 8.55, y: 1.72 },
    { x: 2.42, z: 9.2, y: 1.31 },
    { x: 0, z: 10.5, y: 2.61 },
  ]
function trialSelection() {
  return mode === 2
    ? [trialTargets[0], trialTargets[3]]
    : trialTargets.slice(0, mode === 1 || mode === 3 ? 3 : 1)
}
function advanceFeedback(dt) {
  hit = max(0, hit - dt)
  killFlash = max(0, killFlash - dt)
  shotAge += dt
  kick = max(0, 1 - shotAge * [8.2, 5.1, 5.9, 7.2, 4.6, 6.1][mode])
  cd -= dt
  while (discharges.length && time - discharges[0].t > 0.98) discharges.shift()
}
function variation(n) {
  const h = sin(n * 216.72 + 137.31) * 45507.24
  return h - floor(h)
}
// Anchor points are copied at contact. Debris remains in the scene if the
// player moves, the host recoils or the selected projector changes.
function discharge(targets) {
  const m = mode,
    id = fireIndex,
    seed = id * 313 + m * 277
  const points = targets.map((e, i) => {
    if (testing) return { ...e, solid: true }
    const d = max(0.1, distance(e)),
      pull = min(0.26, (e.h * 0.116) / d),
      up = e.h * (1 - e.depth)
    const y = clamp(eyeY - d * p.pitch, e.h * 0.36, max(e.h * 0.38, up * 0.74))
    return {
      x: e.x + (p.x - e.x) * pull,
      z: e.z + (p.z - e.z) * pull,
      y: y + (variation(seed + i) - 0.5) * 0.135,
      solid: true,
    }
  })
  if (!points.length) {
    let d = m === 4 ? 9 : 38,
      solid = m === 4
    if (p.pitch > 0.001 && eyeY / p.pitch < d) {
      d = eyeY / p.pitch
      solid = true
    }
    for (const b of solids) {
      const angle = bearing(b),
        f = distance(b) * cos(angle),
        side = distance(b) * sin(angle)
      if (f < 0.4 || f >= d || abs(side) > b.r) continue
      const z = f - Math.sqrt(b.r * b.r - side * side)
      if (z > 0.3 && eyeY - z * p.pitch < b.h) {
        d = z
        solid = true
      }
    }
    points.push({
      x: p.x + sin(p.a) * d,
      z: p.z + cos(p.a) * d,
      y: max(0.04, eyeY - p.pitch * d),
      solid,
    })
  }
  const shot = { t: time, id, m, points, seed, blood: targets.length > 0 }
  discharges.push(shot)
  return shot
}
function impactLight() {
  let winner = null
  for (const shot of discharges) {
    const a = time - shot.t,
      q = shot.points[0]
    if (!q.solid || a > 0.68) continue
    const secondary = shot.m === 4 && a >= 0.26
    const power = secondary
      ? 76 * Math.exp(-12 * (a - 0.26))
      : [7, 22, 17, 14, 26, 14][shot.m] * Math.exp(-a * (shot.m === 4 ? 6 : 16))
    if (power > (winner?.power || 0.1))
      winner = {
        ...q,
        y: max(q.y, 0.3),
        power,
        color: secondary ? '#ff6c28' : colors[shot.m],
      }
  }
  return winner
}
// Small reusable luminous sprites, composited without canvas blur filters.
const halos = new Map()
function bloom(x, y, rx, ry, tint, alpha = 1) {
  if (alpha < 0.004 || rx < 0.15 || ry < 0.15) return
  let spot = halos.get(tint)
  if (!spot) {
    spot = document.createElement('canvas')
    spot.width = spot.height = 128
    const z = spot.getContext('2d'),
      g = z.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [k, v] of [
      [0, 'ff'],
      [0.09, 'db'],
      [0.25, '82'],
      [0.5, '32'],
      [0.72, '12'],
      [1, '00'],
    ])
      g.addColorStop(k, tint + v)
    z.fillStyle = g
    z.fillRect(0, 0, 128, 128)
    halos.set(tint, spot)
  }
  const a = c.globalAlpha
  c.globalAlpha = min(1, a * alpha)
  c.drawImage(spot, x - rx, y - ry, rx * 2, ry * 2)
  c.globalAlpha = a
}
function arcGlow(
  q,
  r,
  w,
  color,
  a = 0,
  length = 2 * Math.PI,
  flat = 1,
  rotation = 0,
) {
  c.beginPath()
  c.ellipse(q.x, q.y, r, r * flat, rotation, a, a + length)
  c.lineWidth = w
  c.strokeStyle = color
  c.stroke()
}
function showTargets() {
  c.save()
  c.globalCompositeOperation = 'lighter'
  const nodes = trialSelection()
  if (mode === 4) nodes.push(...trialTargets.slice(1, 3))
  for (let [i, t] of nodes.entries()) {
    let q = point(t.x, t.z, t.y),
      base = point(t.x, t.z),
      s = q.k * 0.31,
      v = max(0, 1 - (time - t.last) * 3.8),
      h = colors[mode]
    bloom(base.x, base.y, s * 2, s * 0.38, h, 0.52)
    line(q.x, q.y + s * 1.44, base.x, base.y, h + '66', u)
    bloom(q.x, q.y, s * (1.2 + v), s * (1.2 + v), h, 0.34 + v * 0.55)
    for (let j = 0; j < 3; j++) {
      const a = (j * 2 * PI) / 3 + time * 0.97 + i
      arcGlow(q, s * (1 + v * 0.37), u * 1.7, h, a, 1.46)
      arcGlow(q, s * 1.25, u, h + '75', -a, 0.62)
      arcGlow(q, s * 0.67, u * 1.4, '#e4f7ffae', -a, 1.9)
    }
    circle(q.x, q.y, s * 0.13, '#ffffff')
  }
  c.restore()
}
// Illuminate a whole polyline in three passes, including the central filament.
function filament(points, col, w) {
  if (w < 0.06 || points.length < 2) return
  c.beginPath()
  c.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y)
  for (const [t, m] of [
    [col + '25', 6.8],
    [col + 'a4', 2.4],
    ['#fffaf0ee', 0.85],
  ]) {
    c.strokeStyle = t
    c.lineWidth = max(0.36, w * m)
    c.stroke()
  }
}
function conduit(a, b, m, seed, age, scale, col) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    L = max(0.1, hypot(dx, dy)),
    nx = dy / L,
    ny = -dx / L
  const at = (t, displacement = 0) => ({
    x: a.x + t * dx + nx * displacement,
    y: a.y + t * dy + ny * displacement,
  })
  const fade = max(0, 1 - age / [0.118, 0.157, 0.29, 0.214, 0.18, 0.19][m])
  if (!fade && !(m === 5 && age < 0.47)) return
  c.globalAlpha = fade ** 0.7
  if (m === 0) {
    filament([a, b], col, scale * 1.62 * fade)
    for (let n of [-1, 1]) {
      const pts = []
      for (let j = 0; j <= 24; j++) {
        const t = j / 24
        pts.push(at(t, sin(t * PI) * cos(t * 13 - age * 64) * scale * n * 7))
      }
      filament(pts, col, scale * 0.61 * fade)
    }
    const bead = at(1 - fade)
    bloom(bead.x, bead.y, scale * 9, scale * 9, '#eaffff')
  } else if (m === 1) {
    for (let j = 0; j < 11; j++) {
      const theta = j * 2.4 + seed,
        range = (16 + variation(seed + j) * 74) * scale
      const end = {
        x: b.x + cos(theta) * range,
        y: b.y + sin(theta) * range * 0.76,
      }
      const t = min(1, age * 16 + variation(j + seed + 11) * 0.8 + 0.16)
      const seg = (f) => ({
        x: a.x + (end.x - a.x) * f,
        y: a.y + (end.y - a.y) * f,
      })
      filament(
        [seg(max(0, t - 0.58 * fade - 0.12)), seg(t)],
        j % 3 ? '#ff7a26' : '#ffca6b',
        scale * (0.68 + variation(j + 6)),
      )
      bloom(seg(t).x, seg(t).y, scale * 8, scale * 8, col)
    }
    filament([a, b], col, scale * fade * 1.85)
  } else if (m === 2) {
    filament([a, b], col, scale * fade ** 2 * 3.6)
    bloom(b.x, b.y, scale * 164, scale * 3.6, '#bee5ff', 0.8)
    for (let j = 0; j < 6; j++) {
      const f = (j / 6 + age * 2.3) % 1,
        q = at(f)
      arcGlow(
        q,
        (0.18 + 1 - f) * (28 + age * 50) * scale,
        1.15 * scale,
        col + 'd0',
        0,
        PI * 2,
        0.49,
        Math.atan2(dy, dx) + PI / 2,
      )
    }
  } else if (m === 3) {
    const n = max(8, min(26, Math.ceil(L / (11 * scale)))),
      phase = seed + floor(age * 27) * 149
    for (let j = 0; j < 2; j++) {
      const pts = [a]
      for (let k = 1; k < n; k++) {
        const t = k / n
        let q = at(
          t,
          scale *
            Math.sqrt(sin(t * PI)) *
            (variation(phase + k + j * 47) - 0.5) *
            (j ? 47 : 26),
        )
        pts.push(q)
        if (!j && k % 4 === 1) {
          const r = (variation(k + seed) - 0.5) * scale * 114
          filament(
            [
              q,
              at(t + 0.032, r * 0.45),
              at(t - 0.01, r * 0.6),
              at(t + 0.09, r),
            ],
            col,
            0.69 * scale * fade,
          )
        }
      }
      pts.push(b)
      filament(pts, col, (j ? 0.79 : 1.86) * scale * fade)
    }
  } else if (m === 4) {
    const h = at(min(1, 0.03 + age * 15))
    filament([a, h], col, 4.25 * scale * fade)
    bloom(h.x, h.y, 57 * scale, 57 * scale, '#ff7720')
    bloom(h.x, h.y, 25 * scale, 25 * scale, '#fff0a4')
  } else {
    for (let j = 0; j < 3; j++) {
      let pts = []
      for (let k = 0; k <= 24; k++) {
        const t = k / 24
        pts.push(
          at(
            t,
            scale *
              sin(t * PI) *
              sin(t * 8.2 + j * 2.094 - age * 29) *
              (14 + 6 * j),
          ),
        )
      }
      c.globalAlpha = fade
      filament(pts, col, scale * (j === 0 ? 2 : 1) * fade)
      const k = floor((1 - (age - 0.03 * j) / 0.35) * 24)
      if (k > 1 && k < 24) {
        c.globalAlpha = 0.78
        filament(pts.slice(k - 1, k + 2), '#ff1139', 1.68 * scale)
        bloom(pts[k].x, pts[k].y, 17 * scale, 17 * scale, '#ff2637')
      }
    }
  }
  c.globalAlpha = 1
}
// Debris follows continuous, seeded paths, projected at the current camera pose.
function scatter(q, age, m, seed, scale, burst = false) {
  if (age < 0 || age > 0.69 || !q.solid) return
  const intensity = burst ? 2.38 : [0.62, 1.38, 1.1, 0.81, 1.08, 1][m],
    col = burst ? '#ff853d' : colors[m]
  const n = burst ? 43 : [9, 25, 17, 11, 19, 15][m]
  for (let i = 0; i < n; i++) {
    const f = seed + i * 3,
      lifetime = 0.14 + variation(f + 2) * 0.53
    if (age > lifetime) continue
    const angle = i * 2.4 + seed,
      force = (0.7 + 3.6 * variation(f + 1)) * intensity,
      dx = sin(angle) * force,
      dy = (variation(f) * 1.33 - 0.33) * force + 1,
      dz = cos(angle) * force
    const sample = (t) =>
      point(q.x + t * dx, q.z + t * dz, max(0.01, q.y + t * dy - 5.34 * t * t))
    let head = sample(age),
      tail = sample(max(0, age - 0.028))
    if (head.d < 0.44 || tail.d < 0.44) continue
    c.globalAlpha = min(1, (lifetime - age) * 4.1)
    const thick = (i % 3 === 1 ? 0.65 : 1.36) * scale
    line(head.x, head.y, tail.x, tail.y, col + '5c', thick * 2.1)
    line(head.x, head.y, tail.x, tail.y, i % 5 ? col : '#fffbda', thick)
    if (i % 3 === 1) bloom(head.x, head.y, 6 * scale, 6 * scale, col, 0.84)
  }
  c.globalAlpha = 1
}
function impact(q, a, m, seed, s, burst = false) {
  if (a < 0 || a > 0.69 || q.d < 0.25 || !q.solid) return
  const col = burst ? '#ff6823' : colors[m]
  const size =
    min(1.72 * s, max(0.44 * s, q.k / 86)) *
    (burst ? 2.05 : [0.64, 1.1, 0.96, 0.78, 1.2, 0.89][m])
  const bright = Math.exp(-a * (burst ? 7.5 : 15)),
    warm = max(0, 1 - a / 0.42)
  bloom(
    q.x,
    q.y,
    size * (80 + 115 * a),
    size * (75 + 115 * a),
    col,
    bright * 0.77,
  )
  bloom(q.x, q.y, 23 * size, 23 * size, '#fffee6', bright)
  if (m === 4 && !burst && a < 0.26) {
    const burn = 0.32 + a * 2.56
    bloom(q.x, q.y, size * 40 * burn, size * 40 * burn, '#ff990f', 0.97)
    bloom(q.x, q.y, size * 15 * burn, size * 15 * burn, '#ffffc6', 0.9)
    arcGlow(q, size * (24 - 76 * a), s * 1.1, col, 0.2, PI * 2, 0.96)
  }
  if (m === 2 || burst) {
    c.globalAlpha = warm * warm
    const r = (burst ? 59 : 38) * size * (1 - Math.exp(-a * 10)) + 0.1
    arcGlow(q, r, s * 1.47, col)
    arcGlow(q, r * 0.9, s * 0.8, col + '7a')
    bloom(q.x, q.y, 125 * size, size * 5, '#ffe9c9', 0.8)
  }
  // Small convecting clouds catch the light as it fades.
  if (a > 0.025 && a < 0.58)
    for (let i = 0; i < 5; i++) {
      const angle = i * 2.4 + seed,
        r = size * (12 + a * (42 + variation(seed + i) * 44))
      c.globalAlpha = (1 - a / 0.58) * (burst ? 0.66 : 0.18)
      bloom(
        q.x + r * cos(angle) * 0.68,
        q.y - r * sin(angle) * 0.61 - a * 54 * size,
        r,
        r,
        i % 2 ? col : '#a4b8c7',
      )
    }
  c.globalAlpha = 1
}
function flare(origin, shot, s, age) {
  const { m, seed } = shot,
    col = colors[m],
    f = max(0, 1 - age / [0.081, 0.125, 0.109, 0.1, 0.147, 0.115][m])
  const [x, y] = origin,
    scale = s * [0.7, 1.07, 0.87, 0.88, 1.22, 0.95][m]
  if (f) {
    const w = scale * (0.76 + f * 0.24)
    c.globalAlpha = f ** 1.45
    bloom(x, y, w * 130, w * 115, col, 0.73)
    bloom(x, y, w * 164, w * 5.5, col, 0.69)
    bloom(x, y, w * 27, w * 22, '#fffee4', 0.9)
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + seed,
        k = w * (11 + variation(seed + i) ** 2 * 58) * (1.5 - f * 0.67)
      const dx = k * cos(a),
        dy = k * sin(a)
      c.beginPath()
      c.moveTo(x + dy * 0.09, y - dx * 0.09)
      c.lineTo(x + dx, y + dy)
      c.lineTo(x - dy * 0.09, y + dx * 0.09)
      c.fillStyle = i % 3 ? col + '9b' : '#fff6de'
      c.fill()
    }
    c.globalAlpha = 1
  }
  // Reflected light and cooling vapor trail from the suit after the pulse.
  if (age < 0.52) {
    for (let i = 0; i < 5; i++) {
      const phase = age * 2 - i * 0.045
      if (phase <= 0 || phase > 1) continue
      const w = scale * (9 + 32 * phase),
        drift = sin(phase * 5 + i * 0.5 + seed) * scale * 11
      bloom(
        x + drift + phase * 17 * scale,
        y - phase * 68 * scale,
        w,
        w * 1.47,
        i % 2 ? col : '#aac3d6',
        0.085 * (1 - phase),
      )
    }
  }
}
function drawDischarges(origin) {
  if (!discharges.length && !locked) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = c.lineJoin = 'round'
  const s = min(H / 720, W / 810)
  for (let shot of discharges) {
    const { t, m, points, id, seed } = shot,
      age = time - t
    const active = origin && id === fireIndex && m === mode && !swap && !inspect
    let prev = origin && { x: origin[0], y: origin[1] }
    for (let [i, q] of points.entries()) {
      const screen = point(q.x, q.z, q.y),
        key = seed + 61 * i
      if (
        screen.d < 0.24 ||
        abs(screen.x - W / 2) > W * 1.45 ||
        abs(screen.y - H / 2) > H * 1.45
      ) {
        prev = null
        continue
      }
      if (active && prev && (m !== 5 || shot.blood || age < 0.14))
        conduit(prev, screen, m, key, age, s, colors[m])
      const hitPoint = { ...screen, solid: q.solid }
      impact(hitPoint, age, m, key, s)
      scatter(q, age, m, key, s)
      if (m === 4 && age >= 0.26) {
        impact(hitPoint, age - 0.26, m, key + 99, s, true)
        scatter(q, age - 0.26, m, key + 99, s, true)
      }
      if (m === 3 || m === 2) prev = screen
    }
    if (active) flare(origin, shot, s, age)
  }
  if (locked && origin && !inspect)
    for (let j = 0; j < 9; j++) {
      const f = (time * 1.42 + j / 9) % 1,
        r = (9 + f * 36) * s
      bloom(
        origin[0] + (sin(f * 6 + time) * 12 - 30 * f) * s,
        origin[1] - f * 131 * s,
        r,
        r * 1.28,
        '#c0d6db',
        0.14 * (1 - f),
      )
    }
  c.restore()
}
function reticle(x, y, white) {
  const lethal = killFlash > 0,
    show = lethal || hit > 0
  if (!show && !aim && zoom < 0.1) {
    circle(x, y, 1.85 * u, '#f8ffffc4')
    return
  }
  c.save()
  c.lineCap = 'round'
  let level = lethal ? killFlash / 0.24 : hit / 0.17
  c.globalAlpha = show ? min(1, level * 3.8) : 0.82
  const r = show ? 5 + level ** 3 * 5 : 5 + kick * 4
  for (let i = 0; i < 4; i++) {
    const a = PI * (i * 0.5 + (show ? 0.25 : 0)),
      dx = cos(a) * u,
      dy = sin(a) * u,
      b = r + (lethal ? 9 : 5.5)
    line(x + dx * r, y + dy * r, x + dx * b, y + dy * b, '#000819a3', 3.4 * u)
    line(
      x + dx * r,
      y + dy * r,
      x + dx * b,
      y + dy * b,
      lethal ? '#ff4b37' : white,
      (show ? 1.95 : 1.25) * u,
    )
    if (lethal)
      line(
        x + dx * (b + 3),
        y + dy * (b + 3),
        x + dx * (b + 5),
        y + dy * (b + 5),
        '#ff9778',
        1.25 * u,
      )
  }
  circle(x, y, u * 1.42, lethal ? '#ff5846' : '#fffefa')
  c.restore()
}
