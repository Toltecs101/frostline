import * as T from './three.module.min.js'

// A cold-weather pressure suit built on a hierarchy of rigid articulated
// segments. The three variants share the gait solver but have separate molds.
const { PI, sin, cos, abs, max, min, sqrt, atan2, acos } = Math,
  TAU = 2 * PI
const clamp = (n, a = 0, b = 1) => max(a, min(n, b)),
  ease = (t) => t * t * (3 - 2 * t)
// A tile of corrosion, ice crystals and gouged enamel. Coordinates stay in
// each articulated segment's local space, so frost never slides while walking.
function patina() {
  let bits = 77231
  function random() {
    bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0
    return bits / 4294967296
  }
  const N = 256,
    grain = new Uint8ClampedArray(N * N * 4)
  const noise = Float32Array.from({ length: N * N }, () => random())
  function sample(u, v, n) {
    let x = u * n,
      y = v * n,
      i = Math.floor(x),
      j = Math.floor(y),
      a = ease(x - i),
      b = ease(y - j)
    const at = (dx, dy) =>
      noise[((j + dy) & (n - 1)) * N + ((i + dx) & (n - 1))]
    return (
      (1 - b) * (at(0, 0) * (1 - a) + at(1, 0) * a) +
      b * (at(0, 1) * (1 - a) + at(1, 1) * a)
    )
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        i = (x + y * N) * 4
      const p =
        sample(u, v, 8) * 0.43 +
        sample(u, v, 16) * 0.29 +
        sample(u, v, 32) * 0.17 +
        sample(u, v, 128) * 0.11
      const pit = clamp((p - 0.525 + random() * 0.089) * 5.6),
        ice = clamp((0.46 - p) * 6)
      let value = 188 + random() * 58 + ice * 40
      if (random() < 0.065) value *= random() * 0.84
      grain[i] = value * (1 - 0.69 * pit)
      grain[i + 1] = value * (1 - 0.91 * pit)
      grain[i + 2] = value * (1 - 0.92 * pit)
      grain[i + 3] = 255
    }
  for (let k = 0; k < 116; k++) {
    let x = random() * N,
      y = random() * N,
      slope = random() * 1.7 - 0.85,
      n = 5 + random() ** 3 * 67
    for (let t = 0; t < n; t++) {
      x += 1
      y += slope + random() * 0.38 - 0.19
      let i = 4 * ((Math.floor(x) & 255) + (Math.floor(y) & 255) * 256)
      let v = random() * 55 + 18
      grain[i] = v + 13
      grain[i + 1] = v
      grain[i + 2] = v
      if (i >= 1024 && random() > 0.35)
        grain[i - 1024] = grain[i - 1023] = grain[i - 1022] = 246
    }
  }
  let tex = new T.DataTexture(new Uint8Array(grain.buffer), N, N)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
const crust = patina()
const mats = [
  new T.MeshStandardMaterial({
    vertexColors: true,
    map: crust,
    bumpMap: crust,
    bumpScale: 0.064,
    roughnessMap: crust,
    metalness: 0.24,
    roughness: 0.82,
  }),
  new T.MeshBasicMaterial({ vertexColors: true }),
  new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.56,
    roughness: 0.15,
  }),
]
const suits = [],
  vec = (...v) => new T.Vector3(...v)
