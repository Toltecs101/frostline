// Europa surface equipment. All dimensions local to the first-person camera.
import * as T from './three.module.min.js'
const V = T.Vector3,
  pi = Math.PI,
  tau = 2 * pi,
  { sin, cos } = Math
const pos = (g, x, y, z) => (g.position.set(x, y, z), g)
function joint(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p.add(g)
  return pos(g, x, y, z)
}
function mesh(p, geo, m, x = 0, y = 0, z = 0) {
  const g = new T.Mesh(geo, m)
  p.add(g)
  return pos(g, x, y, z)
}
const axes = { x: new V(1, 0, 0), y: new V(0, 1, 0), z: new V(0, 0, 1) }
function block(p, m, x, y, z, w, h, l, b = 0.003) {
  const a = new T.BoxGeometry(w, h, l, b ? 3 : 1, b ? 3 : 1, b ? 3 : 1)
  if (b > 0) {
    b = Math.min(b, w * 0.45, h * 0.45, l * 0.45)
    const pt = new V(),
      mid = new V(),
      nn = new V(),
      edge = new V(w * 0.5 - b, h * 0.5 - b, l * 0.5 - b),
      neg = edge.clone().negate(),
      { position: r, normal: n } = a.attributes
    for (let i = 0; i < r.count; i++) {
      pt.fromBufferAttribute(r, i)
      mid.copy(pt).clamp(neg, edge)
      nn.copy(pt).sub(mid).normalize()
      pt.copy(mid).addScaledVector(nn, b)
      r.setXYZ(i, ...pt)
      n.setXYZ(i, ...nn)
    }
  }
  return mesh(p, a, m, x, y, z)
}
function cyl(p, m, x, y, z, r, l, ax = 'z', n = 16, r2 = r) {
  const a = mesh(p, new T.CylinderGeometry(r, r2, l, n), m, x, y, z)
  if (ax === 'x') a.rotation.z = -pi / 2
  if (ax === 'z') a.rotation.x = pi / 2
  return a
}
function ring(p, m, x, y, z, r, t = 0.003, ax = 'z') {
  const a = mesh(p, new T.TorusGeometry(r, t, 6, 24), m, x, y, z)
  if (ax === 'x') a.rotation.y = pi / 2
  if (ax === 'y') a.rotation.x = pi / 2
  return a
}
function rod(p, m, a, b, r, s = r, n = 12) {
  const u = new V(...a),
    v = new V(...b),
    d = v.clone().sub(u)
  const g = cyl(p, m, ...v.clone().lerp(u, 0.5), s, d.length(), 'y', n, r)
  g.quaternion.setFromUnitVectors(axes.y, d.normalize())
  return g
}
function conduit(p, m, r, ...coords) {
  return mesh(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(coords.map((c) => new V(...c))),
      coords.length * 3,
      r,
      6,
      false,
    ),
    m,
  )
}
function pad(p, m, x, y, z, w, h, d) {
  let a = mesh(p, new T.SphereGeometry(1, 10, 8), m, x, y, z)
  a.scale.set(w, h, d)
  return a
}
// Combine static pieces on either side of an animated pivot into one draw per finish.
function bake(g, root = true) {
  const batches = new Map()
  for (const o of [...g.children]) {
    if (!o.isMesh) {
      bake(o, false)
      continue
    }
    let batch = batches.get(o.material)
    if (!batch) batches.set(o.material, (batch = []))
    o.updateMatrix()
    batch.push(o.geometry.applyMatrix4(o.matrix))
    g.remove(o)
  }
  for (const [m, arr] of batches) {
    let geom = new T.BufferGeometry(),
      indices = [],
      i = 0
    for (const a of arr) {
      if (a.index) {
        for (let k of a.index.array) indices.push(k + i)
      } else
        for (let j = 0; j < a.attributes.position.count; j++)
          indices.push(i + j)
      i += a.attributes.position.count
    }
    geom.setIndex(indices)
    for (const key of ['position', 'normal', 'uv']) {
      let n = key === 'uv' ? 2 : 3,
        ptr = 0,
        d = new Float32Array(i * n)
      for (const a of arr) {
        d.set(a.attributes[key].array, ptr)
        ptr += a.attributes[key].array.length
      }
      geom.setAttribute(key, new T.BufferAttribute(d, n))
    }
    mesh(g, geom, m)
    for (const a of arr) a.dispose()
  }
  if (root) contact(g)
}
// Sample a local occupancy field in the forward hemisphere of each vertex.
// Baking this once per kit preserves the lip shadows across moving components.
function contact(group) {
  group.updateWorldMatrix(true, true)
  const from = new T.Matrix4().copy(group.matrixWorld).invert()
  const spacing = 100,
    cell = 128,
    universe = new Uint8Array(cell ** 3),
    surfaces = []
  function id(x, y, z) {
    return (
      (Math.round(x) & 127) |
      ((Math.round(y) & 127) << 7) |
      ((Math.round(z) & 127) << 14)
    )
  }
  const tmp = new V(),
    n = new V(),
    m = new T.Matrix4(),
    nm = new T.Matrix3()
  group.traverse((part) => {
    if (!part.isMesh || !part.material.vertexColors) return
    m.multiplyMatrices(from, part.matrixWorld)
    nm.getNormalMatrix(m)
    const g = part.geometry,
      p = g.attributes.position,
      normal = g.attributes.normal
    const field = new Float32Array(6 * p.count)
    for (let i = 0; i < p.count; i++) {
      tmp.fromBufferAttribute(p, i).applyMatrix4(m).multiplyScalar(spacing)
      n.fromBufferAttribute(normal, i).applyNormalMatrix(nm)
      tmp.toArray(field, i * 6)
      n.toArray(field, i * 6 + 3)
      universe[id(tmp.x, tmp.y, tmp.z)] = 1
    }
    surfaces.push({ g, field })
  })
  const rays = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0.71, 0.71, 0],
    [-0.71, 0.71, 0],
    [0.71, 0, 0.71],
    [-0.71, 0, 0.71],
  ]
  for (let { g, field } of surfaces) {
    let colors = new Uint8Array(field.length / 2)
    for (let i = 0; i < field.length; i += 6) {
      let x = field[i],
        y = field[i + 1],
        z = field[i + 2],
        nx = field[i + 3],
        ny = field[i + 4],
        nz = field[i + 5],
        occlusion = 0,
        total = 0
      for (let j = 0; j < rays.length; j++) {
        const a = rays[j],
          dx = a[0],
          dy = a[1],
          dz = a[2],
          dot = nx * dx + ny * dy + nz * dz
        if (dot < 0.2) continue
        total += dot
        for (let d = 1; d <= 4; d++) {
          if (
            universe[
              id(
                x + dx * d + 0.4 * nx,
                y + dy * d + 0.4 * ny,
                z + dz * d + 0.4 * nz,
              )
            ]
          ) {
            occlusion += dot * (1 - 0.16 * d)
            break
          }
        }
      }
      let weight = 1 - (0.72 * occlusion) / Math.max(0.1, total)
      let v = Math.max(0.29, Math.min(1, weight * (0.91 + 0.11 * ny)))
      colors.fill(Math.round(255 * v), i / 2, i / 2 + 3)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3, true))
  }
}
function abrasion(fabric) {
  const size = 256,
    n = size * size
  let seed = 503,
    rnd = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let albedo = new Uint8Array(n * 4),
    rough = new Uint8Array(n * 4),
    normal = new Uint8Array(n * 4),
    height = new Float32Array(n)
  function paint(a, i, r, g = r, b = r) {
    a[4 * i] = T.MathUtils.clamp(r, 0, 255)
    a[4 * i + 1] = T.MathUtils.clamp(g, 0, 255)
    a[4 * i + 2] = T.MathUtils.clamp(b, 0, 255)
    a[4 * i + 3] = 255
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let k = y * size + x
      let edge = Math.min(x, y, 255 - x, 255 - y)
      let dust =
        sin(x * 0.095 + cos(y * 0.052) * 2.2) +
        0.47 * cos(y * 0.039 + x * 0.028) +
        0.24 * sin(0.68 * x - 0.07 * y)
      let grain = rnd() - 0.5,
        pit = rnd() > 0.989
      if (fabric) {
        let weave =
          sin(x * pi * 0.5 + cos(y * pi * 0.25)) * 0.45 +
          cos(y * pi * 0.5 + sin(x * pi * 0.25)) * 0.55
        let seam = x % 32 < 2 || y % 32 < 2 ? 1 : 0
        height[k] = 0.46 * weave + 0.21 * seam + 0.13 * grain
        paint(albedo, k, 183 + grain * 37 + weave * 51 + seam * 35 + dust * 7)
        paint(rough, k, 245 + grain * 20)
      } else {
        let border = Math.exp(-edge / 9)
        let wear = rnd() < border * 0.46
        height[k] =
          0.039 * grain + 0.013 * dust - (pit ? 0.38 : 0) - border * 0.14
        let c =
          204 +
          grain * 35 +
          dust * 16 +
          (wear ? 50 : 0) -
          (pit ? 107 : 0) -
          border * 47
        paint(albedo, k, c, c - 6 * border, c - 11 * border)
        paint(rough, k, (wear ? 93 : 222) + 47 * grain + 21 * dust)
      }
    }
  if (!fabric)
    for (let i = 0; i < 198; i++) {
      let x = rnd() * 256,
        y = rnd() * 256,
        a = rnd() * tau,
        length = 3 + rnd() ** 4 * 45
      for (let j = 0; j < length; j++) {
        let k = ((x + j * cos(a)) & 255) + 256 * ((y + j * sin(a)) & 255)
        height[k] -= 0.18 + rnd() * 0.23
        paint(rough, k, 66 + rnd() * 88)
        paint(albedo, k, rnd() < 0.17 ? 96 : 230 + rnd() * 25)
      }
    }
  for (let i = 0; i < n; i++) {
    let dx = height[(i - 1) & 65535] - height[(i + 1) & 65535],
      dy = height[(i - 256) & 65535] - height[(i + 256) & 65535]
    let l = 127 / Math.hypot(dx, dy, 1)
    paint(normal, i, 128 + dx * l, 128 + dy * l, 128 + l)
  }
  const map = (a) => {
    const t = new T.DataTexture(a, size, size)
    t.generateMipmaps = true
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.anisotropy = 2
    t.needsUpdate = true
    return t
  }
  return { albedo: map(albedo), rough: map(rough), normal: map(normal) }
}
export function makeView(camera) {
  const rig = joint(camera),
    tool = joint(rig),
    mount = joint(tool),
    guard = joint(tool),
    grip = joint(tool)
  const wear = abrasion(false),
    fabric = abrasion(true)
  const coat = (color, metalness = 0.34, roughness = 0.44) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      map: wear.albedo,
      roughnessMap: wear.rough,
      normalMap: wear.normal,
      normalScale: new T.Vector2(0.34, 0.34),
      vertexColors: true,
      envMapIntensity: 0.67,
    })
  const light = (color) => new T.MeshBasicMaterial({ color, toneMapped: false })
  const seal = coat(0x131926, 0.12, 0.7),
    graphite = coat(0x354357, 0.61, 0.35),
    iron = coat(0x6c7f91, 0.58, 0.3),
    rim = coat(0xb0b7bf, 0.57, 0.33),
    ice = coat(0xc2cfdb, 0.22),
    orange = coat(0xef5211),
    voidM = coat(0x060c17, 0.1, 0.53),
    bronze = coat(0xba7033, 0.54, 0.36),
    suit = coat(0x405168, 0.0, 0.94),
    amber = light(0xff803b),
    white = light(0xcdfaff)
  for (let m of [seal, suit])
    Object.assign(m, {
      map: fabric.albedo,
      normalMap: fabric.normal,
      normalScale: new T.Vector2(0.7, 0.7),
      roughnessMap: fabric.rough,
    })
  const palettes = [
    light(0x32edff),
    light(0xff6828),
    light(0xb679ff),
    light(0x84ffa8),
    light(0xffd15a),
    light(0xff385d),
  ]
  const glow = palettes[0]
  function boss(g, x, y, z, r = 0.005) {
    cyl(g, iron, x, y, z, r, 0.003, 'x', 8)
    cyl(g, voidM, x - 0.002, y, z, r * 0.6, 0.003, 'x', 6)
  }
  function plate(g, m, x, y, z, w, h, l) {
    block(g, seal, x, y, z, w + 0.002, h + 0.003, l + 0.003, 0.006)
    block(g, m, x - 0.002, y, z, w, h, l, 0.006)
    for (let s of [-1, 1])
      for (let a of [-1, 1])
        boss(
          g,
          x - w / 2 - 0.002,
          y + s * (h / 2 - 0.01),
          z + a * (l / 2 - 0.011),
          0.004,
        )
  }
  function warn(g, x, y, z, col = orange, k = 4) {
    for (let i = 0; i < k; i++)
      block(g, col, x, y, z + i * 0.012, 0.001, 0.022, 0.005, 0).rotation.x =
        0.43
  }
  function label(g, str, x, y, z, sz, back = false) {
    if (typeof document === 'undefined') return
    const cn = document.createElement('canvas')
    cn.width = 512
    cn.height = 128
    const ctx = cn.getContext('2d')
    if (!ctx?.fillText) return
    ctx.fillStyle = '#fafaf4'
    ctx.font = '900 98px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(str, 256, 64, 500)
    const map = new T.CanvasTexture(cn)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const m = new T.MeshBasicMaterial({
      map,
      color: 0xf6fcff,
      alphaTest: 0.55,
      toneMapped: false,
    })
    let a = mesh(g, new T.PlaneGeometry(sz, sz * 0.25), m, x, y, z)
    if (!back) a.rotation.y = -pi / 2
  }
  // Stitched EVA sleeves with insulation bellows, cuff clamps, fingertip plates and wrist beacon.
  function sleeve(g, a, b, outer, inner) {
    const v = new V(...a),
      u = new V(...b)
    const L = (t) => v.clone().lerp(u, t).toArray()
    rod(g, suit, L(0), L(1), outer, inner)
    // Compression pleats, bunched textile and twin seam piping around the sleeve.
    const dir = u.clone().sub(v).normalize(),
      b1 = new V().crossVectors(dir, axes.x).normalize(),
      b2 = new V().crossVectors(dir, b1)
    const edge = (f, m, r) =>
      new V(...L(f))
        .addScaledVector(b1, r * cos(m))
        .addScaledVector(b2, r * sin(m))
        .toArray()
    const cuff = new T.CylinderGeometry(1, 1, 1, 24, 30, true),
      p = cuff.attributes.position
    for (let i = 0; i < p.count; i++) {
      let t = p.getY(i) + 0.5,
        f = 0.015 + t * 0.56,
        angle = Math.atan2(p.getZ(i), p.getX(i))
      let crease = Math.sin(
        45 * t + sin(4 * angle + 8 * t) + 0.86 * sin(angle + 2 * t),
      )
      let bias =
        0.004 * cos(8 * angle + t * 8) + 0.0013 * sin(15 * angle + 17 * t)
      let radius =
        T.MathUtils.lerp(outer, inner, f) * 1.095 + bias + 0.004 * crease
      p.setXYZ(i, ...edge(f, angle, radius))
    }
    cuff.computeVertexNormals()
    mesh(g, cuff, suit)
    for (let offset of [-0.09, 0.09]) {
      let coords = []
      for (let i = 0; i <= 14; i++) {
        let f = (0.53 * i) / 14,
          angle = -0.36 + offset + 0.15 * sin(f * 6)
        coords.push(edge(f, angle, T.MathUtils.lerp(outer, inner, f) * 1.15))
      }
      conduit(g, seal, 0.0024, ...coords)
    }
    for (let j = 0; j < 12; j++) {
      let m = (j * tau) / 12
      let r = inner * 1.16
      rod(g, seal, edge(0.589, m, r), edge(0.67, m, r), 0.003, 0.003, 6)
      rod(g, iron, edge(0.615, m, r), edge(0.635, m, r), 0.004, 0.004, 8)
    }

    for (let i = 1; i <= 8; i++) {
      let t = i * 0.068,
        r = T.MathUtils.lerp(outer, inner, t)
      rod(g, i % 2 ? seal : suit, L(t), L(t + 0.06), r * 1.08, r, 16)
    }
    for (let [s, t, r, m] of [
      [0.54, 0.76, 1.13, seal],
      [0.56, 0.73, 1.16, ice],
      [0.68, 0.72, 1.17, orange],
      [0.76, 0.96, 1.12, graphite],
      [0.78, 0.8, 1.16, rim],
      [0.83, 0.85, 1.13, seal],
      [0.9, 0.93, 1.14, iron],
      [0.96, 1.02, 0.99, seal],
    ])
      rod(g, m, L(s), L(t), inner * r, inner * r, 16)
  }
  sleeve(guard, [-0.41, -0.38, 0.11], [-0.114, -0.136, -0.41], 0.085, 0.059)
  pad(guard, seal, -0.067, -0.122, -0.457, 0.081, 0.053, 0.104).rotation.y =
    -0.37
  const wrist = joint(guard, -0.171, -0.145, -0.324)
  wrist.rotation.set(-0.3, -0.48, 0.45)
  block(wrist, seal, 0, 0, 0, 0.089, 0.035, 0.09, 0.009)
  block(wrist, iron, 0, 0.012, 0, 0.081, 0.02, 0.078, 0.005)
  block(wrist, voidM, 0, 0.021, 0, 0.063, 0.008, 0.064)
  for (let i = 0; i < 4; i++)
    block(
      wrist,
      i < 3 ? glow : amber,
      0.015 - i * 0.011,
      0.026,
      0,
      0.007,
      0.002,
      0.035,
      0,
    )
  for (let j = 0; j < 4; j++) {
    let z = -0.525 + j * 0.034,
      y = -0.119 + Math.sin(j) * 0.006
    rod(guard, seal, [-0.061, y, z], [0.045, y, z], 0.021, 0.019)
    rod(guard, graphite, [0.04, y, z], [0.068, y + 0.042, z], 0.017, 0.019)
    pad(guard, seal, 0.065, y + 0.046, z, 0.021, 0.025, 0.018)
    pad(guard, suit, -0.073, y + 0.006, z, 0.037, 0.033, 0.02)
    block(
      guard,
      graphite,
      -0.093,
      y + 0.024,
      z,
      0.031,
      0.018,
      0.028,
      0.005,
    ).rotation.z = 0.28
  }
  const thumb = joint(guard)
  rod(
    thumb,
    seal,
    [-0.102, -0.1, -0.437],
    [-0.094, -0.048, -0.494],
    0.032,
    0.025,
  )
  pad(thumb, graphite, -0.092, -0.043, -0.507, 0.024, 0.025, 0.041).rotation.x =
    0.22
  block(
    thumb,
    iron,
    -0.111,
    -0.035,
    -0.493,
    0.007,
    0.022,
    0.035,
    0.003,
  ).rotation.x = 0.32
  // Under-thumb articulation and palm form a continuous glove when the thumb extends.
  pad(guard, seal, -0.101, -0.081, -0.441, 0.036, 0.054, 0.041)
  pad(guard, suit, -0.117, -0.088, -0.446, 0.03, 0.047, 0.034)
  block(
    guard,
    graphite,
    -0.144,
    -0.079,
    -0.447,
    0.008,
    0.046,
    0.046,
    0.003,
  ).rotation.z = -0.27
  for (let i = 0; i < 3; i++)
    block(
      guard,
      iron,
      -0.15,
      -0.09 + i * 0.011,
      -0.447,
      0.006,
      0.004,
      0.027,
      0.001,
    )
  pad(thumb, seal, -0.104, -0.107, -0.434, 0.032, 0.036, 0.032)
  rod(
    thumb,
    suit,
    [-0.103, -0.103, -0.44],
    [-0.098, -0.078, -0.46],
    0.03,
    0.033,
  )
  rod(
    thumb,
    graphite,
    [-0.103, -0.079, -0.461],
    [-0.098, -0.073, -0.468],
    0.033,
    0.032,
  )
  rod(grip, suit, [0.22, -0.39, 0.16], [0.35, -0.78, 0.23], 0.084, 0.112)
  sleeve(grip, [0.22, -0.39, 0.16], [0.065, -0.148, -0.117], 0.085, 0.06)
  pad(grip, seal, 0.027, -0.124, -0.123, 0.067, 0.061, 0.079)
  for (let j = 0; j < 4; j++) {
    let y = -0.081 - j * 0.025
    pad(grip, graphite, -0.018, y, -0.169, 0.041, 0.017, 0.029)
    rod(grip, seal, [-0.042, y, -0.165], [-0.036, y, -0.099], 0.015, 0.018)
  }
  const kits = []
  // Build the hand rig once and cache each equipment rig after first use.
  bake(rig)
  function build(mode) {
    const root = joint(mount),
      lit = palettes[mode],
      cer = [ice, orange, coat(0x535077)][mode],
      secondary = [orange, ice, bronze][mode]
    const rotor = joint(root, 0, 0, -0.57),
      vent = joint(root),
      flap = joint(root),
      pulse = joint(root)
    const kit = (kits[mode] = { root, rotor, vent, flap, pulse })
    if (mode >= 3) {
      alienKit(mode, kit, lit)
      detail(mode, kit, lit)
      bake(root)
      return
    }
    // Backbone, insulated handgrip and quick-read induction gauge.
    block(root, seal, 0, -0.014, -0.232, 0.129, 0.119, 0.66, 0.019)
    block(root, graphite, 0, 0.009, -0.154, 0.139, 0.12, 0.493, 0.017)
    block(root, seal, 0, -0.062, -0.45, 0.114, 0.069, 0.25, 0.011)
    for (let i = 0; i < 9; i++)
      block(
        root,
        graphite,
        0,
        -0.071,
        -0.535 + i * 0.023,
        0.124,
        0.046,
        0.016,
        0.004,
      )
    for (let s of [-1, 1]) {
      block(root, iron, 0.067 * s, -0.044, -0.213, 0.017, 0.012, 0.476)
      block(root, seal, 0.06 * s, 0.062, -0.115, 0.021, 0.018, 0.392)
      for (let i = 0; i < 20; i++)
        block(
          root,
          iron,
          s * 0.06,
          0.071,
          -0.303 + i * 0.019,
          0.016,
          0.005,
          0.008,
          0.001,
        )
      conduit(
        root,
        seal,
        0.01,
        [0.059 * s, -0.018, -0.458],
        [0.091 * s, -0.035, -0.315],
        [0.105 * s, -0.067, -0.188],
        [0.091 * s, -0.055, 0.012],
        [0.065 * s, -0.02, 0.074],
      )
      conduit(
        root,
        secondary,
        0.005,
        [0.064 * s, -0.013, -0.459],
        [0.09 * s, -0.03, -0.315],
        [0.103 * s, -0.052, -0.188],
        [0.086 * s, -0.04, 0.006],
        [0.065 * s, -0.011, 0.058],
      )
    }
    // Recessed rear readout and layered armor.
    block(root, voidM, 0, 0.013, 0.08, 0.148, 0.127, 0.062, 0.014)
    block(root, cer, 0, 0.026, 0.094, 0.139, 0.106, 0.058, 0.013)
    block(root, graphite, 0, 0.031, 0.117, 0.117, 0.082, 0.026, 0.009)
    block(root, seal, 0, 0.039, 0.13, 0.088, 0.041, 0.008)
    const capacity = (kit.capacity = { value: 1 })
    const meter = new T.ShaderMaterial({
      uniforms: { remaining: capacity, ink: { value: lit.color } },
      vertexShader: `
        varying float index;
        void main() {
          index=floor((position.x+.0365)/.0105);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying float index;
        uniform vec3 ink;
        uniform float remaining;
        void main() {
          vec3 color=index<.5 ? vec3(1.,.19,.013) : ink;
          gl_FragColor=vec4(mix(vec3(.007,.015,.025),color,step(index+.15,remaining*7.)),1.);
          #include <colorspace_fragment>
        }`,
    })
    for (let i = 0; i < 7; i++)
      block(
        root,
        meter,
        0.031 - i * 0.0105,
        0.039,
        0.135,
        0.006,
        0.021,
        0.002,
        0,
      )
    block(root, cer, 0, 0.066, -0.006, 0.105, 0.028, 0.169, 0.008)
    block(root, secondary, 0, 0.067, -0.044, 0.107, 0.03, 0.018)
    for (let i = 0; i < 4; i++)
      block(
        root,
        seal,
        0,
        0.079,
        -0.023 + i * 0.019,
        0.065,
        0.006,
        0.009,
        0.001,
      )
    const hud = joint(root, 0, 0.095, -0.147)
    block(hud, seal, 0, -0.011, 0, 0.122, 0.049, 0.122, 0.009)
    block(hud, iron, 0, -0.009, 0, 0.112, 0.039, 0.127, 0.006)
    block(hud, voidM, 0, -0.008, 0.063, 0.089, 0.03, 0.007)
    label(hud, ['IC-07', 'SH-22', 'PV-03'][mode], 0, -0.008, 0.067, 0.084, true)
    // Open optic frame. The negative space aligns with the reticle during focus.
    for (let s of [-1, 1]) {
      block(hud, seal, 0.047 * s, 0.028, 0, 0.014, 0.076, 0.048)
      block(hud, cer, 0.056 * s, 0.025, -0.002, 0.009, 0.065, 0.041)
      block(hud, lit, 0.047 * s, 0.026, 0.025, 0.005, 0.02, 0.002, 0)
      block(
        hud,
        graphite,
        0.039 * s,
        0.065,
        0,
        0.015,
        0.036,
        0.046,
      ).rotation.z = 0.72 * s
      cyl(hud, graphite, 0.063 * s, 0, 0, 0.017, 0.019, 'x', 12)
      cyl(hud, iron, 0.074 * s, 0, 0, 0.012, 0.006, 'x', 10)
    }
    block(hud, seal, 0, 0.075, 0, 0.065, 0.013, 0.045)
    block(hud, iron, 0, 0.082, 0, 0.063, 0.005, 0.041, 0.001)
    block(root, voidM, 0, 0.065, -0.303, 0.096, 0.028, 0.172, 0.006)
    for (let i = 0; i < 8; i++)
      block(root, iron, 0, 0.077, -0.39 + i * 0.021, 0.075, 0.014, 0.011, 0.002)
    // Independent optic crowns, color-coded safeties and engraved surface tags.
    if (mode === 1) {
      for (let s of [-1, 1]) {
        block(
          hud,
          graphite,
          s * 0.058,
          0.045,
          0.007,
          0.024,
          0.055,
          0.058,
          0.006,
        )
        block(hud, orange, s * 0.064, 0.049, 0.012, 0.021, 0.045, 0.054, 0.004)
        block(hud, ice, s * 0.061, 0.043, 0.04, 0.008, 0.019, 0.002, 0)
      }
      block(hud, orange, 0, 0.079, 0.006, 0.116, 0.018, 0.062)
      block(hud, voidM, 0, 0.08, 0.038, 0.079, 0.013, 0.003, 0.001)
      block(hud, amber, 0, 0.08, 0.04, 0.033, 0.003, 0.001, 0)
    } else if (mode === 2) {
      for (let i = 0; i < 3; i++)
        ring(
          hud,
          i === 1 ? lit : graphite,
          0,
          0.04,
          0.039 - i * 0.032,
          0.063,
          i === 1 ? 0.005 : 0.013,
        )
      ring(hud, bronze, 0, 0.04, 0.051, 0.062, 0.005)
      for (let s of [-1, 1]) {
        block(hud, lit, s * 0.065, 0.039, 0.058, 0.006, 0.014, 0.002, 0)
        block(hud, bronze, s * 0.06, 0.039, 0.002, 0.016, 0.035, 0.1)
      }
    } else {
      for (let s of [-1, 1]) {
        cyl(hud, graphite, s * 0.047, 0.003, 0.054, 0.009, 0.008, 'z', 8)
        cyl(hud, seal, s * 0.047, 0.003, 0.059, 0.005, 0.004, 'z', 6)
        block(hud, iron, s * 0.048, 0.052, 0.025, 0.013, 0.018, 0.005, 0.001)
      }
      block(hud, cer, 0, 0.082, 0, 0.052, 0.011, 0.043)
      block(hud, seal, 0, 0.083, 0.023, 0.038, 0.008, 0.001, 0)
      block(hud, lit, 0, 0.083, 0.024, 0.023, 0.002, 0.001, 0)
    }
    for (let side of [-1, 1]) {
      block(
        root,
        graphite,
        side * 0.045,
        0.079,
        0.022,
        0.01,
        0.005,
        0.093,
        0.001,
      )
      block(root, iron, side * 0.045, 0.082, 0.028, 0.004, 0.002, 0.065, 0)
      for (let j = 0; j < 2; j++) {
        let z = -0.062 + j * 0.13
        cyl(root, graphite, side * 0.031, 0.081, z, 0.007, 0.005, 'y', 10)
        cyl(root, voidM, side * 0.031, 0.084, z, 0.003, 0.002, 'y', 6)
      }
      cyl(root, iron, side * 0.05, 0.01, 0.13, 0.006, 0.007, 'z', 8)
      cyl(root, voidM, side * 0.05, 0.01, 0.134, 0.003, 0.003, 'z', 6)
    }
    block(root, graphite, 0, 0.08, 0.094, 0.092, 0.008, 0.042, 0.002)
    block(root, voidM, 0, 0.084, 0.094, 0.066, 0.001, 0.025, 0)
    for (let i = 0; i < 17; i++)
      block(
        root,
        i === 16 ? secondary : iron,
        i * 0.0035 - 0.028,
        0.085,
        0.094,
        i % 3 === 0 ? 0.002 : 0.001,
        0.001,
        0.018,
        0,
      )
    block(root, seal, 0, 0.004, 0.132, 0.075, 0.011, 0.005, 0.001)
    for (let i = 0; i < 5; i++)
      block(root, iron, 0.025 - 0.012 * i, 0.004, 0.135, 0.008, 0.006, 0.001, 0)
    plate(root, cer, -0.064, 0.007, 0.004, 0.029, 0.099, 0.128)
    warn(root, -0.081, 0.019, -0.026, mode === 0 ? orange : voidM)
    block(root, seal, -0.081, -0.014, 0.004, 0.003, 0.018, 0.101, 0.001)
    label(
      root,
      ['POLAR', 'CINDER', 'UMBRA'][mode],
      -0.083,
      -0.014,
      0.004,
      0.077,
    )
    plate(root, graphite, -0.07, 0.009, -0.165, 0.017, 0.091, 0.193)
    block(root, voidM, -0.081, 0.021, -0.164, 0.008, 0.046, 0.151)
    for (let i = 0; i < 8; i++) {
      let z = -0.224 + i * 0.017
      block(root, lit, -0.086, 0.019, z, 0.003, 0.03, 0.006, 0).rotation.x = 0.3
      block(
        vent,
        iron,
        -0.088,
        0.023,
        z,
        0.007,
        0.042,
        0.008,
        0.001,
      ).rotation.x = 0.3
    }
    plate(flap, cer, -0.071, 0.009, -0.343, 0.021, 0.095, 0.134)
    block(flap, secondary, -0.085, 0.008, -0.334, 0.006, 0.093, 0.027)
    boss(flap, -0.088, 0.015, -0.335, 0.009)
    kits[mode].emitter = joint(pulse, 0, 0, [-0.888, -0.767, -1.068][mode])
    if (mode === 0) {
      // Ion. Twin superconducting spirals suspended between four ceramic petals.
      cyl(root, graphite, 0, 0, -0.518, 0.083, 0.201, 'z', 12)
      cyl(root, seal, 0, 0, -0.664, 0.056, 0.354)
      for (let s of [-1, 1]) {
        block(root, cer, 0.058 * s, 0.016, -0.466, 0.049, 0.113, 0.123, 0.012)
        block(root, graphite, 0.062 * s, 0.016, -0.47, 0.047, 0.066, 0.045)
      }
      for (let z of [-0.543, -0.756]) {
        cyl(root, seal, 0, 0, z, 0.101, 0.047, 'z', 12)
        cyl(root, iron, 0, 0, z, 0.106, 0.015, 'z', 12)
        ring(root, lit, 0, 0, z + 0.019, 0.099, 0.004)
        for (let j = 0; j < 12; j++) {
          let a = (j * tau) / 12,
            x = 0.101 * cos(a),
            y = 0.101 * sin(a)
          block(root, graphite, x, y, z, 0.019, 0.025, 0.047).rotation.z = a
        }
      }
      for (let j = 0; j < 3; j++) {
        let points = []
        for (let i = 0; i <= 25; i++) {
          let a = i * 0.43 + (j * tau) / 3
          points.push([0.07 * cos(a), 0.07 * sin(a), 0.005 - i * 0.0067])
        }
        conduit(rotor, lit, 0.009, ...points)
      }
      for (let j = 0; j < 4; j++) {
        const petal = joint(pulse)
        petal.rotation.z = pi * 0.25 + j * pi * 0.5
        block(petal, graphite, 0, 0.083, -0.66, 0.05, 0.025, 0.247)
        block(petal, cer, 0, 0.098, -0.635, 0.055, 0.019, 0.15, 0.006)
        block(petal, secondary, 0, 0.101, -0.587, 0.056, 0.017, 0.021)
        block(petal, cer, 0, 0.085, -0.806, 0.056, 0.038, 0.095, 0.008)
      }
      cyl(pulse, iron, 0, 0, -0.807, 0.071, 0.092)
      cyl(pulse, lit, 0, 0, -0.843, 0.073, 0.013)
      cyl(pulse, seal, 0, 0, -0.865, 0.065, 0.028)
      // Bayonet-style external power bus and clamp.
      conduit(
        root,
        bronze,
        0.011,
        [-0.082, 0.023, -0.511],
        [-0.117, 0.012, -0.47],
        [-0.119, 0.035, -0.405],
        [-0.09, 0.035, -0.382],
      )
      cyl(root, iron, -0.092, 0.035, -0.382, 0.018, 0.026, 'x', 8)
    } else if (mode === 1) {
      // Shatter. Broad split resonator, honeycomb baffles and variable aperture flywheel.
      cyl(root, graphite, 0, 0, -0.42, 0.126, 0.227, 'z', 10)
      cyl(root, voidM, 0, 0, -0.42, 0.132, 0.174, 'z', 10)
      for (let i = 0; i < 10; i++) {
        const f = joint(root, 0, 0, -0.42)
        f.rotation.z = (i * tau) / 10
        block(f, orange, 0, 0.129, 0, 0.066, 0.026, 0.156, 0.008)
        block(f, seal, 0, 0.144, 0, 0.045, 0.005, 0.074, 0.001)
        block(f, lit, 0, 0.147, 0, 0.035, 0.003, 0.058, 0)
      }
      for (let s of [-1, 1]) {
        let v = s * 0.071
        cyl(pulse, seal, v, 0.01, -0.61, 0.073, 0.268, 'z', 10)
        cyl(pulse, iron, v, 0.01, -0.605, 0.076, 0.143, 'z', 10)
        for (let j = 0; j < 5; j++) {
          cyl(
            pulse,
            j % 2 === 0 ? graphite : lit,
            v,
            0.01,
            -0.687 + j * 0.029,
            0.08,
            0.014,
            'z',
            10,
          )
        }
        block(root, cer, v, 0.085, -0.626, 0.117, 0.028, 0.201, 0.013)
        block(root, secondary, v, 0.097, -0.63, 0.105, 0.007, 0.035)
        block(root, graphite, v, 0.098, -0.568, 0.088, 0.013, 0.039, 0.005)
        block(root, cer, s * 0.148, 0.015, -0.63, 0.028, 0.101, 0.176, 0.009)
        for (let j = 0; j < 6; j++)
          block(
            root,
            seal,
            s * 0.162,
            0.018,
            -0.684 + j * 0.022,
            0.005,
            0.066,
            0.013,
            0.001,
          ).rotation.x = 0.32
        cyl(pulse, graphite, v, 0.01, -0.743, 0.08, 0.054, 'z', 10)
        cyl(pulse, amber, v, 0.01, -0.72, 0.081, 0.008, 'z', 10)
      }
      rotor.position.set(-0.137, 0.018, -0.401)
      ring(root, iron, -0.138, 0.018, -0.401, 0.082, 0.009, 'x')
      cyl(root, voidM, -0.138, 0.018, -0.401, 0.078, 0.016, 'x')
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8
        block(
          rotor,
          graphite,
          -0.018,
          0.047 * cos(a),
          0.047 * sin(a),
          0.018,
          0.049,
          0.021,
        ).rotation.x = a + 0.26
        block(
          rotor,
          lit,
          -0.029,
          0.049 * cos(a),
          0.049 * sin(a),
          0.006,
          0.034,
          0.008,
          0,
        ).rotation.x = a + 0.26
      }
      cyl(rotor, iron, -0.024, 0, 0, 0.029, 0.018, 'x', 8)
      cyl(rotor, voidM, -0.035, 0, 0, 0.021, 0.008, 'x', 8)
      cyl(rotor, lit, -0.04, 0, 0, 0.009, 0.006, 'x', 8)
      plate(root, orange, -0.092, 0.021, -0.18, 0.015, 0.117, 0.139)
      warn(root, -0.103, 0.028, -0.223, seal, 7)
      block(root, secondary, 0, 0.059, 0.027, 0.165, 0.047, 0.065, 0.007)
    } else {
      // Phase. Forked obsidian fins carrying a floating column of violet crystals.
      cyl(root, graphite, 0, 0, -0.48, 0.083, 0.267, 'z', 8)
      for (let s of [-1, 1]) {
        let rail = joint(pulse, s * 0.066, 0, -0.76)
        rail.rotation.y = s * 0.09
        block(rail, voidM, 0, 0.008, 0, 0.052, 0.112, 0.553, 0.018)
        block(rail, cer, s * 0.006, 0.018, 0, 0.051, 0.084, 0.515, 0.015)
        block(rail, lit, 0, 0.059, 0, 0.025, 0.007, 0.466)
        block(rail, bronze, 0, -0.039, 0.006, 0.057, 0.014, 0.452)
        block(rail, iron, s * 0.026, 0.012, 0.009, 0.016, 0.036, 0.404)
        for (let j = 0; j < 6; j++)
          block(
            rail,
            bronze,
            0,
            0.021,
            -0.156 + j * 0.024,
            0.063,
            0.094,
            0.011,
          ).rotation.x = 0.37
        block(
          rail,
          graphite,
          0,
          0.035,
          -0.238,
          0.06,
          0.105,
          0.083,
          0.016,
        ).rotation.x = -0.32
        block(
          rail,
          lit,
          s * 0.03,
          0.027,
          -0.234,
          0.004,
          0.056,
          0.016,
          0,
        ).rotation.x = -0.32
      }
      for (let i = 0; i < 6; i++) {
        let a = mesh(
          rotor,
          new T.OctahedronGeometry(0.039),
          i % 2 === 0 ? lit : white,
          0,
          0.025,
          -0.041 - i * 0.07,
        )
        a.rotation.z = i * 0.9
      }
      ring(root, bronze, 0, 0, -0.5, 0.115, 0.011)
      ring(root, lit, 0, 0, -0.518, 0.114, 0.004)
      block(root, cer, 0, 0.09, -0.35, 0.112, 0.056, 0.239, 0.015)
      for (let i = 0; i < 4; i++)
        block(root, bronze, 0, 0.116, -0.314 - i * 0.038, 0.106, 0.008, 0.018)
      for (let i = 0; i < 3; i++) {
        let z = -0.225 + i * 0.057
        cyl(root, graphite, -0.094, 0.01, z, 0.031, 0.118, 'y', 8)
        cyl(root, lit, -0.094, 0.01, z, 0.032, 0.073, 'y', 8)
        cyl(root, bronze, -0.094, 0.071, z, 0.026, 0.023, 'y', 8)
        block(root, cer, -0.127, 0.01, z, 0.009, 0.109, 0.012)
      }
      cyl(root, bronze, -0.065, 0.011, -0.003, 0.065, 0.075, 'z', 8)
      cyl(root, voidM, -0.065, 0.011, 0.02, 0.056, 0.055, 'z', 8)
      ring(root, lit, -0.065, 0.011, 0.048, 0.039, 0.005)
      cyl(root, lit, -0.065, 0.011, 0.048, 0.013, 0.008, 'z', 6)
    }
    // Controls etched into the industrial fascia, with a live temperature bar.
    const needle = joint(root, -0.052, 0.039, 0.135)
    for (let i = 0; i < 6; i++)
      block(
        root,
        iron,
        -0.052,
        0.024 + i * 0.006,
        0.135,
        0.009,
        0.002,
        0.001,
        0,
      )
    block(needle, lit, 0, 0, 0.002, 0.012, 0.005, 0.002, 0)
    for (let i = 0; i < 6; i++) {
      block(
        root,
        graphite,
        -0.081,
        -0.017,
        -0.215 + i * 0.019,
        0.011,
        0.011,
        0.013,
        0.001,
      )
      block(
        root,
        lit,
        -0.087,
        -0.017,
        -0.215 + i * 0.019,
        0.002,
        0.004,
        0.008,
        0,
      )
    }
    label(root, ['A 01', 'B 02', 'C 03'][mode], -0.085, -0.012, -0.302, 0.046)
    label(root, ['07', '22', '03'][mode], 0, 0.003, 0.136, 0.026, true)
    kit.extra = ({ warm }) => (needle.position.y = 0.024 + 0.031 * warm)
    detail(mode, kit, lit)
    bake(root)
  }
  // The display lives on the tool. The segmented row gives remaining thermal
  // capacity, the moving trace the amplitude of the most recent discharge.
  function telemetry(g, color, y, z) {
    const panel = joint(g, 0, y, z)
    panel.rotation.x = -1.27
    block(panel, graphite, 0, 0, -0.004, 0.081, 0.058, 0.012, 0.005)
    block(panel, voidM, 0, 0, 0.001, 0.074, 0.052, 0.006, 0.002)
    for (const s of [-1, 1]) {
      block(panel, rim, 0.037 * s, 0, 0.001, 0.003, 0.038, 0.006, 0)
      for (let i = 0; i < 2; i++)
        cyl(
          panel,
          iron,
          0.036 * s,
          i ? -0.022 : 0.022,
          0.003,
          0.0034,
          0.005,
          'z',
          6,
        )
    }
    const status = new T.Vector4()
    const screen = new T.ShaderMaterial({
      uniforms: { ink: { value: color }, status: { value: status } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform vec3 ink;
        uniform vec4 status;
        void main() {
          vec3 col=mix(ink,vec3(1.,.04,.004),smoothstep(.68,.96,status.y));
          float id=floor(p.x*10.);
          float power=1.-step(10.-9.99*status.y,id);
          float gap=abs(fract(p.x*10.)-.5);
          float ticks=1.-smoothstep(.28,.44,gap);
          float row=smoothstep(.04,.10,p.y)*(1.-smoothstep(.32,.38,p.y));
          float x=p.x*8.-status.x*3.;
          float wave=sin(x*2.1)*(.035+.22*status.z)*cos(x*.52);
          float trace=abs(p.y-.684-wave);
          float inkLevel=row*ticks*(.07+.88*power)+.9*exp(-25.*trace);
          inkLevel+=.15*exp(-7.*trace)+.1*step(.92,p.y)*ticks;
          inkLevel=mix(inkLevel,.35+.55*row,status.w);
          gl_FragColor=vec4(vec3(.002,.006,.01)+col*inkLevel,1.);
          #include <colorspace_fragment>
        }`,
    })
    mesh(panel, new T.PlaneGeometry(0.067, 0.046), screen, 0, 0, 0.0044)
    return status
  }
  function detail(mode, kit, lit) {
    const { root, rotor } = kit
    const base = lit.color.clone(),
      whiteHeat = new T.Color(0xfff8e4)
    const accent = light(
      [0x2595ff, 0xffbd50, 0xff8ffc, 0x25dbeb, 0xff691b, 0xfe8e38][mode],
    )
    const cold = accent.color.clone()
    const enamel = coat(
      [0x146888, 0x812510, 0x462060, 0x036765, 0xc67829, 0x650d24][mode],
      0.52,
      0.21,
    )
    const panel =
      mode < 5
        ? telemetry(
            root,
            lit.color,
            mode < 3 ? 0.094 : 0.122,
            mode < 3 ? 0.002 : 0.034,
          )
        : null
    const ticks = (g, radius, n, l, w, mat, z = 0) => {
      for (let i = 0; i < n; i++) {
        let a = (tau * i) / n
        block(
          g,
          i % 4 ? mat : white,
          cos(a) * radius,
          sin(a) * radius,
          z,
          i % 4 ? l : l * 1.35,
          w,
          0.002,
          0,
        ).rotation.z = a
      }
    }
    // A small additive halo anchored to each luminous surface keeps the
    // colours legible in dim light. Depth testing lets the housing occlude it.
    const halo = new T.ShaderMaterial({
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      uniforms: { tint: { value: lit.color }, energy: { value: 0 } },
      vertexShader: `
        varying vec2 xy;
        void main() {
          xy=2.*uv-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float energy;
        varying vec2 xy;
        void main() {
          float falloff=max(0.,1.-dot(xy,xy));
          gl_FragColor=vec4(tint,energy*falloff*falloff*falloff);
        }`,
    })
    function glow(g, x, y, z, w, h = w) {
      return mesh(g, new T.PlaneGeometry(w, h), halo, x, y, z)
    }
    let animate
    if (mode === 0) {
      // Porcelain saddle, polished edge, field monitor with two moving arcs.
      block(root, seal, -0.082, 0.055, -0.151, 0.061, 0.073, 0.163, 0.009)
      block(root, ice, -0.083, 0.066, -0.153, 0.062, 0.067, 0.14, 0.011)
      for (let j = 0; j < 6; j++) {
        let z = -0.204 + j * 0.018
        block(
          root,
          enamel,
          -0.09,
          0.099,
          z,
          0.034,
          0.006,
          0.009,
          0.001,
        ).rotation.z = 0.11
        block(
          root,
          accent,
          -0.115,
          0.066,
          z,
          0.004,
          0.037,
          0.006,
          0,
        ).rotation.x = 0.29
      }
      block(root, orange, -0.082, 0.065, -0.19, 0.067, 0.076, 0.012)
      const hub = joint(root, -0.086, 0.063, -0.072)
      hub.rotation.y = -0.36
      glow(hub, 0, 0, 0.037, 0.151)
      cyl(hub, graphite, 0, 0, 0, 0.045, 0.035, 'z', 12)
      cyl(hub, voidM, 0, 0, 0.016, 0.042, 0.008)
      ring(hub, rim, 0, 0, 0.02, 0.041, 0.0025)
      ticks(hub, 0.034, 24, 0.006, 0.002, lit, 0.021)
      const phase = joint(hub, 0, 0, 0.023)
      for (let j = 0; j < 2; j++)
        mesh(
          phase,
          new T.TorusGeometry(0.023, 0.003, 5, 17, pi * 0.77),
          accent,
        ).rotation.z = j * pi
      cyl(hub, enamel, 0, 0, 0.023, 0.016, 0.006, 'z', 8)
      pad(hub, lit, 0, 0, 0.026, 0.01, 0.01, 0.007)
      pad(hub, white, -0.003, 0.003, 0.032, 0.004, 0.004, 0.002)
      animate = (t, h, f, k) => {
        phase.rotation.z = t * 1.35 + h * 5 + f * 0.7 + k
      }
    } else if (mode === 1) {
      // Each half of the paired honeycomb opens a fraction after the first pulse.
      const screens = []
      for (let s of [-1, 1]) {
        block(
          root,
          graphite,
          s * 0.094,
          0.077,
          -0.188,
          0.065,
          0.062,
          0.148,
          0.009,
        )
        block(root, orange, s * 0.094, 0.103, -0.19, 0.061, 0.026, 0.131, 0.006)
        for (let j = 0; j < 5; j++)
          block(
            root,
            j === 4 ? ice : seal,
            s * 0.094,
            0.116,
            -0.236 + j * 0.02,
            0.045,
            0.004,
            0.009,
            0,
          ).rotation.y = -s * 0.36
        const c = joint(root, s * 0.092, 0.081, -0.109)
        c.rotation.y = s * 0.42
        glow(c, 0, 0, 0.042, 0.121)
        cyl(c, iron, 0, 0, 0, 0.047, 0.02, 'z', 6)
        cyl(c, voidM, 0, 0, 0.011, 0.043, 0.005, 'z', 6)
        const lattice = joint(c, 0, 0, 0.014)
        screens.push(lattice)
        for (let j = 0; j < 7; j++) {
          let a = ((j + 0.5) * pi) / 3,
            r = j === 6 ? 0 : 0.023
          let x = r * cos(a),
            y = r * sin(a)
          cyl(lattice, enamel, x, y, 0, 0.013, 0.011, 'z', 6)
          cyl(lattice, j === 6 ? accent : lit, x, y, 0.006, 0.01, 0.004, 'z', 6)
          cyl(lattice, seal, x, y, 0.009, 0.006, 0.003, 'z', 6)
        }
      }
      ring(rotor, accent, -0.032, 0, 0, 0.073, 0.002, 'x')
      animate = (t, h, f, k) =>
        screens.forEach((g, i) => {
          g.position.z = 0.014 + 0.012 * k + 0.006 * h
          g.rotation.z = (i ? 1 : -1) * (0.25 * k + 0.11 * f)
        })
    } else if (mode === 2) {
      // Astronomical clockwork and floating crystal crowns.
      const disc = joint(root, 0, 0.135, -0.086)
      ticks(disc, 0.061, 36, 0.008, 0.0027, accent)
      const crystals = joint(root, -0.094, 0.084, -0.168)
      for (let j = -1; j < 2; j++) {
        let z = j * 0.057
        glow(crystals, 0, 0.018, z + 0.016, 0.083)
        cyl(root, voidM, -0.094, 0.083, z - 0.168, 0.019, 0.004, 'y', 8)
        ring(root, accent, -0.094, 0.086, z - 0.168, 0.017, 0.002, 'y')
        let crystal = mesh(
          crystals,
          new T.OctahedronGeometry(0.015),
          j ? lit : accent,
          0,
          0.017,
          z,
        )
        crystal.scale.y = 1.4
        for (let s of [-1, 1]) {
          block(
            root,
            bronze,
            -0.119,
            0.013,
            z - 0.168 + s * 0.018,
            0.009,
            0.082,
            0.005,
            0,
          )
          cyl(
            root,
            enamel,
            -0.094,
            0.01 + s * 0.024,
            z - 0.168,
            0.034,
            0.006,
            'y',
            8,
          )
        }
      }
      const face = joint(root, -0.065, 0.011, 0.051)
      ticks(face, 0.049, 24, 0.007, 0.002, bronze)
      animate = (t, h, f, k) => {
        disc.rotation.z = t * 0.4 + h * 2 + k * 0.55
        crystals.position.y = 0.084 + 0.003 * sin(t * 4) + 0.013 * k + 0.005 * h
        crystals.scale.x = 0.9 + 0.48 * f
      }
    } else if (mode === 3) {
      // Liquid bioluminescent chambers, enclosed between dark sea-glass ribs.
      const cells = joint(root, -0.088, 0.082, -0.093)
      const fluid = joint(cells)
      for (let j = 0; j < 4; j++) {
        let z = 0.059 - j * 0.043
        glow(fluid, 0, 0.039, z + 0.018, 0.079)
        cyl(cells, graphite, 0, 0, z, 0.022, 0.058, 'y', 10)
        cyl(cells, enamel, 0, 0.024, z, 0.023, 0.018, 'y', 10)
        ring(cells, lit, 0, 0.034, z, 0.018, 0.0027, 'y')
        pad(fluid, j % 2 ? accent : lit, 0, 0.033, z, 0.014, 0.018, 0.014)
        pad(fluid, white, -0.006, 0.043, z + 0.005, 0.004, 0.005, 0.004)
        for (let i = 0; i < 4; i++)
          block(
            cells,
            i === 3 ? lit : iron,
            -0.022,
            -0.012 + i * 0.009,
            z,
            0.004,
            0.003,
            0.02,
            0,
          )
      }
      conduit(
        cells,
        iron,
        0.004,
        [-0.014, -0.008, 0.077],
        [-0.019, 0.053, 0.063],
        [-0.019, 0.056, -0.066],
        [-0.014, -0.008, -0.092],
      )
      animate = (t, h, f, k) => {
        fluid.scale.y = 0.93 + 0.07 * sin(t * 4) + 0.29 * k + 0.11 * h
        fluid.scale.x = 1 - 0.19 * f
      }
    } else if (mode === 4) {
      // A miniature eclipse in the brass sun wheel.
      const dial = joint(root, -0.129, 0.076, -0.086)
      dial.rotation.y = -0.47
      glow(dial, 0, 0, 0.043, 0.148)
      cyl(dial, enamel, 0, 0, -0.008, 0.056, 0.052, 'z', 12)
      cyl(dial, voidM, 0, 0, 0.02, 0.048, 0.01)
      ring(dial, bronze, 0, 0, 0.025, 0.05, 0.004)
      ticks(dial, 0.042, 32, 0.009, 0.003, lit, 0.027)
      ring(dial, accent, 0, 0, 0.028, 0.031, 0.002)
      pad(dial, lit, 0, 0, 0.029, 0.025, 0.025, 0.006)
      const eclipse = joint(dial, 0, 0, 0.037)
      cyl(eclipse, seal, 0, 0, 0, 0.021, 0.005)
      ring(eclipse, enamel, 0, 0, 0.003, 0.02, 0.002)
      ticks(eclipse, 0.015, 12, 0.005, 0.002, bronze, 0.004)
      ring(rotor, lit, -0.017, 0, 0, 0.084, 0.002, 'x')
      animate = (t, h, f, k) => {
        eclipse.position.x = 0.008 * cos(t * 1.5) + 0.018 * k
        eclipse.position.y = 0.007 * sin(t * 1.5) + 0.007 * h
        eclipse.rotation.z = -t * 0.93 - h * 4 - f
      }
    } else {
      // Satellite eyes beneath overlapping cartilage. They blink after the host.
      const sockets = joint(root, -0.138, 0.069, -0.182)
      sockets.rotation.y = -1.11
      glow(sockets, 0, 0, 0.035, 0.32, 0.086)
      const eyes = joint(sockets)
      for (let j = -2; j <= 2; j++) {
        let x = j * 0.046,
          r = 0.021 - 0.002 * Math.abs(j)
        pad(sockets, seal, x, 0, 0, r * 1.16, r * 1.24, r)
        pad(eyes, accent, x, 0, r * 0.8, r * 0.71, r * 0.85, r * 0.54)
        pad(eyes, voidM, x, 0, r * 1.27, r * 0.2, r * 0.72, 0.004)
        pad(eyes, white, x - 0.005, 0.006, r * 1.32, 0.003, 0.003, 0.003)
        for (let s of [-1, 1])
          rod(
            sockets,
            enamel,
            [x - 0.018, 0, 0.006],
            [x, s * r * 1.2, 0.012],
            0.004,
            0.007,
            6,
          )
      }
      for (let s of [-1, 1]) {
        conduit(
          root,
          enamel,
          0.007,
          [s * 0.014, 0.14, -0.01],
          [s * 0.048, 0.139, -0.075],
          [s * 0.034, 0.117, -0.186],
          [s * 0.057, 0.094, -0.281],
          [s * 0.035, 0.084, -0.415],
        )
        for (let j = 0; j < 9; j++) {
          let z = -0.03 - j * 0.036
          rod(
            root,
            iron,
            [s * 0.041, 0.132 + j * -0.005, z],
            [s * 0.074, 0.146 + j * -0.005, z + 0.013],
            0.006,
            0.0007,
            6,
          )
        }
      }
      animate = (t, h, f, k) => {
        eyes.scale.y = Math.max(
          0.07,
          1 - 0.95 * Math.pow(Math.max(0, sin(t * 2.8)), 32) - 0.81 * k,
        )
        eyes.position.x = 0.003 * sin(2 * t) + 0.004 * f
        eyes.scale.z = 1 + 0.14 * h
      }
    }
    const frequency = [46, 26, 31, 40, 24, 34][mode]
    const twist = [0.019, -0.054, 0.036, -0.028, 0.063, -0.051][mode]
    const damp = [19, 11, 12, 17, 10, 13][mode]
    let lastShot = -10
    kit.response = (time, heat, locked, kick, age, index, a, tap) => {
      if (kick > 0) lastShot = time - (1 - kick) / 7
      const t = Math.max(0, age ?? time - lastShot)
      const h = locked ? 1 : Math.min(1, heat)
      const f = Math.exp(-t * 30),
        k = Math.exp(-t * damp)
      const wave = k * sin(t * frequency)
      const weight = 1 - 0.69 * a
      tool.rotation.z = twist * (wave + 0.47 * f) * weight
      tool.rotation.y = twist * 0.29 * wave * weight * (index % 2 ? 1 : -1)
      tool.rotation.x += Math.abs(twist) * weight * 0.71 * wave
      tool.position.z += 0.009 * wave * weight
      lit.color
        .copy(base)
        .multiplyScalar(0.94 + 0.06 * sin(time * 4) - 0.38 * k + 0.15 * h)
        .lerp(whiteHeat, Math.min(1, f * 0.94 + 0.32 * tap))
      accent.color.copy(cold).lerp(whiteHeat, 0.63 * k + 0.18 * h + 0.14 * tap)
      halo.uniforms.energy.value = 0.13 + 0.07 * h + 0.46 * k + 0.19 * tap
      if (kit.capacity) kit.capacity.value = 1 - h
      if (panel)
        panel.set(
          time,
          h,
          Math.max(k, tap),
          locked ? 0.2 + 0.5 * Math.abs(sin(time * 6)) : 0,
        )
      animate(time, h, f, k + 0.41 * tap)
    }
  }
  // The three recovered prototypes share the same suit link, but different energy sources.
  function alienKit(mode, k, lit) {
    const { root, rotor, vent, flap, pulse } = k
    const green = coat(0x105252, 0.68, 0.25),
      gold = coat(0xd6a345, 0.75, 0.24),
      ivory = coat(0xe9dfbd, 0.15, 0.54),
      black = coat(0x170d19, 0.43, 0.22)
    const core = [green, gold, black][mode - 3],
      trim = [rim, bronze, ivory][mode - 3]
    const id = ['HX-04', 'SD-12', 'RQ-09'][mode - 3],
      title = ['VERDANT', 'SOLAR', 'ECHO'][mode - 3]
    // Trussed base and power-cell key held at the glove.
    block(root, seal, 0, -0.047, -0.26, 0.114, 0.086, 0.662, 0.014)
    for (let j = 0; j < 8; j++)
      block(
        root,
        graphite,
        0,
        -0.083,
        -0.527 + j * 0.022,
        0.124,
        0.031,
        0.014,
        0.003,
      )
    for (let s of [-1, 1]) {
      block(root, trim, s * 0.047, -0.053, -0.281, 0.016, 0.042, 0.54, 0.005)
      rod(
        root,
        graphite,
        [s * 0.043, -0.026, -0.4],
        [s * 0.065, -0.007, -0.205],
        0.018,
      )
      rod(
        root,
        seal,
        [s * 0.031, -0.017, -0.234],
        [s * 0.061, 0.005, 0.086],
        0.02,
      )
    }
    block(root, seal, 0, -0.032, -0.124, 0.083, 0.18, 0.094, 0.014).rotation.x =
      -0.32
    plate(root, core, -0.063, -0.028, -0.166, 0.02, 0.068, 0.12)
    block(root, voidM, -0.078, -0.029, -0.166, 0.009, 0.031, 0.11)
    label(root, title, -0.084, -0.029, -0.166, 0.093)
    for (let i = 0; i < 5; i++) {
      block(
        vent,
        iron,
        -0.082,
        -0.034,
        -0.321 + i * 0.016,
        0.013,
        0.044,
        0.011,
        0.001,
      ).rotation.x = 0.26
      block(
        root,
        lit,
        -0.076,
        -0.031,
        -0.313 + i * 0.016,
        0.009,
        0.032,
        0.007,
        0,
      )
    }
    k.emitter = joint(pulse, 0, 0.023, [-0.99, -0.845, -0.997][mode - 3])
    function sidePort(g, x, y, z, r, body) {
      cyl(g, body, x, y, z, r, 0.013, 'x', 12)
      cyl(g, voidM, x - 0.009, y, z, r * 0.82, 0.011, 'x', 12)
      ring(g, lit, x - 0.015, y, z, r * 0.62, 0.002, 'x')
      cyl(g, iron, x - 0.016, y, z, r * 0.32, 0.007, 'x', 6)
      boss(g, x - 0.02, y, z, r * 0.14)
    }
    function arc(g, m, r, start, end, n = 30) {
      let tube = new T.TubeGeometry(
        new T.CatmullRomCurve3(
          Array.from({ length: n }, (_, j) => new V(...start(j / (n - 1)))),
        ),
        n,
        r,
        5,
        false,
      )
      mesh(g, tube, m)
    }
    if (mode === 3) {
      // A green induction column, double helix and counter-rotating ion lattice.
      const glass = new T.MeshStandardMaterial({
        transparent: true,
        color: 0x41ffbf,
        metalness: 0.26,
        roughness: 0.15,
        opacity: 0.19,
        depthWrite: false,
      })
      const cyan = light(0x33ff94)
      const lattice = joint(root, 0, 0.017, -0.53)
      rotor.position.set(0, 0.017, -0.53)
      cyl(root, seal, 0, 0.017, -0.53, 0.018, 0.704)
      cyl(root, lit, 0, 0.017, -0.52, 0.019, 0.566)
      cyl(root, glass, 0, 0.017, -0.53, 0.081, 0.625, 'z', 36)
      for (let j = 0; j < 2; j++) {
        let angle = j * pi
        arc(
          rotor,
          j ? lit : cyan,
          0.008,
          (t) => [
            cos(angle + t * tau * 2.5) * 0.06,
            sin(angle + t * tau * 2.5) * 0.06,
            0.281 - 0.562 * t,
          ],
          0,
          94,
        )
        arc(
          lattice,
          j ? white : lit,
          0.002,
          (t) => [
            cos(angle - t * tau * 2.8) * (0.044 + 0.012 * cos(110 * t)),
            sin(angle - t * tau * 2.8) * 0.046,
            0.277 - 0.554 * t,
          ],
          0,
          110,
        )
        for (let q = 0; q < 14; q++) {
          let a = angle + q * pi * 0.35
          rod(
            rotor,
            green,
            [0, 0, 0.27 - 0.038 * q],
            [cos(a) * 0.057, sin(a) * 0.057, 0.27 - 0.038 * q],
            0.0034,
            0.004,
            5,
          )
        }
      }
      for (let z of [-0.219, -0.367, -0.686, -0.831]) {
        ring(root, iron, 0, 0.017, z, 0.087, 0.006)
        ring(root, lit, 0, 0.017, z + 0.012, 0.084, 0.002)
        for (let s of [-1, 1])
          block(root, green, 0.087 * s, 0.017, z, 0.024, 0.052, 0.039, 0.006)
      }
      for (let s of [-1, 1]) {
        block(root, green, s * 0.059, -0.044, -0.532, 0.044, 0.048, 0.66, 0.009)
        rod(
          root,
          rim,
          [s * 0.067, -0.022, -0.214],
          [s * 0.067, -0.022, -0.877],
          0.006,
        )
        block(root, green, 0.063 * s, 0.043, -0.253, 0.047, 0.074, 0.144, 0.013)
        block(
          root,
          graphite,
          0.065 * s,
          0.064,
          -0.239,
          0.053,
          0.035,
          0.058,
          0.003,
        )
        block(root, lit, 0.064 * s, 0.083, -0.247, 0.037, 0.003, 0.043)
        block(
          root,
          green,
          0.098 * s,
          0.024,
          -0.775,
          0.036,
          0.094,
          0.207,
          0.008,
        ).rotation.x = 0.06
        for (let v = 0; v < 8; v++)
          block(
            root,
            seal,
            0.117 * s,
            0.02,
            -0.836 + v * 0.017,
            0.005,
            0.045,
            0.009,
            0,
          ).rotation.x = -0.31
      }
      for (let i = 0; i < 6; i++) {
        let a = (i * tau) / 6
        let px = cos(a) * 0.081,
          py = sin(a) * 0.081 + 0.017
        rod(
          pulse,
          iron,
          [px, py, -0.812],
          [px * 0.64, py * 0.64, -0.959],
          0.015,
          0.009,
          8,
        )
        rod(
          pulse,
          cyan,
          [px * 0.64, py * 0.64, -0.959],
          [px * 0.54, py * 0.54, -0.99],
          0.009,
          0.005,
          8,
        )
      }
      cyl(root, graphite, 0, 0.017, -0.851, 0.091, 0.044, 'z', 12)
      ring(pulse, green, 0, 0.017, -0.909, 0.083, 0.012)
      ring(pulse, lit, 0, 0.017, -0.915, 0.082, 0.005)
      // A second, player-facing containment window.
      cyl(root, green, 0, 0.011, -0.082, 0.094, 0.265, 'z', 12)
      cyl(root, graphite, 0, 0.014, 0.073, 0.093, 0.071, 'z', 12)
      cyl(root, voidM, 0, 0.014, 0.11, 0.076, 0.018, 'z', 16)
      for (let i = 0; i < 4; i++)
        ring(
          root,
          i === 1 ? lit : iron,
          0,
          0.014,
          0.118 + i * 0.002,
          0.068 - i * 0.011,
          i === 1 ? 0.004 : 0.002,
        )
      for (let s of [-1, 1]) {
        block(root, green, s * 0.075, 0.021, -0.049, 0.047, 0.129, 0.213, 0.018)
        warn(root, -0.103, 0.065, -0.139, ice, 3)
        conduit(
          root,
          iron,
          0.008,
          [0.067 * s, 0.067, -0.218],
          [0.095 * s, 0.104, -0.197],
          [0.103 * s, 0.125, -0.128],
          [0.066 * s, 0.136, -0.073],
          [0.042 * s, 0.126, -0.061],
        )
        block(
          root,
          graphite,
          0.041 * s,
          0.112,
          -0.063,
          0.022,
          0.061,
          0.051,
          0.006,
        ).rotation.z = -s * 0.04
        block(root, lit, 0.041 * s, 0.113, -0.035, 0.009, 0.04, 0.003)
        for (let j = 0; j < 5; j++)
          block(
            root,
            iron,
            s * 0.064,
            0.091,
            -0.048 + j * 0.027,
            0.03,
            0.012,
            0.014,
            0.001,
          ).rotation.z = s * 0.62
      }
      const meter = joint(root, 0, 0.014, 0.127)
      for (let i = 0; i < 8; i++) {
        let a = (i * pi) / 4
        block(
          meter,
          i % 2 ? cyan : white,
          0.03 * cos(a),
          0.03 * sin(a),
          0,
          0.015,
          0.004,
          0.004,
          0,
        ).rotation.z = a - 0.28
      }
      pad(root, lit, 0, 0.014, 0.128, 0.014, 0.014, 0.007)
      block(root, seal, -0.101, 0.037, 0.028, 0.008, 0.039, 0.093)
      label(root, id, -0.106, 0.037, 0.028, 0.086)
      for (let j = 0; j < 4; j++)
        block(
          root,
          lit,
          -0.106,
          0.004,
          -0.002 + j * 0.016,
          0.002,
          0.008,
          0.01,
          0,
        )
      for (let j = 0; j < 8; j++)
        block(
          root,
          j % 2 ? iron : green,
          0,
          0.099,
          -0.016 + j * 0.011,
          0.05,
          0.008,
          0.007,
          0.001,
        )
      plate(flap, green, -0.095, 0.013, -0.077, 0.022, 0.077, 0.123)
      sidePort(flap, -0.111, 0.012, -0.071, 0.028, graphite)
      block(root, seal, 0, 0.097, -0.041, 0.082, 0.027, 0.047)
      label(root, id, 0, 0.097, -0.016, 0.074, true)
      k.extra = ({ time, heat, warm, tap, examine, w }) => {
        lattice.rotation.z = -time * 2.9 - heat * 4
        meter.rotation.z = time * 1.32 + heat * tau + tap * 1.2
        rotor.scale.set(1 + w * 0.18, 1 + w * 0.18, 1)
        rotor.rotation.z += 3 * examine
        glass.opacity = 0.15 + 0.035 * sin(4 * time) + 0.14 * tap + 0.14 * w
        cyan.color.setRGB(
          0.014 + 0.45 * w,
          0.94 - 0.37 * warm,
          0.25 + 0.11 * sin(time * 5),
        )
      }
    }
    if (mode === 4) {
      // Paired sun wheels and a protective iris that unfolds around a stellar furnace.
      const lava = light(0xff6800),
        whiteHot = light(0xfff8c6),
        copper = coat(0x994829, 0.69, 0.3)
      cyl(root, graphite, 0, 0.015, -0.43, 0.128, 0.514, 'z', 12)
      cyl(root, iron, 0, 0.015, -0.53, 0.135, 0.043, 'z', 12)
      for (let j = 0; j < 4; j++)
        cyl(
          root,
          j % 2 ? lava : seal,
          0,
          0.015,
          -0.47 + j * 0.033,
          0.13,
          0.018,
          'z',
          12,
        )
      let petals = []
      const halo = joint(root, 0, 0.015, -0.66)
      for (let i = 0; i < 10; i++) {
        let a = ((i + 0.5) * tau) / 10,
          c = cos(a),
          s = sin(a)
        block(
          halo,
          gold,
          c * 0.112,
          s * 0.112,
          0.003,
          0.081,
          0.034,
          0.105,
          0.007,
        ).rotation.z = a + 0.25
        block(
          halo,
          lit,
          c * 0.095,
          s * 0.095,
          0.062,
          0.053,
          0.009,
          0.015,
          0,
        ).rotation.z = a + 0.25
        let guide = joint(root, 0, 0.015, -0.51)
        guide.rotation.z = a
        let petal = joint(guide, 0, 0.131, 0)
        petals.push(petal)
        block(petal, graphite, 0, 0, -0.114, 0.064, 0.023, 0.238, 0.008)
        block(petal, gold, 0, 0.014, -0.122, 0.078, 0.019, 0.199, 0.007)
        block(
          petal,
          gold,
          0,
          0.004,
          -0.238,
          0.066,
          0.048,
          0.055,
          0.009,
        ).rotation.x = -0.32
        block(petal, lava, 0, -0.013, -0.141, 0.027, 0.007, 0.197, 0)
        block(petal, seal, 0, 0.027, -0.089, 0.045, 0.012, 0.091, 0.003)
        block(petal, lit, 0, 0.033, -0.087, 0.022, 0.003, 0.066, 0)
        cyl(petal, iron, 0, 0.005, -0.011, 0.019, 0.072, 'x', 8)
      }
      cyl(pulse, seal, 0, 0.015, -0.752, 0.088, 0.19, 'z', 16)
      for (let j = 0; j < 6; j++)
        cyl(
          pulse,
          [gold, lava, whiteHot][j % 3],
          0,
          0.015,
          -0.816 + j * 0.021,
          0.095,
          0.013,
          'z',
          18,
        )
      for (let s of [-1, 1]) {
        block(
          root,
          graphite,
          s * 0.114,
          0.011,
          -0.249,
          0.113,
          0.192,
          0.298,
          0.014,
        )
        block(root, gold, s * 0.131, 0.064, -0.252, 0.076, 0.13, 0.307, 0.014)
        block(root, seal, s * 0.126, 0.126, -0.252, 0.047, 0.023, 0.173, 0.005)
        for (let i = 0; i < 7; i++)
          block(
            root,
            i % 3 ? iron : lit,
            s * 0.128,
            0.139,
            -0.327 + i * 0.025,
            0.039,
            0.017,
            0.01,
            0.002,
          ).rotation.x = 0.33
        cyl(root, voidM, s * 0.133, 0.014, -0.242, 0.106, 0.109, 'x', 16)
        ring(root, gold, s * 0.19, 0.014, -0.242, 0.09, 0.012, 'x')
        ring(root, lava, s * 0.193, 0.014, -0.242, 0.103, 0.003, 'x')
        cyl(root, iron, s * 0.16, 0.014, -0.242, 0.044, 0.087, 'x', 12)
        conduit(
          root,
          copper,
          0.011,
          [0.14 * s, 0.044, -0.395],
          [0.152 * s, 0.054, -0.441],
          [0.124 * s, 0.088, -0.498],
          [0.097 * s, 0.09, -0.52],
        )
        conduit(
          root,
          gold,
          0.009,
          [0.077 * s, 0.05, 0.082],
          [0.129 * s, 0.062, 0.011],
          [0.14 * s, 0.029, -0.088],
          [0.135 * s, 0.061, -0.154],
        )
      }
      rotor.position.set(-0.192, 0.014, -0.242)
      for (let i = 0; i < 18; i++) {
        let a = (tau * i) / 18
        block(
          rotor,
          copper,
          0,
          0.055 * cos(a),
          0.055 * sin(a),
          0.018,
          0.064,
          0.017,
          0.003,
        ).rotation.x = a + 0.46
        block(
          rotor,
          i % 2 ? lit : lava,
          -0.01,
          0.061 * cos(a),
          0.061 * sin(a),
          0.004,
          0.051,
          0.006,
          0,
        ).rotation.x = a + 0.46
      }
      sidePort(root, -0.208, 0.014, -0.242, 0.039, gold)
      block(root, graphite, 0, -0.008, -0.027, 0.2, 0.161, 0.268, 0.02)
      block(root, copper, 0, 0.033, -0.021, 0.219, 0.119, 0.247, 0.019)
      block(root, seal, 0, 0.058, 0.028, 0.188, 0.081, 0.146, 0.009)
      block(root, gold, 0, 0.015, 0.073, 0.232, 0.066, 0.057, 0.009)
      const wheel = joint(root, 0, 0.011, 0.114)
      cyl(root, voidM, 0, 0.011, 0.104, 0.079, 0.031)
      ring(root, gold, 0, 0.011, 0.123, 0.076, 0.007)
      for (let i = 0; i < 16; i++) {
        let a = (tau * i) / 16
        block(
          wheel,
          iron,
          0.047 * cos(a),
          0.047 * sin(a),
          0.009,
          0.046,
          0.016,
          0.011,
          0.003,
        ).rotation.z = a - 0.44
        block(
          wheel,
          i % 3 ? lit : lava,
          0.046 * cos(a),
          0.046 * sin(a),
          0.016,
          0.029,
          0.005,
          0.005,
          0,
        ).rotation.z = a - 0.44
      }
      cyl(root, whiteHot, 0, 0.011, 0.13, 0.02, 0.01)
      ring(root, copper, 0, 0.011, 0.128, 0.025, 0.006)
      for (let s of [-1, 1]) {
        block(
          root,
          gold,
          0.061 * s,
          0.119,
          -0.076,
          0.032,
          0.119,
          0.059,
          0.005,
        ).rotation.z = 0.31 * s
        block(
          root,
          lit,
          0.062 * s,
          0.12,
          -0.042,
          0.008,
          0.077,
          0.003,
        ).rotation.z = 0.31 * s
        block(root, seal, 0.067 * s, 0.09, 0.012, 0.066, 0.031, 0.152, 0.007)
        for (let i = 0; i < 6; i++)
          block(
            root,
            iron,
            0.067 * s,
            0.108,
            -0.037 + i * 0.021,
            0.052,
            0.009,
            0.011,
            0.002,
          )
      }
      block(root, graphite, 0, 0.173, -0.077, 0.121, 0.024, 0.043, 0.007)
      block(root, lit, 0, 0.173, -0.052, 0.044, 0.003, 0.002, 0)
      block(root, seal, 0, 0.089, -0.046, 0.089, 0.032, 0.047)
      label(root, id, 0, 0.089, -0.021, 0.082, true)
      block(root, seal, 0, 0.104, 0.055, 0.066, 0.012, 0.087)
      for (let j = 0; j < 6; j++)
        block(
          root,
          j === 5 ? lava : gold,
          0,
          0.111,
          0.018 + j * 0.013,
          0.049,
          0.002,
          0.006,
          0,
        )
      block(root, graphite, -0.104, 0.066, -0.013, 0.022, 0.031, 0.101)
      label(root, id, -0.117, 0.066, -0.013, 0.076)
      plate(flap, gold, -0.11, 0.026, -0.01, 0.021, 0.083, 0.16)
      block(flap, voidM, -0.123, 0.028, -0.01, 0.004, 0.03, 0.139)
      label(flap, title, -0.126, 0.028, -0.01, 0.1)
      warn(flap, -0.123, -0.004, -0.077, graphite, 6)
      k.extra = ({ time, w, examine, warm, heat, tap, zoom }) => {
        rotor.rotation.z = 0
        rotor.rotation.x = time * 2.63 + 8 * heat + examine * 3
        wheel.rotation.z = -time * 1.22 - heat * 4 + examine * 2.8
        halo.rotation.z = time * 1.4 + heat * 3
        for (let [i, q] of petals.entries())
          q.rotation.x =
            0.055 +
            0.045 * sin(time * 2 + i * 0.66) +
            (0.22 * warm + 0.41 * w + 0.37 * examine) * (1 - 0.66 * zoom)
        lava.color.setRGB(1, 0.13 + w * 0.42 + tap * 0.17, 0.014)
      }
    }
    if (mode === 5) {
      const blood = coat(0x700d23, 0.37, 0.3),
        scar = light(0xbd0b27),
        pearl = coat(0x897b6d, 0.5, 0.41)
      const heart = joint(root, -0.013, 0.025, -0.098)
      const pupil = joint(heart, 0, 0, 0.086)
      const lower = joint(root, 0, -0.052, -0.482),
        upper = joint(root, 0, 0.049, -0.482)
      // Calcification on the host conduit; layered organic scutes grip the spine.
      cyl(root, black, 0, 0.006, -0.324, 0.093, 0.719, 'z', 13, 0.069)
      for (let i = 0; i < 12; i++) {
        let z = 0.038 - i * 0.055,
          y = 0.013 + 0.012 * sin(i * 0.8),
          r = 0.104 - 0.0029 * i
        cyl(root, i % 2 ? blood : black, 0, y, z, r, 0.046, 'z', 11, r * 0.88)
        ring(root, scar, 0, y, z - 0.019, r * 0.95, 0.003)
        for (let s of [-1, 1]) {
          let outer = i < 7 ? 0.114 : 0.095
          conduit(
            root,
            i % 4 === 0 ? ivory : pearl,
            0.014,
            [0.016 * s, 0.071, z - 0.023],
            [s * outer * 0.79, y + 0.063, z - 0.009],
            [outer * s, y + 0.024, z + 0.02],
            [outer * 0.8 * s, y - 0.032, z + 0.043],
          )
          rod(
            root,
            ivory,
            [outer * 0.8 * s, y - 0.032, z + 0.043],
            [outer * 0.54 * s, y - 0.064, z + 0.092],
            0.012,
            0.001,
            6,
          )
          if (i < 6) {
            rod(
              root,
              ivory,
              [outer * 0.74 * s, y + 0.047, z],
              [outer * 1.18 * s, y + 0.104 + 0.012 * i, z + 0.049],
              0.017,
              0.002,
              6,
            )
          }
        }
      }
      for (let side of [-1, 1]) {
        conduit(
          root,
          blood,
          0.01,
          [0.078 * side, 0.057, 0.093],
          [0.103 * side, 0.108, -0.015],
          [0.137 * side, 0.067, -0.162],
          [0.122 * side, 0.066, -0.406],
          [0.086 * side, 0.047, -0.627],
        )
        conduit(
          root,
          lit,
          0.003,
          [0.088 * side, 0.056, 0.093],
          [0.113 * side, 0.108, -0.015],
          [0.147 * side, 0.067, -0.162],
          [0.132 * side, 0.066, -0.406],
          [0.096 * side, 0.047, -0.627],
        )
        // Forward jaws with nested fangs.
        for (let j of [-1, 1]) {
          let g = j === 1 ? upper : lower
          conduit(
            g,
            black,
            0.031,
            [side * 0.067, 0, 0],
            [side * 0.099, j * 0.019, -0.178],
            [side * 0.083, j * 0.032, -0.311],
            [side * 0.034, j * 0.012, -0.409],
          )
          conduit(
            g,
            ivory,
            0.012,
            [side * 0.072, 0.026 * j, 0],
            [side * 0.105, j * 0.051, -0.182],
            [side * 0.088, j * 0.063, -0.31],
            [side * 0.039, j * 0.038, -0.399],
          )
          rod(
            g,
            ivory,
            [side * 0.047, j * 0.03, -0.381],
            [0, -j * 0.017, -0.494],
            0.024,
            0.001,
            8,
          )
          for (let i = 0; i < 8; i++) {
            let x = side * (0.089 - 0.0055 * i),
              z = -0.186 - 0.028 * i
            rod(
              g,
              ivory,
              [x, j * 0.019, z],
              [x * 0.87, -j * (0.047 + 0.018 * cos(i * 2)), z - 0.028],
              0.012,
              0.001,
              6,
            )
          }
        }
        for (let i = 0; i < 3; i++) {
          let x = side * (0.078 + 0.02 * i),
            z = -0.279 + 0.042 * i
          rod(
            root,
            black,
            [x * 0.5, 0.034, z],
            [x, 0.125, z - 0.028],
            0.03,
            0.016,
            7,
          )
          rod(
            root,
            pearl,
            [x, 0.125, z - 0.028],
            [x * 1.39, 0.211 - 0.022 * i, z + 0.073],
            0.018,
            0.001,
            8,
          )
        }
      }
      // Rear eye watches the wearer. An animated red iris and slit contract independently.
      heart.position.set(-0.038, 0.055, -0.003)
      pad(heart, black, 0, 0, 0, 0.108, 0.093, 0.089)
      pad(heart, blood, 0, 0, 0.049, 0.078, 0.066, 0.052)
      pad(pupil, lit, 0, 0, 0.002, 0.046, 0.046, 0.021)
      for (let i = 0; i < 28; i++) {
        let a = (i * pi) / 14
        rod(
          pupil,
          i % 2 ? scar : white,
          [cos(a) * 0.024, sin(a) * 0.024, 0.02],
          [cos(a) * 0.041, sin(a) * 0.041, 0.012],
          0.001,
          0.001,
          4,
        )
      }
      pad(pupil, voidM, 0, 0, 0.022, 0.01, 0.039, 0.005)
      pad(pupil, white, -0.013, 0.018, 0.025, 0.006, 0.005, 0.005)
      for (let s of [-1, 1]) {
        conduit(
          heart,
          ivory,
          0.012,
          [-0.08, s * 0.001, 0.052],
          [-0.025, s * 0.054, 0.075],
          [0.024, s * 0.051, 0.075],
          [0.078, s * 0.006, 0.056],
        )
        for (let i = 0; i < 7; i++) {
          let x = -0.059 + i * 0.02
          rod(
            heart,
            pearl,
            [x, s * 0.066, 0.042],
            [x * 0.87, s * (0.048 - 0.01 * cos(i * 2)), 0.093],
            0.01,
            0.001,
            7,
          )
        }
      }
      for (let j = 0; j < 12; j++) {
        let a = (tau * j) / 12
        let shard = mesh(
          rotor,
          new T.OctahedronGeometry(0.024),
          j % 3 ? lit : white,
          0.043 * cos(a),
          0.043 * sin(a),
          -0.031 * j,
        )
        shard.scale.set(0.49, 0.55, 1.74)
        shard.rotation.z = a
      }
      cyl(pulse, lit, 0, 0, -0.753, 0.01, 0.388)
      plate(flap, black, -0.124, 0.017, -0.156, 0.013, 0.049, 0.117)
      label(flap, id, -0.133, 0.017, -0.156, 0.098)
      k.extra = ({ time, warm, w, turn, tilt, examine, tap }) => {
        const breath = 0.5 + 0.5 * sin(3.6 * time + warm)
        const blink = Math.exp(-20 * (1 + cos(time * 1.44)))
        const intake = 0.04 + 0.11 * breath + 0.25 * w + 0.27 * examine
        lower.rotation.x = -intake
        upper.rotation.x = intake * 0.52
        heart.rotation.set(
          0.077 * sin(time * 2) + 0.18 * tilt,
          -0.18 - 0.09 * cos(1.6 * time) + turn * 0.27 - examine * 0.68,
          0,
        )
        heart.scale.setScalar(0.91 + 0.035 * breath + 0.08 * tap)
        pupil.scale.y = 1 - 0.94 * blink
        pupil.position.x = -0.008 + 0.008 * sin(1.96 * time)
        rotor.rotation.z = -time * 2.1 + examine * pi
        scar.color.setRGB(0.37 + 0.4 * breath + 0.2 * tap, 0.007, 0.028)
      }
    }
  }

  let active = -1,
    swap = 0,
    dash = 0,
    breath = 0,
    side = 0,
    raise = 0,
    lean = 0,
    drive = 0,
    velocityLag = 0,
    zoomLag = 0,
    heatLag = 0,
    bank = 0,
    shoulder = 0,
    torsoYaw = 0,
    torsoPitch = 0,
    sway = 0,
    pull = 0
  // Keep the model independent of frame rate, including movement onset and recovery.
  return function update({
    time = 0,
    dt = 1 / 60,
    mode = 0,
    heat = 0,
    locked = false,
    kick = 0,
    shotAge,
    fireIndex = 0,
    zoom = 0,
    velocity = 0,
    bob = 0,
    turn = 0,
    tilt = 0,
    pulse = 0,
    sprint = false,
    inspect = 0,
    lowReady = 0,
  } = {}) {
    let first = active < 0
    if (first) active = mode
    let smooth = (a, b, k) =>
      first ? b : a + (b - a) * (1 - Math.exp(-k * dt))
    if (mode !== active) {
      swap = Math.min(1, swap + dt * 7)
      if (swap >= 0.99) active = mode
    } else swap = Math.max(0, swap - 5 * dt)
    if (!kits[active]) build(active)
    kits.forEach((v, i) => {
      v.root.visible = i === active
      v.emitter.name = i === active ? 'emitter' : ''
    })
    let k = kits[active],
      u = swap * swap * (3 - 2 * swap)
    let heatAim = locked ? 1 : heat * 0.42
    heatLag = smooth(heatLag, heatAim, 13)
    dash = smooth(dash, sprint && !kick && !zoom ? velocity : 0, 8)
    velocityLag = smooth(velocityLag, velocity, 10)
    zoomLag = smooth(zoomLag, zoom * (1 - dash) * (1 - heatLag * 0.26), 25)
    let a = zoomLag,
      m = velocityLag * (1 - 0.85 * a),
      w = kick ** 1.7,
      pressure = Math.max(0, Math.min(1, pulse / 0.65)),
      lift = Math.sin(pressure * pi)
    side = smooth(side, turn, 13)
    raise = smooth(raise, tilt, 12)
    lean = smooth(lean, side, 6)
    drive = smooth(drive, kick, 15)
    bank = smooth(bank, locked ? 1 : 0, 8)
    let foot = sin(bob * 0.5),
      bounce = Math.abs(cos(bob * 0.5))
    let drift = sin(time * 1.93) * 0.0027
    rig.position.set(
      0.213 * (1 - a) +
        (0.003 * side + 0.012 * lean) * (1 - 0.8 * a) +
        foot * m * 0.013 +
        dash * 0.041 -
        u * 0.047 +
        bank * 0.032,
      -0.216 +
        0.08 * a +
        drift * (1 - a) +
        (bounce - 0.65) * m * 0.019 -
        0.078 * dash -
        0.21 * u +
        lift * 0.025 -
        0.045 * bank,
      -0.386 - 0.039 * dash - 0.012 * a + w * 0.022 + drive * 0.012 - u * 0.057,
    )
    rig.rotation.set(
      0.031 * (1 - a) +
        0.005 * m * sin(bob + 0.55) +
        0.029 * w +
        0.014 * drive -
        0.18 * dash -
        0.6 * u +
        0.043 * raise +
        0.15 * bank,
      0.093 * (1 - a) -
        0.044 * side +
        0.016 * m * foot +
        0.32 * dash +
        0.35 * u +
        0.052 * bank,
      -0.054 * (1 - a) +
        m * 0.027 * foot -
        0.065 * lean -
        0.01 * drive +
        0.33 * dash +
        0.6 * u +
        0.49 * bank,
      'YXZ',
    )
    tool.rotation.x =
      w * [0.014, 0.062, 0.033, 0.024, 0.075, 0.048][active] +
      0.008 * drive +
      lift * 0.099
    tool.position.z = w * [0.006, 0.027, 0.018, 0.021, 0.044, 0.025][active]
    guard.rotation.x = 0.01 * m * sin(bob - 0.53) - 0.34 * lift
    guard.position.x = -lift * 0.11
    guard.position.z = bank * 0.043
    grip.rotation.z = 0.016 * m * foot
    k.pulse.position.z = w * (active === 1 ? 0.074 : 0.037)
    k.rotor.rotation[active === 1 ? 'x' : 'z'] =
      time * (active === 2 ? 0.79 : 2.1) + heat * 2
    k.vent.position.set(-heatLag * 0.026, heatLag * 0.021, 0)
    k.vent.rotation.z = heatLag * 0.24
    k.flap.position.set(-heatLag * 0.034, 0.022 * heatLag, w * 0.017)
    k.flap.rotation.z = 0.08 * heatLag
    thumb.position.set(0, 0, 0)
    guard.rotation.z = 0
    let examine = 0,
      tap = 0,
      roll = 0
    if (inspect > 0 && inspect < 1) {
      let ease = (x) => ((x = T.MathUtils.clamp(x, 0, 1)), x * x * (3 - 2 * x))
      let t = inspect,
        A = ease(t / 0.26) * (1 - ease((t - 0.71) / 0.29))
      let check = ease((t - 0.22) / 0.17) * (1 - ease((t - 0.54) / 0.17))
      let touch = ease((t - 0.36) / 0.078) * (1 - ease((t - 0.46) / 0.09))
      let recoil = ease((t - 0.455) / 0.053) * (1 - ease((t - 0.52) / 0.14))
      examine = check
      tap = touch
      roll = A
      let sweep = sin((t - 0.27) * tau) * A
      rig.position.x += 0.099 * A + 0.027 * sweep
      rig.position.y += 0.068 * A + 0.026 * check
      rig.position.z -= 0.18 * A
      rig.rotation.x +=
        A * [0.217, 0.06, 0.27, 0.135, 0.091, 0.196][active] -
        0.128 * sweep +
        recoil * 0.061
      rig.rotation.y +=
        A * [0.923, 1.07, 0.883, 0.92, 0.975, 0.848][active] + 0.061 * sweep
      rig.rotation.z +=
        A * [-0.265, 0.097, -0.142, -0.128, 0.16, -0.095][active] +
        check * [0.33, -0.42, 0.53, 0.41, -0.24, 0.3][active] -
        0.11 * recoil
      guard.position.x -= (active === 1 ? 0.098 : 0.055) * check
      guard.position.z +=
        check * [0.195, 0.061, 0.25, 0.22, 0.065, 0.153][active]
      guard.rotation.x += 0.059 * check
      thumb.position.set(
        -0.016 * check + 0.024 * touch,
        0.038 * check + 0.009 * touch,
        0.014 * check,
      )
      guard.rotation.z = -0.109 * check
      k.rotor.rotation[active === 1 ? 'x' : 'z'] +=
        ease((t - 0.391) / 0.28) * tau
      k.pulse.position.z += 0.051 * touch - 0.025 * recoil
      k.vent.position.x -= 0.018 * check
      k.vent.position.y += 0.018 * touch
      k.flap.position.x -= 0.017 * recoil
    }
    const palm = [0, -0.026, 0, -0.005, -0.035, -0.018][active]
    guard.position.y = palm
    if (active === 3) {
      guard.position.z -= 0.043 * examine
      rig.position.y -= 0.014 * a
      thumb.position.y += 0.017 * examine
      rig.rotation.y -= 0.18 * examine
      rig.rotation.z += 0.25 * examine
      rig.position.x -= 0.064 * roll
    } else if (active === 4) {
      guard.position.x -= 0.042 * examine
      rig.position.y -= 0.022 * a
      guard.rotation.z += 0.12 * examine
      rig.rotation.z += 0.29 * examine
      rig.position.z -= 0.07 * roll
      rig.position.y += 0.04 * roll
    } else if (active === 5) {
      rig.position.y -= 0.048 * a
      let recoil = Math.exp(-(((inspect - 0.52) / 0.085) ** 2))
      rig.rotation.x += 0.137 * recoil
      rig.rotation.y += 0.124 * examine
      rig.position.z -= 0.024 * roll + 0.04 * recoil
      guard.rotation.x -= 0.16 * recoil
      guard.position.y -= 0.044 * recoil
      grip.rotation.z += 0.044 * recoil
    }
    // The camera follows the chest; the forearms react a fraction of a stride later.
    const relaxed =
      T.MathUtils.clamp(lowReady, 0, 1) * (1 - a) * (1 - roll) * (1 - u)
    const inertia = (1 - a * 0.92) * (1 - roll) * (1 - u)
    let oldShoulder = shoulder
    shoulder = smooth(shoulder, velocity, 6.5)
    torsoYaw = smooth(torsoYaw, turn, 5.2)
    torsoPitch = smooth(torsoPitch, tilt, 5.7)
    sway = smooth(sway, sin(bob * 0.5 - 0.57) * velocity, 7.4)
    pull = smooth(pull, velocity - oldShoulder, 12)
    const strike = Math.pow(Math.max(0, cos(bob * 2 - 0.36)), 4)
    const stepWeight = shoulder * (0.77 + 0.23 * dash)
    const dip = stepWeight * (0.009 * strike + 0.004 * sin(2 * bob + 0.71))
    const inhale =
      0.0026 * sin(time * 1.59 + 0.31 * sin(0.84 * time)) +
      0.0011 * cos(3.17 * time)
    rig.position.x +=
      inertia * (0.012 * sway - 0.018 * torsoYaw + 0.28 * inhale) +
      relaxed * 0.066
    rig.position.y +=
      inertia * (0.011 * torsoPitch - dip - 0.027 * pull + inhale) -
      relaxed * 0.066
    rig.position.z +=
      inertia * (0.012 * pull + 0.007 * stepWeight * sin(bob + 0.4)) -
      0.023 * relaxed
    rig.rotation.y +=
      inertia * (0.027 * sway + 0.051 * torsoYaw) + relaxed * 0.22
    rig.rotation.x +=
      inertia * (-0.035 * torsoPitch - 0.021 * pull - 0.78 * dip + inhale) -
      relaxed * 0.15
    rig.rotation.z +=
      inertia *
        (0.028 * torsoYaw +
          0.024 * sway +
          0.008 * stepWeight * sin(bob * 2 + 0.19)) +
      0.16 * relaxed
    guard.rotation.z += 0.019 * inertia * sway

    k.response(time, heat, locked, kick, shotAge, fireIndex, a, tap)
    k.extra({
      time,
      drive,
      w,
      zoom: a,
      warm: heatLag,
      heat,
      examine,
      tap,
      roll,
      turn: side,
      tilt: raise,
    })
  }
}