const up = vec(0, 1, 0)
function makeSuit(kind) {
  const fast = kind === 1,
    heavy = kind === 2
  const shell = fast ? 0x49515a : heavy ? 0xbca36b : 0xabb2b4,
    rim = fast ? 0x707d80 : 0xeeeee1,
    seal = 0x12131a,
    iron = 0x52606e,
    fabric = fast ? 0x171b23 : 0x29242b,
    ash = 0x7c837e,
    oxide = 0xa4441b,
    red = 0xff1813,
    glint = 0xffb989,
    orange = fast ? 0x772712 : 0xa33b1f
  let seed = 87163 * (1 + kind)
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const root = new T.Group(),
    batches = new Map()
  function bone(parent, name, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    g.name = name
    parent.add(g)
    g.position.set(x, y, z)
    batches.set(g, [])
    return g
  }
  // Bake all armor, straps, bolts and seams belonging to one bone into a
  // single indexed geometry per material. No per-frame geometry allocation.
  function piece(node, g, color, material = 0) {
    const chunks = batches.get(node),
      dst = (chunks[material] ??= { p: [], n: [], c: [], i: [] }),
      { position: p, normal: n } = g.attributes,
      b = dst.p.length / 3,
      tint = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      let wear = material
        ? 1
        : (0.46 + 0.54 * rand()) * (0.73 + 0.27 * n.getY(i))
      dst.p.push(p.getX(i), p.getY(i), p.getZ(i))
      dst.n.push(n.getX(i), n.getY(i), n.getZ(i))
      dst.c.push(tint.r * wear, tint.g * wear, tint.b * wear)
    }
    if (g.index) for (let i of g.index.array) dst.i.push(i + b)
    else for (let i = 0; i < p.count; i++) dst.i.push(i + b)
    g.dispose()
  }
  function oval(node, col, x, y, z, w, h, d, mat = 0, steps = 10) {
    piece(
      node,
      new T.SphereGeometry(1, steps, Math.ceil(steps * 0.6))
        .scale(w / 2, h / 2, d / 2)
        .translate(x, y, z),
      col,
      mat,
    )
  }
  // Faceted, clipped corners plus a shallow bevel on the upper and lower lips
  function plate(node, col, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, mat = 0) {
    const a = w / 2,
      b = d / 2,
      c = min(a, b) * 0.4,
      l = min(h * 0.17, c * 0.55),
      v = [],
      i = []
    const loop = [
      [-a + c, -b],
      [a - c, -b],
      [a, -b + c],
      [a, b - c],
      [a - c, b],
      [-a + c, b],
      [-a, b - c],
      [-a, -b + c],
    ]
    for (let j = 0; j < 4; j++) {
      const s = j === 0 || j === 3 ? l : 0
      for (const [xx, zz] of loop)
        v.push(
          xx * (1 - s / a),
          [-h / 2, l - h / 2, h / 2 - l, h / 2][j],
          zz * (1 - s / b),
        )
      for (let k = 0; k < 8; k++) {
        let u = j * 8 + k,
          t = j * 8 + ((k + 1) % 8)
        if (j < 3) i.push(u, u + 8, t, t, u + 8, t + 8)
        if (k > 0 && k < 7 && j === 0) i.push(0, k, k + 1, 24, 25 + k, 24 + k)
      }
    }
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(i)
    g.computeVertexNormals()
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    piece(node, g, col, mat)
  }
  function seam(node, col, a, b, r, t = r, mat = 0, n = 6) {
    const dir = vec(...b).sub(vec(...a)),
      mid = vec(...a).addScaledVector(dir, 0.5)
    let g = new T.CylinderGeometry(t, r, dir.length(), n, 1)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
    g.translate(...mid.toArray())
    piece(node, g, col, mat)
  }
  function hose(node, col, r, pts, mat = 0) {
    const path = new T.CatmullRomCurve3(pts.map((p) => vec(...p)))
    piece(node, new T.TubeGeometry(path, pts.length * 2, r, 5, false), col, mat)
  }
  const pitch = 0x0e0910,
    marrow = 0xdfcaac,
    infection = 0x370811,
    burgundy = 0x691a20,
    hide = 0x25131e
  const pelvis = bone(root, 'pelvis'),
    chest = bone(pelvis, 'chest', 0, 3),
    neck = bone(chest, 'neck', 0, 29, heavy ? 6 : 3),
    head = bone(neck, 'head', 0, 7, 2),
    jaw = bone(head, 'jaw', 0, -4.2, 6.8),
    eye = bone(head, 'eye', 0, 3, 10.8),
    feelers = bone(chest, 'feelers', 0, 25, -6)
  const bulk = heavy ? 1.48 : fast ? 0.77 : 1
  // Rib-like extrusions grown around the remains of the pressurized suit.
  function thorn(g, a, b, c, w = 1, col = marrow, base = hide) {
    seam(g, base, a, b, w, w * 0.64, 0, 6)
    seam(g, col, b, c, w * 0.69, 0.02, 0, 6)
  }
  function tendon(g, a, b, w, count = 6) {
    seam(g, pitch, a, b, w, w * 0.68)
    for (let i = 0; i < count; i++) {
      const offset = (i * TAU) / count
      const points = [0, 0.21, 0.56, 0.76, 1].map((t, j) => {
        let u = offset + t * 0.82 + 0.3 * sin(j * 1.3 + i),
          r = w * (0.71 + 0.28 * sin(t * PI) + 0.15 * rand())
        return [
          a[0] + (b[0] - a[0]) * t + r * cos(u),
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t + r * sin(u),
        ]
      })
      hose(
        g,
        [hide, burgundy, seal, infection, pitch, oxide][i % 6],
        w * (0.11 + 0.13 * rand()),
        points,
      )
    }
  }
  oval(pelvis, seal, 0, 1, 0, 19 * bulk, 14, 14)
  plate(pelvis, iron, 0, 4, 0, 22 * bulk, 3.7, 15)
  plate(pelvis, seal, 0, 4, 7, 7, 4.5, 3)
  plate(pelvis, ash, 0, 4, 8.6, 5, 2.1, 1)
  tendon(chest, [0, 2, 0], [0, 24, 0], 7.2 * bulk, 9)
  oval(chest, hide, 0, 21, 0, 23 * bulk, 19, 16)
  plate(chest, seal, 0, 21, -8, 21 * bulk, 19, 10)
  plate(chest, shell, 0, 21, -12.8, 18 * bulk, 17, 3)
  for (let i = 0; i < 6; i++)
    plate(chest, iron, 0, 16 + i * 2, -14.3, 12 * bulk, 0.88, 1.1)
  // The old chest unit has broken open around a radial parasite.
  oval(chest, pitch, 0, 18, 7, 15 * bulk, 20, 6)
  for (let i = 0; i < 5; i++) {
    seam(
      chest,
      burgundy,
      [-1, 11 + i * 3, 10],
      [0.5, 14 + i * 3, 10.4],
      1.57,
      1.2,
    )
    seam(
      chest,
      i % 2 ? 0x7b0608 : red,
      [-0.5, 12 + i * 3, 11.5],
      [-1, 13 + i * 3, 11.5],
      0.48,
      0.12,
      1,
    )
  }
  tendon(neck, [0, -4, 0], [0, 7, 0], 5.15)
  // Shattered face shield and remaining ceramic outer lip.
  oval(head, seal, 0, 2, -1, 18, 20, 18, 0, 15)
  oval(head, shell, 0, 3, -1.8, 18.7, 19.5, 15, 0, 15)
  oval(head, iron, 0, 3, 3, 18.8, 18.2, 13.2, 0, 14)
  oval(head, pitch, 0, 2, 4.2, 18.55, 18, 13, 0, 18)
  oval(head, 0x0e070e, 0, 3.3, 4.7, 17.5, 15.64, 12.8, 2, 18)
  oval(head, pitch, 0, 2.8, 9, 12.7, 11, 5, 0, 12)
  const pits = fast
    ? [
        [-3, 1, 1.26],
        [-1.3, 2.2, 0.74],
        [-1.7, -1.1, 0.74],
        [2, 0.5, 1.16],
        [3.8, 2.3, 0.68],
        [4.3, -0.77, 0.39],
      ]
    : heavy
      ? [
          [0, 0.3, 2.3],
          [-3.5, 1, 0.69],
          [3.57, 1, 0.69],
        ]
      : [
          [-1, 0.8, 1.6],
          [2.9, 0.3, 0.57],
          [1.15, 2.4, 0.42],
        ]
  for (const [x, y, r] of pits) {
    oval(eye, 0x150106, x, y, 0.42, r * 3.46, r * 3.1, 1.2, 2)
    oval(eye, 0x830004, x, y, 0.77, r * 2.55, r * 2.43, r, 1)
    oval(eye, 0xff2817, x, y, 1, r * 1.71, r * 1.46, r, 1)
    if (r > 0.74) oval(eye, pitch, x, y, 1.84, r * 0.49, r * 1.48, 0.66, 1)
    oval(
      eye,
      0xffe0ad,
      x - r * 0.21,
      y + 0.19,
      1.79,
      r * 0.46,
      r * 0.56,
      0.5,
      1,
    )
  }
  // Black glass fractures, shoulder scutes and visor cabling.
  for (let s of [-1, 1]) {
    seam(head, seal, [s * 7, 2, 0], [s * 10, 2, 0], 4.3, 3.7, 0, 10)
    seam(head, iron, [s * 9.9, 2, 0], [s * 10.5, 2, 0], 2.8, 2.3)
    seam(head, orange, [s * 10.5, 2, 0], [s * 10.7, 2, 0], 1.2, 1.1)
    hose(head, shell, 0.88, [
      [s * 9, 1, 4],
      [s * 7.9, 7.7, 5.7],
      [s * 5, 10, 7],
      [0, 11.25, 6],
    ])
    for (let i = 0; i < 6; i++) {
      let x = s * (4 + rand() * 1.6),
        y = 2.5 + rand() * 5
      const line = []
      for (let j = 0; j < 4; j++) {
        x += s * (0.2 + rand() * 0.78)
        y += (i % 2 ? 1 : -1) * rand() * 1.46
        line.push([
          x,
          y,
          4.7 +
            6.55 *
              sqrt(max(0.03, 1 - (x / 8.75) ** 2 - ((y - 3.3) / 7.82) ** 2)),
        ])
      }
      hose(
        head,
        [ash, 0x84130c, iron][i % 3],
        0.08 + rand() * 0.072,
        line,
        i % 3 === 1 ? 1 : 0,
      )
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (5.5 + i * 0.6),
        y = 6.8 - 2.3 * i
      thorn(
        head,
        [x, y, 6],
        [x * 0.98, y - 1, 9],
        [x * 0.68, y - 2.4, 11.3],
        1.2,
        i % 2 ? 0x726056 : shell,
        seal,
      )
    }
    thorn(head, [s * 6, -2, 7], [s * 7, -6, 11], [s * 4.5, -11, 13], 1.72)
    if (fast)
      thorn(head, [s * 7, 6, 2], [s * 10, 9, -3], [s * 12, 11, -12], 2.3, ash)
  }
  // Strands of infection fan out beneath the shattered shield.
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399 + kind,
      x = cos(a),
      y = sin(a)
    if (y < -0.67) continue
    const path = [
      [x * 1.5, 3 + y * 1.5, 11.7],
      [x * 3.6 + y * 0.91, 3 + y * 3.1, 11.47],
      [x * 4.56, 3 + y * 4.77, 10.92],
      [x * 6.62 - y * 0.62, 3 + y * 6.09, 9.03],
      [x * 8.4, 3 + y * 7.66, 6.47],
    ]
    hose(head, i % 2 ? 0x360609 : 0x210c13, 0.23, path)
    hose(
      head,
      i % 3 ? 0x681111 : 0x6e828d,
      0.058,
      path.map(([x, y, z]) => [x + 0.12, y, z + 0.185]),
      i % 3 === 0 ? 1 : 0,
    )
    seam(
      head,
      0x8395a2,
      path[2],
      [x * 6.34 - y, 3 + y * 5.3 + x, 9.85],
      0.093,
      0.02,
    )
  }
  oval(head, 0x030103, 0, -4, 8.8, 11.3, 9.6, 6)
  hose(head, 0x450c0f, 0.62, [
    [-5, -3.1, 11.87],
    [-3, -1.7, 13.11],
    [-1, -1.44, 13.5],
    [2, -1.17, 13.44],
    [5, -2.6, 11.8],
  ])
  hose(jaw, 0x4c100e, 0.73, [
    [-5, -1.98, 5.22],
    [-2, -1.7, 6.7],
    [1, -1.56, 6.96],
    [5, -2.31, 5.46],
  ])
  for (let s of [-1, 1]) {
    hose(head, 0x470912, 0.27, [
      [s * 5, -1.9, 12],
      [s * 4.66, -4.9, 13.3],
      [s * 4, -7.5, 12.7],
    ])
    hose(head, 0x180207, 0.16, [
      [s * 5.24, -2.8, 11.2],
      [s * 4.1, -3.9, 12.4],
      [s * 3.5, -7.8, 12.4],
    ])
  }
  oval(jaw, infection, 0, -1.2, 2.5, 11.6, 5.6, 8.5)
  oval(jaw, pitch, 0, 0.2, 3.67, 10.7, 4, 7.4)
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.81,
      z = 13.6 - x * x * 0.054
    seam(
      head,
      i % 2 ? marrow : 0xa69b86,
      [x, -1.24 - 0.06 * x * x, z],
      [
        x * 0.89 + 0.32 * cos(i * 7.73),
        -3.1 - rand() * 2.7 - (i === 4 || i === -5 ? 1.44 : 0),
        z + 0.6 + 0.38 * sin(i),
      ],
      0.53,
      0.04,
      0,
      5,
    )
    seam(
      jaw,
      i % 2 ? 0xaca699 : marrow,
      [x, -1.9 - x * x * 0.017, z - 6.8],
      [x * 0.91 + 0.23 * sin(i * 2), 0.3 + rand() * 2.25, z - 6.1],
      0.47,
      0.02,
      0,
      5,
    )
  }
  for (let i = 0; i < (heavy ? 14 : fast ? 9 : 6); i++) {
    // Tactile antennae, compact and swept on Raker, antlered on Bellwether.
    let s = i % 2 === 0 ? 1 : -1,
      j = Math.floor(i * 0.5)
    let x = s * (5 + j * 1.38),
      h = (heavy ? 32 - j * 3.9 : fast ? 10 : 11 - j) + rand() * 7
    let y = heavy ? 7 : 4,
      z = (fast ? -17 : -3) - rand() * 8,
      b = [
        s * (abs(x) + 4 + rand() * 5),
        h * (0.28 + 0.26 * rand()) + y,
        -10 + rand() * 8,
      ],
      c = [
        x + s * (4.4 + j * 1.82 + 4 * rand()),
        h * (0.59 + rand() * 0.28),
        z,
      ],
      tip = [
        x + s * (heavy ? 5 + j * 1.7 + rand() * 10 : 6 + rand() * 13),
        h + 4,
        z + (heavy ? 6 : -8),
      ]
    seam(feelers, hide, [x * 0.6, -5, 2], b, heavy ? 3.1 : 2.1, 1.38)
    thorn(feelers, b, c, tip, 1.47, heavy ? 0xbba58c : ash, pitch)
    if (heavy && j % 2 === 0) {
      thorn(
        feelers,
        b,
        [b[0] + s * 4, b[1] + 1, b[2] - 2],
        [b[0] + s * 11, b[1] + 7, b[2] - 1],
        1.54,
      )
      seam(feelers, red, b, c, 0.67, 0.18, 1)
      oval(feelers, red, c[0], c[1], c[2] + 1.25, 1.55, 2, 0.8, 1, 7)
    }
  }
  for (let s of [-1, 1]) {
    const mutated = s === 1 || fast
    // Cracked chest protection pinched open into a bony cage.
    for (let i = 0; i < 5; i++) {
      let y = 10 + 3.04 * i,
        x = (7.67 + i * 0.95) * bulk * s,
        z = 5 + i * 0.34
      hose(chest, i % 2 ? hide : burgundy, 1.06, [
        [x, y + 1, 1],
        [x * 0.92, y, 7],
        [x * 0.56, y - 1.75, 10.4],
        [x * 0.26, y - 1.28, 10.8],
      ])
      thorn(
        chest,
        [x, y + 2, z],
        [x * 0.7, y - 0.3, 10.6],
        [s * (1.6 + rand() * 1.8), y - 1.91, 11.25],
        1.32,
        marrow,
        ash,
      )
    }
    plate(
      chest,
      shell,
      s * 8.7 * bulk,
      24,
      6,
      8 * bulk,
      7,
      7,
      0.22,
      s * 0.19,
      s * 0.14,
    )
    plate(
      chest,
      orange,
      s * 8.9 * bulk,
      25,
      9.2,
      6 * bulk,
      1.1,
      0.9,
      0.22,
      s * 0.19,
      s * 0.14,
    )
    plate(
      chest,
      seal,
      s * 9 * bulk,
      23,
      9.2,
      5 * bulk,
      1.9,
      0.82,
      0.22,
      s * 0.19,
      s * 0.14,
    )
    for (let j = 0; j < 3; j++)
      plate(
        chest,
        iron,
        s * (7.68 + j * 1.16) * bulk,
        23.3,
        9.82,
        0.54,
        1.21,
        0.24,
      )
    hose(chest, seal, 0.89, [
      [s * 6, 28, 8],
      [s * 12 * bulk, 24, 11],
      [s * 14 * bulk, 13, 9],
      [s * 12 * bulk, 9, -6],
      [s * 8 * bulk, 12, -12],
    ])
    seam(chest, iron, [s * 10 * bulk, 8, -9], [s * 10 * bulk, 27, -9], 3.1, 3.1)
    plate(pelvis, seal, s * 8 * bulk, 3.45, 7, 5.96, 6, 4)
    plate(pelvis, iron, s * 8 * bulk, 5, 9, 5.96, 2.61, 1)
    const arm = bone(chest, 'arm' + s, 15 * s * bulk, 24, 0),
      fore = bone(arm, 'fore' + s, 0, -20),
      hand = bone(fore, 'hand' + s, 0, -(mutated ? 24 : 18)),
      claws = bone(hand, 'claws' + s, 0, -5)
    const size = heavy ? 1.34 : fast ? 0.86 : 1
    arm.scale.set(size, 1, size)
    oval(arm, fabric, 0, 0, 0, 13, 14, 13)
    if (mutated) {
      for (let j = 0; j < 10; j++) {
        let x = (rand() - 0.5) * 11,
          y = (rand() - 0.2) * 7,
          z = rand() * 10 - 3
        oval(arm, j % 2 ? infection : hide, x, y, z, 6, 7, 6, 0, 7)
        if (j < 6)
          thorn(
            arm,
            [x, y, z],
            [x + s * 3, y + 3, z],
            [x + s * (6 + rand() * 5), y + 7 + rand() * 6, z + rand() * 3],
            1.8,
            ash,
            pitch,
          )
        if (j % 2) oval(arm, red, x, y, z + 2.85, 0.71, 1.8, 0.64, 1, 5)
      }
      tendon(arm, [0, -3, 0], [0, -20, 0], 4.8, 7)
      tendon(fore, [0, 1, 0], [0, -24, 0], 4.4, 8)
      for (let j = 0; j < 4; j++) {
        let y = -4 - j * 4.3
        thorn(
          fore,
          [0, y - 2.9, 0],
          [s * 5, y, 1],
          [s * (11 - j), y + 6, 0],
          1.81,
        )
      }
      seam(fore, marrow, [0, -2, 4.13], [0, -22, 3.4], 1.1, 0.49)
    } else {
      oval(arm, shell, 0, 1, 0, 14, 14, 14)
      seam(arm, seal, [0, 0, 0], [0, -20, 0], 6.1, 3.68)
      plate(arm, orange, 0, -1, 0, 14.1, 1.77, 14)
      plate(arm, shell, 0, -9, 0, 10, 9, 10)
      plate(arm, iron, 0, -11, 5, 5.66, 1.92, 0.58)
      for (let j = 0; j < 3; j++) {
        plate(arm, seal, -2.1 + j * 2.13, -5.75, 5.02, 1.43, 0.84, 0.17)
        oval(arm, rim, 2.94 * (j - 1), -9.67, 5, 0.49, 0.49, 0.41)
      }
      for (let j = 0; j < 5; j++)
        plate(
          arm,
          j === 0 ? orange : rim,
          -1.9 + j * 0.84,
          -11,
          5.33,
          0.38,
          0.83,
          0.14,
        )
      hose(arm, 0x390910, 0.24, [
        [-5.8, 4, 1],
        [-3, 3.3, 5.79],
        [-1.56, 2.7, 6.48],
        [-2, 0.9, 6.81],
        [1, -1.67, 7.11],
        [1.67, -4.7, 5.31],
      ])
      hose(arm, 0x290916, 0.15, [
        [-3.05, 3.33, 5.7],
        [-3.9, 2.26, 5.54],
        [-4.57, 1.42, 5.1],
        [-5.74, -0.23, 4.12],
      ])
      plate(fore, seal, 0, -7, 5.13, 5.56, 6.83, 0.62, 0.12)
      for (let j = 0; j < 6; j++)
        plate(
          fore,
          j === 0 ? orange : ash,
          0,
          -4.49 - j,
          0.12 * (-4.49 - j + 7) + 5.45,
          4.6,
          0.45,
          0.21,
          0.12,
        )
      for (let j = 0; j < 2; j++)
        plate(fore, iron, j ? 4.27 : -4.27, -7.5, 4.51, 0.7, 8, 1.76, 0.12)
      oval(fore, seal, 0, 0, 0, 8, 8, 8)
      seam(fore, iron, [0, 0, 0], [0, -18, 0], 4.7, 3.7)
      plate(fore, shell, 0, -7, 0, 9.65, 11, 10, 0.12)
      plate(fore, seal, 0, -14, 0, 9, 3.3, 9)
      plate(fore, orange, 0, -14, 0, 9.4, 1.12, 9.4)
    }
    if (heavy) {
      for (let j = 0; j < 3; j++)
        plate(
          arm,
          j % 2 ? iron : shell,
          s * (2 - j),
          3 - j * 3,
          0,
          18 - j * 2,
          4.8,
          17,
          0.15,
          0.0,
          -s * 0.2,
        )
      for (let j = 0; j < 5; j++)
        thorn(
          arm,
          [s * 2, 4, 2 - j * 1.62],
          [s * (5 + j), 7, -j],
          [s * (10 + j), 16 - j * 1.17, 1 - j],
          2.01,
          marrow,
          seal,
        )
    }
    oval(hand, mutated ? infection : seal, 0, -2, 0, 7.6, 10, 6.6)
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 1.83,
        len = (mutated ? 12 : 6) + rand() * 3
      seam(hand, hide, [x * 0.5, -2, 0], [x, -5, 1.32], 1.24, 0.88)
      const joint = [x * 1.84, -len * 0.58, 1 + j * 0.41]
      seam(claws, mutated ? burgundy : seal, [x, 0, 1.32], joint, 1.12, 0.86)
      thorn(
        claws,
        joint,
        [x * 1.93, -len * 0.87, 3.31],
        [x * 1.58, -len, 7 + j * 0.32],
        0.85,
        marrow,
        iron,
      )
    }
    thorn(hand, [-s * 2, -1, 0], [-s * 5, -5, 0], [-s * 6, -8, 4], 1.3)
    const upper = bone(pelvis, 'thigh' + s, s * 6.25 * bulk, 0),
      lower = bone(upper, 'shin' + s, 0, -27),
      shoe = bone(lower, 'boot' + s, 0, -26)

    seam(upper, fabric, [0, -27, 0], [0, 0, 0], 4.41, 5.85)
    plate(upper, shell, 0, -9, 1.5, 10, 12, 9)
    plate(upper, iron, s * 4.68, -8, 1, 3.6, 9, 7)
    plate(upper, seal, 0, -14, 0, 11, 2.42, 12)
    plate(upper, orange, 0, -12, 6, 7, 1.12, 1)
    for (let j = 0; j < 4; j++)
      seam(
        upper,
        j % 2 ? hide : iron,
        [0, -16 - j * 2, 0],
        [0, -17 - j * 2, 0],
        5.27,
        5.13,
      )
    oval(lower, seal, 0, 0, 0, 10, 11, 11)
    plate(lower, ash, 0, -1, 4, 8.3, 8, 6, -0.13)
    plate(lower, seal, 0, 0, 7, 5.4, 1.9, 1)
    if (fast || (s === 1 && !heavy)) {
      tendon(lower, [0, -3, 0], [0, -26, 0], 3.19, 6)
      for (let j = 0; j < 3; j++)
        thorn(
          lower,
          [s, -8 - j * 4, 0],
          [s * 4.5, -7 - j * 4, 0],
          [s * 7, -1 - j * 4, -1],
          1.3,
          ash,
          pitch,
        )
    } else {
      seam(lower, fabric, [0, -26, 0], [0, -2, 0], 3.7, 4.6)
      plate(lower, shell, 0, -11, 1, 10.1, 14, 10, -0.08)
      plate(lower, iron, 0, -12, 6.3, 5.2, 10.5, 1, -0.08)
      plate(lower, orange, 0, -7, 1, 10.5, 1.43, 10.46, -0.08)
    }
    for (let j = 0; j < 3; j++)
      plate(lower, j === 1 ? ash : seal, 0, -19 - j * 1.7, 0, 9.2, 1.56, 9.2)
    plate(shoe, seal, 0, -3, 3, 10, 4, 16)
    plate(shoe, iron, 0, -0.5, 2.5, 9.7, 5.5, 15)
    plate(shoe, shell, 0, -1, 7, 10, 4.7, 8)
    for (let j = 0; j < 4; j++)
      plate(shoe, seal, 0, -4.5, 9 - j * 4, 10.15, 1.35, 2.2)
    // Old textile fasteners, split pressure cuffs and exposed fingertip joints.
    // These shapes share the limb's existing batches even at close range.
    for (let j = 0; j < 4; j++) {
      let x = (j - 1.5) * 1.83
      seam(
        hand,
        j === 1 ? oxide : ash,
        [x * 0.55, -2.4, 2.2],
        [x, -4.97, 2.33],
        0.52,
        0.35,
        0,
        5,
      )
      oval(
        claws,
        mutated ? 0x774032 : 0x655e55,
        x,
        -0.51,
        1.46,
        1.61,
        1.63,
        1.76,
        0,
        6,
      )
      seam(
        claws,
        0xbaa38b,
        [x, -0.52, 2.21],
        [x * 1.63, -(mutated ? 6 : 3.4), 2.5 + j * 0.28],
        0.2,
        0.06,
        0,
        4,
      )
    }
    for (let j = 0; j < 3; j++) {
      let y = -2.74 - j * 0.76
      seam(
        shoe,
        j === 1 ? iron : seal,
        [-4.89, y, 10.81],
        [4.89, y, 10.81],
        0.195,
        0.195,
        0,
        4,
      )
      seam(
        upper,
        j === 1 ? ash : seal,
        [-4.3, -5.65 - j * 0.61, 6.16],
        [-0.28, -5.76 - j * 0.61, 6.16],
        0.17,
        0.17,
        0,
        4,
      )
    }
    // Seams tilted by the expanding pressure suit, textile wrinkles and clips.
    for (let j = 0; j < 4; j++) {
      let zz = 5.9 - 1.37 * j
      seam(
        upper,
        j % 2 ? iron : seal,
        [4.86 * s, -9.71, zz],
        [5.18 * s, -8.22, zz - 0.9],
        0.23,
        0.18,
        0,
        4,
      )
      seam(
        shoe,
        j % 2 ? ash : fabric,
        [-3.93, 0.92, 4.4 + j * 1.13],
        [3.93, 1.06, 4.41 + j * 1.13],
        0.24,
        0.24,
        0,
        4,
      )
    }
    for (let j = 0; j < 3; j++) {
      const y = -18.67 - j * 1.73
      hose(lower, j === 1 ? ash : 0x15141b, 0.23, [
        [-3.85, y - 0.36, 4.55],
        [-1, y + 0.14, 4.86],
        [1.65, y - 0.25, 4.79],
        [3.93, y + 0.01, 4.52],
      ])
    }
    plate(upper, iron, 3.36 * s, -8.41, 6.17, 1.47, 5.39, 0.42)
    plate(upper, seal, 3.36 * s, -8.41, 6.44, 0.78, 4.16, 0.23)
    hose(upper, s === 1 ? 0x512022 : 0x373b44, 0.31, [
      [4.85 * s, -3.28, 3.53],
      [5.6 * s, -2.69, 4.17],
      [4.41 * s, -5.45, 6.37],
      [3.98 * s, -7.61, 6.68],
    ])
    // Visor retaining rings, fractured gasket, and thin ice glints.
    hose(head, iron, 0.28, [
      [s * 9.05, 0.21, 4.31],
      [s * 8.56, 6.56, 5.6],
      [s * 5.88, 9.54, 6.64],
      [s * 1.34, 10.91, 6.76],
    ])
    for (let j = 0; j < 5; j++) {
      let a = 0.09 + j * 0.286
      seam(
        head,
        0x737675,
        [s * 9 * cos(a), 1.34 + 9 * sin(a), 4.14 + 2.6 * sin(a)],
        [s * 9 * cos(a), 1.34 + 9 * sin(a), 5.16 + 2.68 * sin(a)],
        0.28,
        0.23,
        0,
        5,
      )
    }
    for (let j = 0; j < 3; j++) {
      let x = s * (3.78 + j * 1.06),
        y = 7.21 - j * 0.65
      seam(
        head,
        0xa7b8c6,
        [x, y, 9.19],
        [x * 0.71, y + 0.86, 9.23],
        0.094,
        0.029,
        0,
        3,
      )
    }
    hose(neck, iron, 0.48, [
      [4.87 * s, 0.6, 1.39],
      [6.25 * s, 1.81, 3.26],
      [6.31 * s, 4.05, 3.19],
      [5.36 * s, 5.07, 2.83],
    ])
  }
  for (const [g, chunks] of batches)
    chunks.forEach(({ p, n, c, i }, m) => {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(c, 3))
      if (!m) {
        const uv = []
        for (let j = 0; j < p.length; j += 3) {
          uv.push(
            (p[j] + 0.41 * p[j + 2]) / 17,
            (p[j + 1] - 0.48 * p[j + 2]) / 17,
          )
        }
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      }
      geo.setIndex(i)
      const mesh = new T.Mesh(geo, mats[m])
      mesh.castShadow = m === 0
      mesh.receiveShadow = true
      g.add(mesh)
    })
  return root
}

export const strideLengths = [0.7, 1.22, 0.6]
export function makeEnemy(kind = 0) {
  const fast = kind === 1,
    heavy = kind === 2,
    root = new T.Group(),
    rig = (suits[kind] ??= makeSuit(kind)).clone()
  root.add(rig)
  let stride = 92 * strideLengths[kind]
  const bone = (n) => root.getObjectByName(n)
  const hip = bone('pelvis'),
    chest = bone('chest'),
    neck = bone('neck'),
    head = bone('head'),
    jaw = bone('jaw'),
    eye = bone('eye'),
    feelers = bone('feelers')
  const limbs = [-1, 1].map((s) => ({
    s,
    arm: bone('arm' + s),
    fore: bone('fore' + s),
    hand: bone('hand' + s),
    claws: bone('claws' + s),
    thigh: bone('thigh' + s),
    shin: bone('shin' + s),
    boot: bone('boot' + s),
  }))
  // Shoulder solver in suit coordinates. Elliptical limb scales affect forearm
  // reach, so solve the actual two-link distance rather than a circular arc.
  const torso = new T.Quaternion(),
    invTorso = new T.Quaternion(),
    axis = new T.Quaternion(),
    palm = new T.Quaternion(),
    targetRotation = new T.Quaternion(),
    matrix = new T.Matrix4()
  const shoulder = vec(),
    centre = vec(),
    reach = vec(),
    pole = vec(),
    X = vec(),
    Y = vec(),
    Z = vec()
  const duration = (t, from, to) => ease(clamp((t - from) / (to - from)))
  function hook(limb, progress, depth, live) {
    const { s, arm, fore, hand, claws } = limb
    const first = s === 1,
      delay = first ? 0 : 0.085,
      brace = duration(progress, 0.015 + delay, 0.15 + delay),
      free = duration(progress, first ? 0.62 : 0.48, first ? 0.85 : 0.715),
      grab = brace * (1 - free) * live
    if (grab < 1e-5) return
    const unit = 1 / rig.scale.x,
      height = root.scale.y > 1.2 ? root.scale.y : [2.25, 1.7, 3.2][kind],
      radius = ((heavy ? 1.55 : 1.15) / height) * unit,
      lip = (0.075 / height) * unit,
      grasp = duration(progress, 0.17 + delay, 0.27 + delay),
      snag = sin(PI * duration(progress, 0.085 + delay, 0.29 + delay)),
      haul = sin(PI * duration(progress, 0.28 + delay, 0.6)),
      flick = sin(PI * free)
    // First hand catches the lip, then the second reaches beyond it. Later the
    // trailing glove drags along the rim as the body rolls past the elbow.
    const azimuth = first ? 0.71 : 0.94
    let span =
      radius - (first || fast ? 8.6 : 5.4) - 6 * (1 - grasp) - 4 * flick
    let x = s * span * sin(azimuth) - s * 3 * flick,
      z = span * cos(azimuth) + 2.1 * flick
    let y = depth * unit + lip + 3.6 + 10.7 * snag + 6 * flick - 0.43 * haul
    shoulder.copy(arm.position).applyQuaternion(torso).add(centre)
    reach.set(x, y, z).sub(shoulder)
    const a = -fore.position.y,
      b = -hand.position.y,
      sq = arm.scale.z ** 2
    // Ease into the extension limit so the heavy suit never snaps its elbow straight.
    const limit = a + b - 1.61,
      gap = limit - reach.length()
    const d = max(abs(a - b) + 0.26, limit - (gap + sqrt(gap * gap + 7)) * 0.5)
    reach.normalize()
    let low = -1,
      high = 1
    for (let j = 0; j < 12; j++) {
      let k = (low + high) / 2
      if ((a + b * k) ** 2 + sq * b * b * (1 - k * k) < d * d) low = k
      else high = k
    }
    const k = (low + high) / 2,
      c = clamp((a + b * k) / d, -1, 1),
      u = sqrt(max(0, 1 - c * c))
    pole.set(s, 0.22 - 0.66 * reach.y, -0.69)
    pole.addScaledVector(reach, -pole.dot(reach)).normalize()
    Y.copy(reach).multiplyScalar(-c).addScaledVector(pole, -u)
    Z.copy(reach).multiplyScalar(u).addScaledVector(pole, -c)
    X.crossVectors(Y, Z).normalize()
    axis.setFromRotationMatrix(matrix.makeBasis(X, Y, Z))
    targetRotation.copy(invTorso).multiply(axis)
    // Blend in parent space so the grip can release directly into a normal swing.
    arm.quaternion.slerp(targetRotation, grab)
    const elbow = -acos(k)
    fore.rotation.x += (elbow - fore.rotation.x) * grab
    // Palm outward, fingers hooked down over the edge. Undo inherited scale
    // before computing its orientation in elbow space.
    palm.setFromEuler(
      hold.set(
        -PI / 2 + 0.2 * snag - 0.32 * flick,
        s * (0.42 + 0.11 * flick),
        -s * 0.14,
        'YXZ',
      ),
    )
    axis.invert().multiply(palm)
    Y.set(0, 1, 0).applyQuaternion(axis).divide(arm.scale).normalize()
    X.set(1, 0, 0).applyQuaternion(axis).divide(arm.scale)
    Z.crossVectors(X, Y).normalize()
    X.crossVectors(Y, Z)
    targetRotation.setFromRotationMatrix(matrix.makeBasis(X, Y, Z))
    axis.setFromAxisAngle(across, -elbow).multiply(targetRotation)
    hand.quaternion.slerp(axis, grab)
    claws.rotation.x +=
      (0.08 + 0.71 * grasp + 0.08 * haul - 0.47 * flick - claws.rotation.x) *
      grab
  }
  const hold = new T.Euler(),
    across = vec(1, 0, 0)
  function animate({
    phase = 0,
    time = 0,
    attack = 0,
    attackProgress = 0,
    hit = 0,
    death = 0,
    idle = 0,
    emerge = 0,
    climb = 1,
    depth = 1.2 * (1 - clamp(climb / 0.74)) ** 1.48,
  } = {}) {
    const cycle = phase / TAU - Math.floor(phase / TAU)
    const fall = ease(clamp(death)),
      live = 1 - fall,
      wind =
        attackProgress > 0
          ? ease(clamp(attackProgress / 0.29)) *
            (1 - ease(clamp((attackProgress - 0.29) / 0.18)))
          : 0
    const swipe =
      attackProgress > 0
        ? ease(clamp((attackProgress - 0.31) / 0.21)) *
          (1 - ease(clamp((attackProgress - 0.54) / 0.43)))
        : attack * attack
    // Pull, stall, roll onto one knee, then hunt for movement.
    const rise = clamp(climb),
      climbing = (1 - duration(rise, 0.78, 1)) * live,
      catchRim = sin(PI * duration(rise, 0.085, 0.355)) * live,
      dragChest = sin(PI * duration(rise, 0.3, 0.57)) * live,
      rollOver = sin(PI * duration(rise, 0.45, 0.73)) * live,
      firstFoot = sin(PI * duration(rise, 0.46, 0.72)) * live,
      secondFoot = sin(PI * duration(rise, 0.586, 0.819)) * live,
      recover = sin(PI * duration(rise, 0.665, 0.903)) * live,
      scan =
        ((duration(rise, 0.202, 0.367) - duration(rise, 0.405, 0.515)) * 0.62 -
          (duration(rise, 0.623, 0.711) - duration(rise, 0.805, 0.91)) * 0.51) *
        live,
      flinch =
        (sin(PI * duration(rise, 0.387, 0.432)) -
          0.47 * sin(PI * duration(rise, 0.446, 0.477)) +
          0.73 * sin(PI * duration(rise, 0.827, 0.869))) *
        live
    const settle = clamp(idle + attack * 0.79 + emerge + climbing),
      motion = 1 - settle
    const sway = sin(phase - 0.32) * motion,
      breath = sin(time * (fast ? 5.1 : heavy ? 1.9 : 3.2))
    const twitch =
      sin(time * 36) * Math.pow(max(0, cos(time * 2.61 + kind)), 19)
    const limp =
      kind === 0 ? Math.pow(max(0, sin(phase + 0.54)), 3) * motion : 0
    // The Raker compresses, launches, folds its legs and lands just after contact.
    const flight = fast
      ? Math.sin(PI * clamp((attackProgress - 0.26) / 0.48))
      : 0
    const landing = fast
      ? Math.sin(PI * clamp((attackProgress - 0.74) / 0.23))
      : 0
    const height =
      (fast ? 38 : heavy ? 48.5 : 51) -
      (fast ? 4.7 : heavy ? 1.61 : 1.1) * cos(phase * 2) * motion -
      3.95 * limp -
      5 * swipe +
      19 * flight -
      5 * landing -
      (fast ? 7 : 3) * wind -
      emerge * (fast ? 13 : 22) +
      0.27 * breath +
      14 * catchRim +
      4 * dragChest -
      4 * rollOver -
      6 * recover
    const yaw = -(fast ? 0.21 : 0.127) * cos(phase) * motion,
      tilt = -0.046 * sway + 0.072 * limp
    hip.position.set(
      (sway * (heavy ? 2.2 : 1.7) + limp * 1.73) * live +
        1.5 * catchRim -
        2.4 * dragChest +
        3.15 * rollOver -
        1.25 * recover,
      height * live + 13 * fall,
      -fall * 3 - 7 * catchRim - 3 * dragChest + 3 * rollOver,
    )
    hip.rotation.set(0, yaw * live - 0.23 * fall, tilt * live + 0.06 * fall)
    const lean =
      (fast ? 0.92 : heavy ? 0.35 : 0.39) +
      0.05 * sin(phase * 2) * motion +
      0.02 * breath +
      0.11 * limp +
      0.44 * swipe -
      0.62 * flight +
      0.12 * landing -
      0.26 * wind -
      0.52 * hit +
      0.33 * emerge -
      (fast ? 0.74 : 0.46) * catchRim +
      (fast ? 0.06 : 0.31) * dragChest +
      0.19 * rollOver +
      0.22 * recover
    chest.rotation.set(
      lean * live - 1.54 * fall,
      (-yaw * 2.15 - 0.47 * swipe - 0.58 * wind + 0.32 * hit) * live,
      ((fast ? 0.084 : 0.06) * sway - 0.21 * hit + 0.095 * limp) * live,
    )
    chest.rotation.y +=
      -0.34 * catchRim + 0.35 * dragChest - 0.31 * rollOver + 0.19 * recover
    chest.rotation.z +=
      0.244 * catchRim - 0.13 * dragChest + 0.17 * rollOver - 0.047 * recover
    neck.rotation.set(
      -lean * 0.5 + 0.04 * breath + 0.11 * twitch,
      0.16 * sin(time * 1.91) + 0.55 * yaw,
      0.085 * sin(time * 2.5) - 0.18 * hit,
    )
    head.rotation.set(
      -lean * 0.46 +
        0.12 +
        0.19 * swipe -
        0.29 * flight -
        0.45 * hit +
        0.41 * emerge +
        0.08 * sin(phase * 2 - 0.73) * motion,
      0.12 * sin(time * 1.71) +
        0.14 * twitch +
        0.58 * yaw +
        0.48 * swipe +
        0.45 * wind,
      (fast ? 0.06 : heavy ? -0.076 : 0.21) +
        0.056 * twitch +
        sin(time * 2) * 0.079 +
        0.21 * limp +
        0.33 * fall,
    )
    neck.rotation.y += scan * 0.27
    head.rotation.y +=
      scan * 0.74 - 0.74 * chest.rotation.y * climbing + 0.16 * flinch
    head.rotation.x +=
      -0.57 * catchRim -
      0.37 * dragChest -
      0.46 * rollOver +
      0.19 * recover -
      0.29 * flinch
    head.rotation.z += 0.15 * scan - 0.36 * flinch - 0.18 * recover
    jaw.position.y = -4.6 - 0.88 * swipe - 0.83 * wind
    jaw.rotation.x =
      0.51 +
      0.13 * breath +
      0.04 * sin(time * 35) +
      0.49 * swipe +
      0.35 * wind +
      0.27 * hit
    jaw.rotation.x += 0.37 * flinch + 0.27 * rollOver - 0.15 * catchRim
    eye.position.x = 0.23 * sin(time * 0.74) + 0.14 * twitch
    eye.scale.y =
      (0.87 + 0.11 * breath + 0.26 * swipe) *
      (1 - ease(clamp(death * 2.1)) * 0.99)
    feelers.rotation.set(
      -0.11 * breath -
        0.18 * swipe +
        0.16 * hit +
        0.3 * emerge +
        (fast ? 0.74 : 0.55) * fall,
      0.12 * sin(time * 2.5),
      0.065 * sin(time * 3.12) + 0.09 * sway,
    )
    if (climbing > 0) {
      feelers.rotation.x += 0.21 * catchRim - 0.37 * dragChest + 0.26 * recover
      feelers.rotation.z += 0.16 * flinch
      torso.copy(hip.quaternion).multiply(chest.quaternion)
      invTorso.copy(torso).invert()
      centre
        .copy(chest.position)
        .applyQuaternion(hip.quaternion)
        .add(hip.position)
    }
    for (let limb of limbs) {
      const { s, arm, fore, hand, claws, thigh, shin, boot } = limb
      const tuck = s === 1 ? firstFoot : secondFoot
      let t = (cycle + (s === 1 ? 0 : 0.5)) % 1
      const drag = kind === 0 && s === 1,
        stance = fast ? 0.35 : heavy ? 0.64 : drag ? 0.68 : 0.57
      const u = clamp((t - stance) / (1 - stance)),
        lift = sin(PI * u)
      const roll =
        (t < stance
          ? -0.196 * clamp(1 - t / 0.1) +
            0.52 * clamp((t - stance + 0.11) / 0.11)
          : 0.52 - 0.716 * ease(u) + 0.45 * lift) *
        motion *
        (drag ? 0.3 : 1)
      const pivot = roll < 0 ? -5 : 11
      const z =
        stride *
          (t < stance ? stance / 2 - t : stance * (ease(u) - 0.5)) *
          motion +
        5 * sin(roll) +
        pivot * (1 - cos(roll)) +
        s * 5 * settle -
        (15 - 8 * s) * flight +
        10 * tuck -
        4 * dragChest
      const y =
        5 * cos(roll) +
        (23 + 5 * s) * flight +
        (fast ? 6 : 10) * tuck +
        pivot * sin(roll) +
        lift * (fast ? 18 : drag ? 2 : 8) * (1.38 - 0.83 * u) * motion
      const dz =
          z * live +
          thigh.position.x * sin(yaw) * live +
          (s === 1 ? 51 : 43) * fall,
        dy =
          height * live +
          13 * fall -
          y * live -
          5 * fall +
          thigh.position.x * sin(tilt) * live
      const len = clamp(Math.hypot(dy, dz), 1.01, 53),
        angle = atan2(dz, dy)
      const hipBend = acos(
        clamp((27 * 27 + len * len - 26 * 26) / (54 * len), -1, 1),
      )
      const knee =
        PI - acos(clamp((27 * 27 + 26 * 26 - len * len) / (54 * 26), -1, 1))
      thigh.rotation.set(
        -angle - hipBend,
        -yaw * live,
        s * 0.046 - 0.035 * sway * live + s * 0.067 * fall,
      )
      thigh.rotation.z += s * (0.185 * tuck + 0.09 * rollOver)
      shin.rotation.x = knee
      boot.rotation.x =
        roll * live - thigh.rotation.x - shin.rotation.x - 0.54 * fall
      const major = s === 1 || fast
      const pendulum =
        s * cos(phase - 0.26) * (fast ? 1.06 : major ? 0.38 : 0.56) * motion
      arm.rotation.set(
        (pendulum -
          lean * 0.81 +
          0.04 * breath +
          0.17 * limp +
          (fast ? 0.52 : 0) +
          wind * (s === 1 ? 1.12 : -0.62) -
          swipe * (s === 1 ? 1.51 : 0.56) +
          hit * 0.39 -
          (fast ? 0.36 : 0.55) * emerge) *
          live -
          0.13 * fall,
        (-s * (0.14 + 0.86 * swipe) - 0.34 * wind) * live,
        s *
          (0.21 +
            0.055 * sin(phase * s) * motion +
            0.53 * wind +
            0.23 * swipe +
            0.32 * fall +
            0.11 * emerge),
      )
      fore.rotation.x =
        (-(fast ? 1.24 : major ? 0.21 : 0.7) -
          0.23 * s * sin(phase - 0.35) * motion -
          0.41 * wind +
          0.12 * swipe -
          0.27 * emerge) *
          live -
        0.2 * fall
      hand.rotation.set(
        0.24 * sin(phase * s - 0.67) * motion +
          0.22 -
          0.39 * swipe +
          0.14 * twitch,
        0.2 * s + sin(time * 3 + s) * 0.17,
        -s * 0.13,
      )
      claws.rotation.x =
        0.22 +
        0.22 * sin(time * 4 + s) +
        0.13 * twitch +
        0.48 * swipe -
        0.49 * wind
      if (climbing > 0) hook(limb, rise, depth, live)
    }
  }
  animate({})
  rig.scale.setScalar(1 / new T.Box3().setFromObject(root, true).max.y)
  stride = strideLengths[kind] / rig.scale.x
  root.updateMatrixWorld(true)
  return { root, animate }
}
