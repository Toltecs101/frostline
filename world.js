import * as T from './three.module.min.js'

// One coordinate frame per site. Geometry is baked into indexed buffers by finish().
export function makeWorld(scene, objects, cores) {
  const { sin, cos, PI, hypot, max, min, abs } = Math,
    tau = PI * 2,
    V = T.Vector3
  let seed = 724561
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const white = 0x9eaeb3,
    silver = 0x89959e,
    steel = 0x485563,
    dark = 0x1e2934,
    rubber = 0x0c141f,
    orange = 0x914328,
    amber = 0xffa43c,
    cyan = 0x5ef5ff,
    red = 0xff241e
  const mapData = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < 256; i++) {
    const streak = rand() > 0.97 ? -0.2 : 0
    for (let j = 0; j < 256; j++) {
      const idx = (i * 256 + j) * 4,
        n = rand(),
        v =
          237 -
          rand() * 27 +
          streak * 200 * (1 + cos(j * 0.08)) * 0.5 -
          (n < 0.02 ? 70 : 0)
      mapData[idx] = mapData[idx + 1] = mapData[idx + 2] = v
      mapData[idx + 3] = 255
    }
  }
  const grit = new T.DataTexture(mapData, 256, 256)
  grit.wrapS = grit.wrapT = T.RepeatWrapping
  grit.minFilter = T.LinearMipmapLinearFilter
  grit.magFilter = T.LinearFilter
  grit.generateMipmaps = true
  grit.needsUpdate = true
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    map: grit,
    metalness: 0.33,
    roughness: 0.58,
  })
  const rockData = new Uint8Array(512 * 512 * 4)
  const lattice = Float32Array.from({ length: 512 * 512 }, rand)
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      let n = 0
      for (let step = 1; step <= 128; step *= 2) {
        let x1 = x - (x % step),
          y1 = y - (y % step),
          x2 = (x1 + step) % 512,
          y2 = (y1 + step) % 512,
          dx = (x % step) / step,
          dy = (y % step) / step
        let v =
          (lattice[x1 + y1 * 512] * (1 - dx) + lattice[x2 + y1 * 512] * dx) *
            (1 - dy) +
          (lattice[x1 + y2 * 512] * (1 - dx) + lattice[x2 + y2 * 512] * dx) * dy
        n += (abs(v - 0.5) - 0.19) * (step < 16 ? 0.45 : 0.85)
      }
      let k = (x + y * 512) * 4,
        streak = sin(
          y * 0.155 + sin(x * 0.044) * 1.2 + sin((x + y) * 0.05) + n * 3,
        )
      rockData[k] =
        rockData[k + 1] =
        rockData[k + 2] =
          max(14, min(255, 117 + n * 142 + streak * 23))
      rockData[k + 3] = 255
    }
  const crag = new T.DataTexture(rockData, 512, 512)
  crag.wrapS = crag.wrapT = T.RepeatWrapping
  crag.generateMipmaps = true
  crag.magFilter = T.LinearFilter
  crag.minFilter = T.LinearMipmapLinearFilter
  crag.needsUpdate = true
  const stone = new T.MeshStandardMaterial({
    vertexColors: true,
    map: crag,
    bumpMap: crag,
    bumpScale: 0.09,
    roughness: 0.86,
  })
  // Exposed transit steel. Correlated grime, chipped enamel, oxidized pits,
  // directional abrasion and a separate roughness/metal/height texture.
  let fabricSeed = 51374
  const weather = () =>
    (fabricSeed = (Math.imul(fabricSeed, 1664525) + 1013904223) >>> 0) /
    4294967296
  const wear = new Uint8Array(512 * 512 * 4),
    pbr = new Uint8Array(wear.length)
  const track = Float32Array.from({ length: 512 }, () => weather() ** 8)
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const channel = (x, y) => rockData[((x & 511) + 512 * (y & 511)) * 4] / 255
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const k = 4 * (x + y * 512),
        grain = weather(),
        noise1 = channel(x, y),
        noise2 = channel(x * 2 + 62, y * 2 - 24)
      const scratch = track[x] * (0.5 + 0.5 * cos(y * 0.024 + x * 0.05))
      const streak = channel(x + 51, y >> 2)
      const pit = clamp(
        (0.23 - noise1 * 0.63 - noise2 * 0.31 + scratch * 0.127) * 8,
      )
      const rust = clamp(
        (0.35 - 0.51 * noise1 - 0.5 * streak + 0.086 * (grain - 0.5)) * 6,
      )
      const salt = clamp((noise1 * 0.83 + noise2 * 0.25 - 0.75) * 8)
      const light = clamp(
        0.55 +
          0.29 * noise1 +
          0.16 * noise2 +
          0.12 * (grain - 0.5) -
          0.11 * scratch -
          0.31 * pit +
          0.09 * salt,
      )
      wear[k] = 255 * clamp(light * (1 - rust * 0.12))
      wear[k + 1] = 255 * clamp(light * (1 - rust * 0.49))
      wear[k + 2] = 255 * clamp(light * (1 - rust * 0.66))
      wear[k + 3] = 255
      pbr[k] =
        255 *
        clamp(
          0.46 +
            0.09 * (grain - 0.5) +
            0.16 * noise2 +
            0.19 * salt -
            0.22 * pit -
            0.077 * scratch,
        )
      pbr[k + 1] =
        255 *
        clamp(
          0.34 +
            0.34 * (1 - noise1) +
            0.3 * rust +
            0.12 * salt +
            0.12 * pit +
            0.12 * grain -
            0.18 * scratch,
        )
      pbr[k + 2] =
        255 *
        clamp(0.74 - 0.28 * rust - 0.4 * salt + 0.18 * pit - 0.15 * noise1)
      pbr[k + 3] = 255
    }
  function wrapTexture(buf) {
    let tex = new T.DataTexture(buf, 512, 512)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.generateMipmaps = true
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }
  const distressed = wrapTexture(wear),
    orm = wrapTexture(pbr)
  metal.map = distressed
  metal.roughnessMap = orm
  metal.roughness = 1
  metal.metalnessMap = orm
  metal.metalness = 0.75
  metal.bumpMap = orm
  metal.bumpScale = 0.014
  const iceSkin = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.07,
    roughness: 0.23,
    roughnessMap: orm,
    bumpMap: crag,
    bumpScale: 0.015,
    envMapIntensity: 1.34,
  })
  // Chamfered load-bearing members catch the lamp along their edges. Per-vertex
  // flecks expose the zinc plating underneath dark paint.
  function beam(x, y, z, w, h, d, col, rz = 0, ry = 0, rx = 0) {
    let geoB = new T.BoxGeometry(1, 1, 1, 3, 3, 3)
    let v = geoB.attributes.position,
      n = geoB.attributes.normal,
      r = min(w, h, d, 0.16) * 0.125
    let edge = new V(w / 2 - r, h / 2 - r, d / 2 - r),
      q = new V(),
      nn = new V(),
      iEdge = new V(),
      metrics = []
    for (let j = 0; j < v.count; j++) {
      q.fromBufferAttribute(v, j)
      const sign = (val) => (val < 0 ? -1 : 1)
      nn.set(
        abs(q.x) > 0.4 ? sign(q.x) : 0,
        abs(q.y) > 0.4 ? sign(q.y) : 0,
        abs(q.z) > 0.4 ? sign(q.z) : 0,
      )
      let count = nn.lengthSq()
      nn.normalize()
      iEdge.set(sign(q.x) * edge.x, sign(q.y) * edge.y, sign(q.z) * edge.z)
      q.copy(iEdge).addScaledVector(nn, r)
      v.setXYZ(j, q.x, q.y, q.z)
      n.setXYZ(j, nn.x, nn.y, nn.z)
      metrics.push(
        (count === 1 ? 0.94 : 1.74 + weather() * 0.72) *
          (0.72 + 0.28 * min(1, abs(y))),
      )
    }
    put(
      geoB,
      metal,
      col,
      x,
      y,
      z,
      1,
      1,
      1,
      quat.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
      (i) => metrics[i],
    )
    geoB.dispose()
  }
  function rime(x, y, z, width, length, amount) {
    for (let i = 0; i < amount; i++) {
      const k = (i + 0.1 + weather() * 0.8) / amount
      let L = length * (0.1 + 0.9 * weather() ** 2),
        r = min((width / amount) * 0.68, 0.023 + 0.065 * L)
      const u = x + (k - 0.5) * width,
        offset = (weather() - 0.5) * L * 0.106
      put(
        geo('glaze', () => new T.CylinderGeometry(1, 0.021, 1, 5)),
        iceSkin,
        0xa1cfde,
        u,
        y - L * 0.45,
        z + 0.053 * (weather() - 0.5),
        r,
        L,
        r * 0.79,
        quat.setFromEuler(
          new T.Euler(0.03 * sin(i), i, 0.033 * cos(i + offset)),
        ),
        (_, n, p) => 0.6 + 0.48 * min(1, max(0, (p.y - y + L) / L)),
      )
    }
  }

  const hot = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const halo = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    opacity: 0.63,
  })
  const shade = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  // Two circuits, independent timing. The living tissue breathes slowly,
  // the emergency power circuit discharges in broken pairs.
  const membrane = new T.MeshStandardMaterial({
    vertexColors: true,
    map: crag,
    roughness: 0.31,
    metalness: 0.14,
    bumpMap: grit,
    bumpScale: 0.018,
  })
  const pulseMat = hot.clone(),
    siren = hot.clone(),
    spill = halo.clone()
  const blood = 0xf41228,
    vein = 0x48101b,
    skin = 0x18131d,
    ice = 0x9dbeda
  const batch = new Map(),
    cache = new Map(),
    colors = new Map(),
    origin = new T.Matrix4(),
    local = new T.Matrix4(),
    matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    pt = new V(),
    no = new V(),
    up = new V(0, 1, 0),
    quat = new T.Quaternion()
  function frame(x = 0, y = 0, z = 0, a = 0, h = 1) {
    origin.compose(
      new V(x, y, z),
      new T.Quaternion().setFromAxisAngle(up, a),
      new V(h, h, h),
    )
  }
  function geo(key, fn) {
    if (!cache.has(key)) cache.set(key, fn())
    return cache.get(key)
  }
  function buffer(m) {
    if (!batch.has(m)) batch.set(m, { pos: [], n: [], c: [], idx: [], uv: [] })
    return batch.get(m)
  }
  function put(g, m, col, x, y, z, w, h, d, q, rough) {
    const b = buffer(m),
      base = b.pos.length / 3,
      a = g.attributes
    local.compose(pt.set(x, y, z), q || quat.identity(), no.set(w, h, d))
    matrix.multiplyMatrices(origin, local)
    normal.getNormalMatrix(matrix)
    if (!colors.has(col)) colors.set(col, new T.Color(col))
    const c = colors.get(col)
    for (let i = 0; i < a.position.count; i++) {
      pt.fromBufferAttribute(a.position, i).applyMatrix4(matrix)
      no.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal)
      b.pos.push(pt.x, pt.y, pt.z)
      b.n.push(no.x, no.y, no.z)
      let k = 1
      if (rough) k = rough(i, no, pt)
      else if (m === metal) {
        // Lower hull grime, ice-bright edges and mild panel-to-panel variation.
        k =
          (0.87 + 0.07 * sin(x * 0.7 + y * 0.3 + z * 3.14)) *
          (0.68 + 0.32 * min(1, pt.y * 2.5))
        if (no.y > 0.74) k += 0.18
      }
      b.c.push(c.r * k, c.g * k, c.b * k)
      if (m === stone)
        b.uv.push((pt.x + pt.z) * 0.14, pt.y * 0.18 + 0.05 * pt.z - 0.03 * pt.x)
      else if (m === metal)
        b.uv.push(
          pt.x * 0.49 + pt.z * 0.47,
          pt.y * 0.51 + pt.z * 0.26 - pt.x * 0.24,
        )
      else
        b.uv.push(
          pt.x * 0.65 + pt.z * 0.73,
          pt.y * 0.78 + pt.z * 0.45 - pt.x * 0.14,
        )
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++)
        b.idx.push(base + g.index.array[i])
    } else for (let i = 0; i < a.position.count; i++) b.idx.push(base + i)
  }
  function finish(parent = scene) {
    for (let [mat, b] of batch) {
      const g = new T.BufferGeometry()
      for (let [key, v, size] of [
        ['position', b.pos, 3],
        ['normal', b.n, 3],
        ['color', b.c, mat === shade ? 4 : 3],
        ['uv', b.uv, 2],
      ])
        if (v.length) g.setAttribute(key, new T.Float32BufferAttribute(v, size))
      g.setIndex(b.idx)
      const mesh = new T.Mesh(g, mat)
      mesh.castShadow = mesh.receiveShadow =
        mat === metal || mat === stone || mat === membrane
      parent.add(mesh)
    }
    batch.clear()
  }
  function box(x, y, z, w, h, d, col, rz = 0, ry = 0, m = metal, rx = 0) {
    put(
      geo('b', () => new T.BoxGeometry()),
      m,
      col,
      x,
      y,
      z,
      w,
      h,
      d,
      rz || ry || rx ? quat.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')) : null,
    )
  }
  function cyl(x, y, z, r, h, col, n = 10, t = 1, m = metal, rx = 0) {
    put(
      geo('c' + n + '_' + t, () => new T.CylinderGeometry(t, 1, 1, n)),
      m,
      col,
      x,
      y,
      z,
      r,
      h,
      r,
      rx ? quat.setFromAxisAngle(new V(1, 0, 0), rx) : null,
    )
  }
  function pole(a, b, r, col, m = metal, n = 6) {
    const dir = new V().subVectors(new V(...b), new V(...a)),
      h = dir.length()
    if (h < 1e-6) return
    put(
      geo('p' + n, () => new T.CylinderGeometry(1, 1, 1, n, 1, true)),
      m,
      col,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      h,
      r,
      quat.setFromUnitVectors(up, dir.normalize()),
    )
  }
  function ring(x, y, z, r, t, col, m = metal, n = 20) {
    put(
      geo('t' + n + '_' + t / r, () => new T.TorusGeometry(1, t / r, 5, n)),
      m,
      col,
      x,
      y,
      z,
      r,
      r,
      r,
      quat.setFromAxisAngle(new V(1, 0, 0), PI / 2),
    )
  }
  // Ground occlusion and floodlight pools, without extra dynamic lights.
  function pool(
    x,
    y,
    z,
    rx,
    rz,
    color = 0x020713,
    opacity = 0.76,
    material = shade,
  ) {
    const b = buffer(material),
      base = b.pos.length / 3,
      c = new T.Color(color),
      n = 16
    const bands = [0, 0.21, 0.52, 0.76, 1]
    for (let j = 0; j < bands.length; j++) {
      const f = bands[j]
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n
        pt.set(x + rx * f * cos(a), y, z + rz * f * sin(a)).applyMatrix4(origin)
        b.pos.push(pt.x, pt.y, pt.z)
        b.n.push(0, 1, 0)
        b.uv.push(0, 0)
        const k =
          opacity *
          (material === shade
            ? Math.exp(-4.8 * f * f) * (1 - f ** 6)
            : Math.pow(1 - f, 3.9))
        if (material === shade) b.c.push(c.r, c.g, c.b, k)
        else b.c.push(c.r * k, c.g * k, c.b * k)
        if (j) {
          const l = base + (j - 1) * n + i,
            r = base + (j - 1) * n + ((i + 1) % n)
          b.idx.push(l, r + n, l + n)
          if (j !== 1) b.idx.push(l, r, r + n)
        }
      }
    }
  }
  const flares = []
  let flaresMat
  function lamp(x, y, z, size, col) {
    pt.set(x, y, z).applyMatrix4(origin)
    flares.push([pt.clone(), size, new T.Color(col)])
  }
  function cable(from, to, drop, r, col, steps = 18) {
    const start = new V(...from),
      end = new V(...to)
    let a = from
    for (let j = 1; j <= steps; j++) {
      let f = j / steps,
        b = start.clone().lerp(end, f)
      b.y -= 4 * f * (1 - f) * drop
      pole(a, b.toArray(), r, col)
      a = b.toArray()
    }
  }
  // Tapered translucent-looking husks with a hand-placed glowing ridge.
  function root(points, r, alive = false, material = membrane, col = skin) {
    const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
    const n = (points.length - 1) * 3,
      sides = 5
    const shell = new T.TubeGeometry(path, n, r, sides, false)
    const v = shell.attributes.position,
      center = new V(),
      offset = new V()
    for (let j = 0; j <= n; j++) {
      let t = j / n,
        w = (1.08 - 0.96 * t) * (1 + 0.14 * cos(15 * t) + 0.06 * cos(51 * t))
      path.getPointAt(t, center)
      for (let k = 0; k <= sides; k++) {
        const i = j * (sides + 1) + k
        offset
          .fromBufferAttribute(v, i)
          .sub(center)
          .multiplyScalar(w)
          .add(center)
        v.setXYZ(i, offset.x, offset.y, offset.z)
      }
    }
    put(
      shell,
      material,
      col,
      0,
      0,
      0,
      1,
      1,
      1,
      null,
      (i, n) => 0.78 + 0.37 * n.y,
    )
    if (alive) {
      const edge = []
      for (let j = 0; j <= n; j++)
        edge.push(new V().fromBufferAttribute(v, j * (sides + 1) + 1))
      const g = new T.TubeGeometry(
        new T.CatmullRomCurve3(edge),
        n,
        r * 0.087,
        3,
        false,
      )
      put(g, pulseMat, blood, 0, 0, 0, 1, 1, 1)
      g.dispose()
    }
    shell.dispose()
  }
  function lump(x, y, z, r, h, d, col, material = membrane) {
    put(
      geo('knot', () => new T.IcosahedronGeometry(1, 1)),
      material,
      col,
      x,
      y,
      z,
      r,
      h,
      d,
    )
  }
  // A cluster of half-digested power cells, echoed on the helmet visors.
  function pod(x, y, z, r) {
    lump(x, y, z, r, r * 1.38, r, vein)
    for (let i = 0; i < 4; i++) {
      let a = i * 1.64,
        s = r * (i === 0 ? 0.47 : 0.28)
      const u = x + cos(a) * r * 0.6,
        v = y + sin(a) * r * 0.89
      lump(u, v, z + 0.68 * r, s, s * 1.16, s, skin)
      lump(
        u,
        v,
        z + 0.68 * r + s * 0.77,
        s * 0.54,
        s * 0.89,
        s * 0.51,
        blood,
        pulseMat,
      )
    }
    lamp(x, y, z + r * 1.35, 0.72, red)
  }
  function frost(x, y, z, size, amount) {
    for (let i = 0; i < amount; i++) {
      const len =
        size * (0.39 + 0.45 * cos(i * 4.2) ** 2 + 0.67 * cos(i * 1.1) ** 8)
      const u = x + size * 0.31 * (i - (amount - 1) * 0.5)
      cyl(
        u,
        y - len * 0.5,
        z + size * 0.09 * sin(i * 2),
        size * (0.11 + 0.04 * cos(i)),
        len,
        ice,
        4,
        0.026,
        metal,
        PI,
      )
    }
  }
  // Shadowed channels pressed through the ice, with paired signal cables.
  function feeder(points) {
    let path = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0.03, z)))
    let u = new V(),
      t = new V()
    for (let j = 0; j < 3; j++) {
      let p = []
      for (let i = 0; i <= 28; i++) {
        path.getPointAt(i / 28, u)
        path.getTangentAt(i / 28, t)
        const s = (j - 1) * 0.145
        p.push(new V(u.x - s * t.z, j === 0 ? 0.017 : 0.036, u.z + s * t.x))
        if (j === 1 && i % 3 === 1) {
          const a = Math.atan2(t.x, t.z)
          box(u.x, 0.047, u.z, 0.61, 0.096, 0.19, dark, 0, a)
          box(u.x, 0.1, u.z, 0.45, 0.012, 0.026, orange, 0, a)
        }
      }
      let g = new T.TubeGeometry(new T.CatmullRomCurve3(p), 45, 0.062, 5, false)
      put(g, metal, j === 2 ? 0x943f22 : rubber, 0, 0, 0, 1, 1, 1)
      g.dispose()
    }
  }

  // Seven-segment industrial stencils.
  function digits(text, x, y, z, s, col, flat = false) {
    for (let i = 0; i < text.length; i++) {
      let mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111][+text[i]]
      ;[
        [0, 1],
        [0.5, 0.5],
        [0.5, -0.5],
        [0, -1],
        [-0.5, -0.5],
        [-0.5, 0.5],
        [0, 0],
      ].forEach(([dx, dy], j) => {
        if (!(mask & (1 << j))) return
        let xx = x + (dx + (i - (text.length - 1) / 2) * 1.52) * s,
          w = dx ? 0.21 : 1,
          h = dx ? 0.96 : 0.21
        if (flat) box(xx, y, z - dy * s, w * s, 0.001, h * s, col)
        else box(xx, y + dy * s, z, w * s, h * s, 0.002, col)
      })
    }
  }
  function habitat(o, id) {
    const a = Math.atan2(-o.x, o.z - 12),
      x = o.x,
      z = -o.z,
      h = o.h
    const breach = o.x === -17,
      alarm = breach || o.x === 7
    frame(x, 0, z, a, h)
    pool(0, 0.002, 0, 1.31, 1.11)
    // Faceted pressure hull with ribbed expansion joints.
    box(0, 0.35, 0, 1.32, 0.56, 1.07, dark)
    box(0, 0.34, 0, 1.55, 0.3, 0.89, steel)
    box(0, 0.47, 0, 1.43, 0.3, 0.95, white)
    box(0, 0.52, 0, 1.38, 0.34, 0.77, silver)
    box(0, 0.71, 0, 1.27, 0.06, 0.72, white)
    for (let side of [-1, 1]) {
      box(
        0,
        0.68,
        0.43 * side,
        1.36,
        0.1,
        0.195,
        white,
        0,
        0,
        metal,
        side * 0.72,
      )
      box(0, 0.158, 0.487 * side, 1.41, 0.05, 0.13, orange)
      box(0, 0.261, 0.53 * side, 1.4, 0.154, 0.043, rubber)
      box(0, 0.362, 0.547 * side, 1.41, 0.043, 0.09, white)
      for (let j = -4; j <= 4; j++) {
        let u = j * 0.149
        box(
          u,
          0.278,
          0.556 * side,
          0.13,
          0.099,
          0.012,
          alarm ? (j % 3 ? 0x691416 : 0x220f12) : j % 4 ? 0x3e5a65 : 0x2b211d,
          0,
          0,
          hot,
        )
        box(
          u,
          0.315,
          0.566 * side,
          0.13,
          0.013,
          0.01,
          alarm ? 0xee362c : 0xf9b472,
          0,
          0,
          alarm ? siren : hot,
        )
        box(u, 0.222, 0.56 * side, 0.13, 0.03, 0.014, steel)
        box(u, 0.29, 0.574 * side, 0.009, 0.11, 0.008, dark)
        box(u, 0.48, 0.543 * side, 0.144, 0.165, 0.023, j % 3 ? silver : white)
        if ((j + 4) % 3 === 0)
          for (let l = 0; l < 5; l++)
            box(u, 0.428 + 0.015 * l, 0.558 * side, 0.09, 0.007, 0.009, dark)
      }
      for (let j = -2; j <= 2; j++) {
        let u = j * 0.324
        box(u, 0.32, 0.55 * side, 0.041, 0.615, 0.056, steel)
        box(u, 0.35, 0.581 * side, 0.025, 0.483, 0.023, white)
        box(u, 0.105, 0.584 * side, 0.081, 0.205, 0.092, dark)
        pole([u, 0.59, 0.56 * side], [u, 0.748, 0.36 * side], 0.024, steel)
        box(u, 0.746, 0, 0.04, 0.042, 0.77, steel)
      }
      for (let j = 0; j < 2; j++)
        pole(
          [0.767 * side, 0.12, 0.41 - j * 0.095],
          [0.767 * side, 0.636, 0.41 - j * 0.095],
          0.021,
          j ? orange : silver,
        )
      box(side * 0.733, 0.515, 0, 0.054, 0.217, 0.788, steel)
      for (let j = -2; j <= 2; j++)
        box(
          side * 0.767,
          0.492,
          j * 0.139,
          0.03,
          0.108,
          0.118,
          j === 0 ? orange : white,
        )
      box(side * 0.775, 0.352, 0, 0.021, 0.09, 0.77, rubber)
      box(
        side * 0.791,
        0.362,
        0,
        0.014,
        0.032,
        0.64,
        alarm ? red : 0xaf6f3d,
        0,
        0,
        alarm ? siren : hot,
      )
    }
    box(0.39, 0.817, 0, 0.36, 0.168, 0.45, white)
    box(0.39, 0.856, 0.232, 0.32, 0.055, 0.026, rubber)
    for (let i = 0; i < 10; i++)
      box(0.25 + i * 0.031, 0.856, 0.247, 0.008, 0.051, 0.012, steel)
    for (let i = 0; i < 3; i++) {
      let bx = -0.52 + i * 0.16
      cyl(bx, 0.825, -0.15, 0.071, 0.218, steel)
      cyl(bx, 0.946, -0.15, 0.078, 0.044, white)
      cyl(bx, 0.915, -0.15, 0.079, 0.017, orange)
    }
    if (id % 2) {
      put(
        geo('dome', () => new T.IcosahedronGeometry(1, 2)),
        metal,
        white,
        -0.219,
        0.757,
        0.12,
        0.232,
        0.217,
        0.232,
      )
      cyl(-0.219, 0.76, 0.12, 0.246, 0.062, dark, 16)
    }
    // Airlock, closed door, split hatching, kick plate, status strips.
    box(0, 0.228, 0.626, 0.442, 0.455, 0.21, dark)
    box(0, 0.241, 0.715, 0.396, 0.44, 0.085, white)
    box(0, 0.197, 0.762, 0.32, 0.404, 0.025, rubber)
    for (let side of [-1, 1]) {
      box(
        (breach ? 0.11 : 0.073) * side,
        0.19,
        0.777,
        0.138,
        0.368,
        0.011,
        steel,
        breach ? 0.18 : 0,
      )
      box(
        (breach ? 0.11 : 0.077) * side,
        0.203,
        0.785,
        0.116,
        0.031,
        0.008,
        orange,
        breach ? 0.18 : 0,
      )
      box(
        0.169 * side,
        0.254,
        0.777,
        0.01,
        0.179,
        0.016,
        alarm ? red : amber,
        0,
        0,
        alarm ? siren : hot,
      )
      box(side * 0.6, 0.073, 0.62, 0.139, 0.15, 0.118, steel)
    }
    for (let j = 0; j < 10; j++)
      box(
        -0.157 + 0.0345 * j,
        0.424,
        0.769,
        0.016,
        0.043,
        0.013,
        j % 2 ? dark : orange,
        -0.48,
      )
    box(0, 0.48, 0.717, 0.462, 0.035, 0.159, dark)
    box(
      0,
      0.461,
      0.802,
      0.243,
      0.013,
      0.012,
      alarm ? 0xff3e27 : 0xffeeb7,
      0,
      0,
      alarm ? siren : hot,
    )
    lamp(0, 0.461, 0.814, alarm ? 3.3 : 1.2, alarm ? red : amber)
    pool(
      0,
      0.002,
      0.897,
      0.52,
      0.63,
      alarm ? red : amber,
      alarm ? 1.4 : 0.48,
      alarm ? spill : halo,
    )
    box(-0.423, 0.491, 0.591, 0.28, 0.187, 0.034, orange)
    digits(String(id).padStart(2, '0'), -0.423, 0.49, 0.611, 0.068, white)
    for (let side of [-1, 1]) {
      let u = 0.557 * side,
        y = 0.93 + (id % 3) * 0.184
      cyl(u, 0.824, 0.262, 0.023, 0.188, dark)
      pole([u, 0.88, 0.262], [u, y + 0.16, 0.262], 0.007, silver)
      cyl(u, y + 0.16, 0.262, 0.012, 0.034, red, 6, 1, hot)
      lamp(u, y + 0.16, 0.262, 0.9, red)
    }
    // Flaked inspection seals, thermal expansion seams and wind-packed rime.
    if (o.r || breach) {
      for (let side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const u = side * (0.263 + i * 0.117)
          box(u, 0.365, 0.597, 0.074, 0.008, 0.015, steel)
          box(u - 0.025, 0.369, 0.607, 0.008, 0.008, 0.007, silver)
          box(u + 0.025, 0.369, 0.607, 0.008, 0.008, 0.007, silver)
          box(u, 0.156, 0.556, 0.006, 0.027, 0.011, steel)
        }
        frost(0.42 * side, 0.614, 0.572, 0.081, 9)
        frost(0.51 * side, 0.374, 0.6, 0.032, 13)
      }
      frost(0.134, 0.486, 0.804, 0.054, 8)
      frost(-0.179, 0.478, 0.804, 0.091, 5)
      for (let i = 0; i < 5; i++)
        box(0.18 + 0.018 * i, 0.428, 0.772, 0.006, 0.031, 0.008, steel)
      if (alarm) {
        box(0.02, 0.514, 0.746, 0.172, 0.051, 0.1, rubber)
        for (let k = -1; k <= 1; k++) {
          cyl(0.04 * k, 0.555, 0.752, 0.014, 0.032, red, 7, 1, siren)
          cyl(0.04 * k, 0.572, 0.752, 0.017, 0.004, dark, 7)
        }
        lamp(0, 0.55, 0.781, 2.15, red)
      }
    }
    if (breach) {
      // Broken pressure seals part around the infection. Sagging cables lead to Ridge.
      root(
        [
          [0, 0.31, 0.782],
          [-0.031, 0.221, 0.829],
          [0.086, 0.13, 0.83],
          [0.02, 0.027, 0.851],
          [0.14, 0.006, 1.04],
          [0.37, 0.012, 1.095],
        ],
        0.057,
        true,
      )
      root(
        [
          [0, 0.27, 0.77],
          [0.143, 0.348, 0.809],
          [0.182, 0.468, 0.828],
          [0.275, 0.496, 0.712],
          [0.392, 0.547, 0.61],
          [0.422, 0.705, 0.406],
        ],
        0.038,
        true,
      )
      root(
        [
          [0.184, 0.443, 0.811],
          [0.216, 0.339, 0.78],
          [0.315, 0.26, 0.612],
          [0.421, 0.225, 0.61],
          [0.567, 0.267, 0.573],
        ],
        0.018,
      )
      root(
        [
          [0.03, 0.267, 0.793],
          [-0.21, 0.327, 0.813],
          [-0.303, 0.281, 0.638],
          [-0.418, 0.28, 0.629],
          [-0.523, 0.21, 0.591],
          [-0.6, 0.04, 0.635],
        ],
        0.031,
        true,
      )
      pod(0.195, 0.417, 0.794, 0.061)
      pod(-0.316, 0.281, 0.61, 0.042)
      for (let i = 0; i < 7; i++) {
        let a = i * 0.038
        root(
          [
            [0.154, 0.4, 0.818],
            [0.232 + a * 0.33, 0.51, 0.749],
            [0.25 + a, 0.605, 0.632],
            [0.24 + a, 0.57 + 0.33 * a, 0.56],
          ],
          0.008,
        )
      }
      for (let i = 0; i < 5; i++)
        pole(
          [-0.095, 0.11 + i * 0.045, 0.783],
          [0.107, 0.149 + i * 0.045, 0.781],
          0.003,
          vein,
        )
    }
  }
  function dish(o) {
    frame(o.x, 0, -o.z, Math.atan2(-o.x, o.z - 16) + 0.49, o.h)
    pool(0, 0.002, 0, 0.39, 0.39)
    cyl(0, 0.06, 0, 0.185, 0.12, steel, 8, 0.82)
    cyl(0, 0.118, 0, 0.163, 0.016, orange, 8)
    cyl(0, 0.327, 0, 0.077, 0.434, dark, 8, 0.72)
    for (let side of [-1, 1])
      for (let face of [-1, 1]) {
        pole(
          [side * 0.134, 0, face * 0.134],
          [side * 0.057, 0.548, face * 0.057],
          0.019,
          silver,
        )
        pole(
          [side * 0.105, 0.21, face * 0.105],
          [-side * 0.062, 0.465, face * 0.062],
          0.008,
          steel,
        )
        box(side * 0.107, 0.159, face * 0.107, 0.051, 0.131, 0.051, white)
        box(side * 0.107, 0.17, face * 0.107, 0.054, 0.031, 0.054, orange)
      }
    cyl(0, 0.523, 0, 0.134, 0.025, silver, 12)
    cyl(0, 0.546, 0, 0.115, 0.021, orange, 12)
    cyl(0, 0.57, 0, 0.107, 0.024, dark, 12)
    box(0, 0.638, 0, 0.153, 0.128, 0.18, white)
    box(0, 0.663, 0, 0.17, 0.081, 0.114, steel)
    cyl(0, 0.716, 0, 0.049, 0.233, orange, 12, 1, metal, PI / 2)
    if (o.x === 15) {
      // The field cable climbed the south mast. Red growth spans the feed supports.
      root(
        [
          [0, 0.01, 0.18],
          [-0.12, 0.13, 0.096],
          [-0.045, 0.24, 0.075],
          [0.072, 0.36, 0.058],
          [0.052, 0.535, 0.12],
          [-0.07, 0.57, 0.091],
        ],
        0.026,
        true,
      )
      root(
        [
          [0.057, 0.515, 0.11],
          [0.12, 0.465, 0.097],
          [0.106, 0.39, 0.074],
          [0.113, 0.355, 0.082],
        ],
        0.009,
      )
      pod(0.042, 0.37, 0.086, 0.038)
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4
        cyl(
          0.12 * cos(a),
          0.51,
          0.12 * sin(a),
          0.008,
          0.065 + (i % 3) * 0.025,
          ice,
          5,
          0.02,
          metal,
          PI,
        )
      }
      pool(0, 0.004, 0.05, 0.29, 0.28, red, 0.84, spill)
    }
    const u = 0.75
    origin
      .multiply(new T.Matrix4().makeTranslation(0, u, 0))
      .multiply(new T.Matrix4().makeRotationX(-0.79))
    const dishFace = geo('dish', () => {
      let g = new T.CircleGeometry(0.315, 32),
        p = g.attributes.position
      p.setZ(0, -0.092)
      g.computeVertexNormals()
      return g
    })
    put(dishFace, metal, white, 0, 0, 0.092, 1, 1, 1)
    put(
      geo('back', () => new T.ConeGeometry(0.315, 0.095, 32, 1, true)),
      metal,
      steel,
      0,
      0,
      0.046,
      1,
      1,
      1,
      quat.setFromAxisAngle(new V(1, 0, 0), -PI / 2),
    )
    put(
      geo('rim', () => new T.TorusGeometry(0.314, 0.009, 6, 32)),
      metal,
      silver,
      0,
      0,
      0.09,
      1,
      1,
      1,
    )
    for (let i = 0; i < 16; i++) {
      let a = (i * tau) / 16,
        x = cos(a) * 0.31,
        y = sin(a) * 0.31
      pole([0, 0, -0.008], [x, y, 0.086], 0.006, i % 4 ? dark : orange)
      if (i % 4 === 0) pole([x, y, 0.09], [0, 0, 0.246], 0.004, dark)
    }
    cyl(0, 0, 0.245, 0.027, 0.091, dark, 8, 1, metal, PI / 2)
    cyl(0, 0, 0.296, 0.024, 0.015, red, 8, 1, hot, PI / 2)
    lamp(0, 0, 0.314, 1.27, red)
    if (o.x === 15) {
      for (let i = 0; i < 10; i++) {
        const a = 0.8 + i * 0.21
        root(
          [
            [0, 0, 0.248],
            [0.067 * cos(a), 0.053 * sin(a), 0.167],
            [0.18 * cos(a + 0.19), 0.17 * sin(a + 0.11), 0.084],
            [0.32 * cos(a), 0.314 * sin(a), 0.101],
          ],
          i % 2 ? 0.003 : 0.009,
          i % 4 === 0,
        )
      }
      pod(0.008, 0.012, 0.212, 0.042)
    }
  }
  function rock(o) {
    const h = o.h
    frame(o.x, 0, -o.z, rand() * tau, h)
    const far = h > 1.8
    const g = geo(
      far ? 'crag' : h > 0.72 ? 'rock' : 'stone',
      () => new T.IcosahedronGeometry(1, far ? 5 : h > 0.72 ? 3 : 0),
    ).clone()
    const p = g.attributes.position,
      f = rand() * 6
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      let d =
        1 +
        0.19 * sin(4 * x + 3 * y + 7 * z + f) +
        0.11 * cos(3 * z - 6 * x + f)
      p.setXYZ(i, x * d + y * 0.17, y * d, z * d)
    }
    g.computeVertexNormals()
    put(
      g,
      stone,
      0x98b5d4,
      0,
      0.13,
      0,
      far ? 1.1 : 0.68,
      0.82,
      far ? 0.96 : 0.62,
      null,
      (i, n, v) =>
        (0.12 + max(0, n.y) * 0.25 + max(0, n.y - 0.53) * 2.35) *
        min(1, 0.4 + v.y * 1.26),
    )
    if (!far) pool(0, 0.007, 0, 1.1, 0.96)
  }
  for (let [id, o] of objects.entries())
    if (o.s === 0) habitat(o, (id % 13) + 1)
    else if (o.s === 1) dish(o)
    else rock(o)
  frame()
  for (let [x, y, z, X, Y, Z] of [
    [-17, 5, -22, -31, 6, -11],
    [25, 3, -14, 15, 5, -25],
    [15, 5, -25, 7, 5, -54],
    [-24, 4, 0, -31, 5, -11],
  ]) {
    for (let i = 0; i < 3; i++)
      cable(
        [x, y + i * 0.28, z + i * 0.16],
        [X, Y + i * 0.28, Z + i * 0.16],
        1.41 + i * 0.18,
        0.049,
        rubber,
      )
  }
  // Ridge. Two halves of a maintenance bridge torn out of alignment.
  // Each is cantilevered from a building, leaving the central sightline open.
  for (let side of [-1, 1]) {
    const start = side === -1 ? -17 : 15,
      length = side === -1 ? 13 : 10
    const point = (n, dy = 0, dz = 0) => [
      start - n * side,
      6.62 - n * n * (side < 0 ? 0.009 : 0.017) + dy,
      -23 - n * 0.089 + side * 1.12 + dz,
    ]
    for (let z of [-0.41, 0.41]) {
      const mount = [start, 4.73, (side < 0 ? -23.8 : -25) + z]
      pole(mount, point(0, 0, z), 0.17, steel)
      pole(mount, point(3, 0, z), 0.13, steel)
      pole(point(0, 0, z), point(0, 0.97, z), 0.14, orange)
      for (let i = 0; i < length; i++) {
        for (let y of [0, 0.97])
          pole(point(i, y, z), point(i + 1, y, z), 0.08, steel)
        pole(
          point(i, (i % 2) * 0.97, z),
          point(i + 1, (1 - (i % 2)) * 0.97, z),
          0.047,
          silver,
        )
        if (i % 2 === 0) pole(point(i, 0, z), point(i, 0.97, z), 0.051, dark)
      }
    }
    for (let i = 0; i < length; i++) {
      const [x, y, z] = point(i + 0.5)
      box(x, y, z, 0.975, 0.123, 0.95, i % 4 ? dark : steel, side * 0.02 * i)
      box(x, y, z + 0.49, 0.948, 0.09, 0.02, i % 2 ? orange : silver)
      if (i % 3 === 1) frost(x, y - 0.06, z + 0.42, 0.29, 5)
    }
    const [x, y, z] = point(length)
    box(x, y + 0.16, z, 0.32, 0.49, 1.18, dark)
    box(x, y + 0.21, z + 0.602, 0.25, 0.12, 0.065, red, 0, 0, siren)
    lamp(x, y + 0.21, z + 0.71, 1.96, red)
    for (let i = 0; i < 3; i++) {
      let end = point(length, 0.09, i * 0.38 - 0.36)
      cable(
        point(length - 5, 0.01, i * 0.38 - 0.36),
        end,
        1.2 + i * 0.21,
        0.041,
        skin,
        12,
      )
      root(
        [
          end,
          [x - 0.32 * side, y - 0.48, z + 0.3 * i],
          [x + 0.21 * side, y - 1, z - 0.18 * i],
          [x - 0.09 * side, y - 1.55 - 0.43 * i, z + 0.1],
        ],
        0.083,
        i === 0,
      )
    }
    if (side === -1) {
      root(
        [
          point(1, 0, 0.5),
          point(5, -0.49, 0.68),
          point(8, 0.18, 0.54),
          point(10, 0.74, 0.53),
          point(12, 0.12, 0.48),
          point(13, 0.14, 0.43),
        ],
        0.31,
        true,
      )
      const [a, b, c] = point(9, 0.54, 0.52)
      pod(a, b, c, 0.52)
      root(
        [
          [a, b, c],
          [a + 0.31, b - 1.41, c + 0.41],
          [a + 0.06, b - 2.23, c + 0.51],
          [a + 0.23, b - 2.81, c + 0.14],
        ],
        0.17,
        true,
      )
    }
  }
  // A cable still sags across the break. Insulation peels back at the low point.
  cable([-4, 5.15, -25.2], [5, 5.05, -22.78], 1.32, 0.053, rubber)
  root(
    [
      [-4, 5.15, -25.2],
      [-3.46, 4.78, -25],
      [-3.4, 4.14, -25],
      [-3.54, 3.67, -24.85],
    ],
    0.092,
    true,
  )
  // The alarm follows a continuous fault. Hand-routed roots converge on the line.
  feeder([
    [-12, -19],
    [-7.4, -16.1],
    [-4.2, -16.65],
    [-2, -16.9],
    [-0.9, -18.9],
  ])
  feeder([
    [-1, -19.5],
    [-9.5, -21.7],
    [-11.3, -25.41],
    [-10, -28.6],
    [-17, -30.3],
    [-21.5, -36.2],
  ])
  feeder([
    [1, -19.5],
    [5.9, -21.4],
    [8, -25.3],
    [15.2, -32.1],
    [18.5, -33.4],
    [21, -39],
  ])
  root(
    [
      [-12.21, 0.2, -19.72],
      [-9, 0.086, -16.9],
      [-6.37, 0.044, -17.1],
      [-6.12, 0.015, -14.9],
      [-5.82, 0.05, -12.49],
      [-3.54, 0.057, -11.42],
      [-2.89, 0.096, -10.19],
      [-2.1, 0.003, -10.42],
    ],
    0.184,
    true,
  )
  root(
    [
      [-4.39, 0.04, -11.4],
      [-3.04, 0.08, -11.66],
      [-2.01, 0.005, -12.03],
      [-1.29, 0.015, -12.62],
      [0.44, 0.008, -11.37],
    ],
    0.146,
    true,
  )
  root(
    [
      [-3.39, 0.08, -11.85],
      [-1.59, 0.026, -11.97],
      [-1.27, 0.005, -10.98],
      [-0.22, 0.009, -10.48],
    ],
    0.091,
  )
  root(
    [
      [-3.4, 0.095, -11.86],
      [-4.3, 0.057, -10.3],
      [-4.39, 0.035, -8.93],
      [-6, 0.033, -8.15],
    ],
    0.126,
  )
  pod(-3.7, 0.12, -11.34, 0.229)
  pool(-3.67, 0.028, -11.34, 1.3, 1.5, red, 0.54, spill)
  // An abandoned field helmet with a cracked visor, fading status lamp
  // and a tether disappearing under the rail. Boot tracks end at the shell.
  frame(-2.16, 0.014, -5.84, 0.46)
  pool(0, 0.004, 0, 0.85, 0.69)
  lump(0, 0.241, 0, 0.31, 0.296, 0.3, white, metal)
  lump(0, 0.249, 0.101, 0.301, 0.247, 0.249, steel, metal)
  lump(0, 0.249, 0.137, 0.283, 0.218, 0.235, 0x101723)
  for (let k of [-1, 1]) {
    box(k * 0.288, 0.231, 0, 0.086, 0.219, 0.193, orange, 0.17)
    box(k * 0.327, 0.263, 0.014, 0.031, 0.138, 0.137, dark)
    box(k * 0.257, 0.327, 0.17, 0.03, 0.051, 0.072, red, 0, 0, siren)
  }
  pole([-0.18, 0.392, 0.282], [0.066, 0.291, 0.377], 0.006, silver)
  pole([0.066, 0.291, 0.377], [-0.042, 0.247, 0.377], 0.004, silver)
  pole([-0.042, 0.247, 0.377], [0.09, 0.099, 0.306], 0.005, steel)
  pole([-0.042, 0.247, 0.377], [-0.169, 0.228, 0.33], 0.003, silver)
  lamp(-0.275, 0.343, 0.235, 0.55, red)
  cyl(0, 0.082, -0.042, 0.265, 0.11, dark, 12)
  ring(0, 0.117, -0.042, 0.255, 0.011, steel)
  root(
    [
      [0.01, 0.106, -0.15],
      [-0.54, 0.03, -0.46],
      [-1.06, 0.058, -0.25],
      [-1.64, 0.022, -0.65],
      [-1.82, 0.05, -1.53],
    ],
    0.034,
    false,
    metal,
    rubber,
  )
  frame()
  // Broken impressions rather than a single repeated tread stamp.
  for (let j = 0; j < 7; j++) {
    let side = j % 2 ? 1 : -1
    let x = -1.04 + side * 0.113 - j * 0.126 + weather() * 0.06,
      z = -0.8 - j * 0.699
    frame(x, 0.006, z, 0.181 + 0.13 * side + 0.16 * (weather() - 0.5))
    pool(0, 0.001, 0, 0.14, 0.26, 0x0d1c24, 0.52)
    pool(0, 0.001, 0, 0.19, 0.34, 0x4d1718, 0.23)
    for (let n of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        if ((k === 4 && n === side) || weather() < 0.09) continue
        const width =
          (0.061 + 0.016 * weather()) * (k === 0 || k === 6 ? 0.7 : 1)
        box(
          n * 0.035,
          0.0025,
          k * 0.048 - 0.15,
          width,
          0.002,
          0.021,
          0x222a30,
          0,
          n * 0.27,
        )
        box(
          n * 0.035,
          0.0021,
          k * 0.048 - 0.163,
          width,
          0.001,
          0.006,
          0x8095a1,
          0,
          n * 0.27,
        )
      }
    }
  }
  frame()
  // Vault. Cold-storage cradle with a ruptured containment vessel.
  frame(-23, 0, -56, 0.18)
  for (let side of [-1, 1]) {
    box(side * 5.3, 4.6, 0, 1.2, 9.2, 2.6, steel)
    box(side * 5.3, 4.6, 1.36, 0.71, 8.34, 0.22, dark)
    box(side * 5.3, 7.41, 1.5, 0.23, 2.26, 0.1, red, 0, 0, siren)
    lamp(side * 5.3, 7.42, 1.69, 2.9, red)
    pole([side * 5.3, 6.2, 0], [side * 2, 9.6, 0], 0.24, white)
    for (let j = 1; j < 8; j++) box(side * 5.3, j, 0, 1.37, 0.177, 2.82, dark)
  }
  box(0, 9.48, 0, 12.71, 1.27, 3.34, steel)
  box(0, 9.36, 1.7, 11.47, 0.103, 0.07, orange)
  frost(0, 8.81, 1.63, 0.75, 33)
  for (let j = -1; j <= 1; j++) {
    const x = j * 3.11
    cyl(x, 4.18, 0, 1.37, 8.36, dark, 12)
    for (let y of [0.26, 1.73, 6.79, 7.36, 8.31])
      cyl(x, y, 0, 1.49, 0.34, steel, 12)
    for (let y of [1.99, 6.52])
      cyl(x, y, 0, 1.4, 0.097, j ? 0xaecdde : blood, 12, 1, j ? hot : pulseMat)
    for (let k = -1; k <= 1; k += 2)
      box(x + k * 0.87, 4.31, 1.13, 0.17, 4.96, 0.27, silver)
    if (j === 0) {
      for (let i = -3; i <= 3; i++) {
        let d = i * 0.32
        root(
          [
            [d, 2, 1.26],
            [d * 1.57, 2.63, 1.76],
            [d * 0.7, 4, 2.1],
            [d * 1.54, 5.7, 1.93],
            [d, 6.57, 1.31],
          ],
          0.28,
          i % 2 === 0,
        )
      }
      pod(0, 4.6, 2.16, 1.07)
      root(
        [
          [0, 5, 2.06],
          [1.42, 3.17, 2.43],
          [2.48, 0.12, 1.92],
          [0.31, 0.1, 3.59],
          [-0.9, 0.03, 5.14],
        ],
        0.5,
        true,
      )
    }
  }
  frame()
  root(
    [
      [-23, 0.06, -51.5],
      [-21.2, 0.06, -47.2],
      [-24, 0.08, -44.4],
      [-22, 0.072, -41.13],
      [-23, 0.095, -39.2],
      [-22.6, 0.12, -37.9],
    ],
    0.23,
    true,
  )
  root(
    [
      [-24, 0.08, -44.5],
      [-26, 0.05, -43.9],
      [-28, 0.02, -41.9],
      [-30, 0.02, -42.3],
    ],
    0.14,
  )
  // Array. Staggered receiver masts bow under the load of the ruined trunk.
  for (let i = 0; i < 5; i++) {
    const h = [9, 15.5, 7.5, 12, 8][i]
    const z = -30 - 5 * i
    frame(35, 0, z)
    for (let s of [-1, 1]) {
      pole([0, 0, s * 1.62], [0, h, s * 0.29], 0.147, steel)
      for (let k = 1; k <= 4; k++)
        pole(
          [0, h * 0.2 * k, s * (1.62 - k * 0.266)],
          [0, h * 0.2 * (k + 1), -s * (1.35 - k * 0.266)],
          0.066,
          dark,
        )
    }
    box(0, h - 0.47, 0, 0.66, 0.99, 1.1, white)
    pole([0, h, 0], [0, h + 1.8, 0], 0.069, silver)
    cyl(0, h + 1.77, 0, 0.15, 0.25, red, 8, 1, siren)
    lamp(-0.16, h + 1.77, 0, 1.93, red)
    for (let j = 0; j < 4; j++)
      box(
        0,
        h - 1.34 - j * 0.423,
        0,
        0.228,
        0.161,
        4.72 - 0.62 * j,
        steel,
        0.028,
      )
    if (i > 0) {
      let previous = [9, 15.5, 7.5, 12][i - 1]
      cable([0, previous - 0.31, 5], [0, h - 0.31, 0], 2.32, 0.081, skin, 14)
      cable([0, previous - 1.33, 5], [0, h - 1.33, 0], 2.61, 0.051, rubber, 14)
    }
  }
  frame()
  root(
    [
      [34.96, 6.15, -40],
      [34.83, 3.23, -39.4],
      [34, 0.24, -40.19],
      [29.82, 0.073, -40.27],
      [27, 0.045, -39.11],
      [25, 0.064, -40.72],
      [22, 0.086, -40.12],
    ],
    0.25,
    true,
  )
  pod(34.93, 3.7, -39.61, 0.72)

  // The canopy leans four hundredths of a radian off the original lane.
  // Its mounting plates correspond to the four colliders in the terrain list.
  const workLamp = hot.clone()
  frame(0.14, 0, -5.35, 0.04)
  const tarnish = 0x695241,
    oxide = 0xb04221,
    chalk = 0xbcc6be,
    lens = 0xc0f0ff
  for (const side of [-1, 1]) {
    const x = side * 5.45
    for (const z of [2.68, -2.68]) {
      // Bolted landing shoes, double-flanged uprights and split collision guards.
      pool(x, 0.008, z, 1.7, 1.49, 0x050913, 0.88)
      pool(x, 0.009, z, 0.91, 0.84, 0x020911, 0.92)
      beam(x, 0.071, z, 1.16, 0.151, 1.1, steel)
      beam(x, 0.181, z, 0.843, 0.126, 0.789, tarnish)
      beam(x, 2.21, z, 0.178, 4.21, 0.452, dark)
      for (const k of [-1, 1]) {
        const edge = x + k * 0.389
        for (const n of [-1, 1]) {
          const u = z + n * 0.362
          cyl(edge, 0.158, u, 0.074, 0.054, steel, 8)
          cyl(edge, 0.201, u, 0.048, 0.064, silver, 6)
          cyl(edge, 0.236, u, 0.032, 0.018, rubber, 6)
        }
        beam(x, 2.241, z + 0.255 * k, 0.458, 4.268, 0.082, silver)
        pole([x + k * 0.35, 0.23, z], [x, 0.824, z], 0.092, steel, metal, 4)
        box(x + 0.171 * k, 2.276, z, 0.112, 4.03, 0.126, tarnish)
        for (let n = 0; n < 5; n++)
          box(x + 0.169 * k, 0.57 + n * 0.78, z, 0.175, 0.075, 0.42, dark)
      }
      beam(x, 0.802, z, 0.634, 1.16, 0.786, steel)
      beam(x, 0.788, z, 0.693, 0.74, 0.814, oxide)
      for (let k = -1; k <= 1; k++) {
        box(x + 0.185 * k, 0.78, z + 0.418, 0.092, 0.302, 0.024, rubber, -0.42)
        box(
          x - side * 0.356,
          0.784,
          z + k * 0.198,
          0.022,
          0.337,
          0.084,
          dark,
          0,
          0,
          metal,
          0.42,
        )
      }
      for (const h of [0.42, 1.155]) {
        beam(x, h, z, 0.728, 0.09, 0.872, steel)
        for (let k = -1; k <= 1; k++)
          cyl(
            x + 0.275 * k,
            h,
            z + 0.445,
            0.024,
            0.052,
            silver,
            6,
            1,
            metal,
            PI / 2,
          )
      }
      beam(x, 3.96, z, 0.738, 0.73, 0.764, steel)
      const brace = (offset, length, col, r) =>
        pole(
          [x - side * 0.011, 2.794, z + offset],
          [x - side * length, 4.492, z + offset],
          r,
          col,
          metal,
          6,
        )
      brace(0, 1.847, steel, 0.182)
      brace(0.181, 1.847, silver, 0.042)
      brace(-0.179, 1.847, rubber, 0.062)
      for (let k = 0; k < 5; k++) {
        let n = k * 0.23
        box(
          x - side * 0.26,
          3.27 + n * 0.876,
          z + 0.384,
          0.091,
          0.086,
          0.053,
          tarnish,
        )
      }
      // Junction box with bent door and exposed power terminals.
      if (z < 0) {
        beam(x, 2.099, z + 0.355, 0.597, 0.912, 0.306, dark)
        beam(x, 2.106, z + 0.521, 0.543, 0.798, 0.066, side < 0 ? steel : chalk)
        if (side < 0) {
          for (let j = 0; j < 4; j++) {
            let u = x - 0.183 + j * 0.118
            box(u, 2.148, z + 0.567, 0.083, 0.36, 0.072, rubber)
            box(
              u,
              2.191,
              z + 0.61,
              0.041,
              0.13,
              0.029,
              j === 2 ? red : silver,
              0,
              0,
              j === 2 ? siren : metal,
            )
            cable(
              [u, 1.976, z + 0.59],
              [u - 0.074, 1.922, z + 0.548],
              0.12,
              0.015,
              j === 1 ? oxide : rubber,
              8,
            )
          }
          beam(
            x - 0.441,
            2.101,
            z + 0.751,
            0.546,
            0.829,
            0.042,
            silver,
            0.06,
            0.986,
          )
          box(
            x - 0.44,
            2.081,
            z + 0.766,
            0.216,
            0.043,
            0.04,
            oxide,
            0.06,
            0.986,
          )
          for (let j = 0; j < 4; j++)
            cyl(
              x - 0.269,
              1.788 + 0.206 * j,
              z + 0.523,
              0.031,
              0.107,
              tarnish,
              6,
            )
          root(
            [
              [x + 0.14, 1.96, z + 0.584],
              [x + 0.034, 1.69, z + 0.588],
              [x + 0.27, 1.26, z + 0.467],
              [x + 0.31, 0.17, z + 0.403],
              [x + 1.1, 0.014, z + 0.52],
              [x + 1.68, 0.013, z + 0.003],
            ],
            0.037,
            false,
            metal,
            skin,
          )
        } else {
          for (let j = 0; j < 8; j++)
            box(x, 1.879 + j * 0.029, z + 0.557, 0.379, 0.013, 0.015, dark)
          box(x, 2.31, z + 0.563, 0.361, 0.142, 0.02, tarnish)
          box(x, 2.314, z + 0.578, 0.255, 0.023, 0.02, amber, 0, 0, hot)
        }
        // Emergency marker in a protective wire cage.
        beam(x, 2.813, z + 0.322, 0.292, 0.401, 0.222, dark)
        const marker = side < 0 ? siren : workLamp,
          signal = side < 0 ? red : lens
        box(x, 2.803, z + 0.45, 0.103, 0.277, 0.045, signal, 0, 0, marker)
        for (let k = -1; k <= 1; k++)
          pole(
            [x - 0.079, 2.811 + 0.096 * k, z + 0.48],
            [x + 0.079, 2.811 + 0.096 * k, z + 0.48],
            0.008,
            steel,
          )
        lamp(x, 2.834, z + 0.519, 1.28, signal)
        pool(
          x - side * 0.49,
          0.016,
          z + 0.487,
          1.64,
          2.15,
          signal,
          0.69,
          side < 0 ? spill : halo,
        )
      }
      // Irregular ice footing at the upwind edge of the shoe.
      for (let k = 0; k < 7; k++) {
        const a = k * 0.413 + 0.04 * weather()
        const l = 0.38 - 0.23 * weather()
        lump(
          x + side * 0.65 * sin(a),
          0.043,
          z + 0.58 * cos(a),
          l,
          l * (0.24 + 0.48 * weather()),
          l * 0.84,
          0x6d899e,
          iceSkin,
        )
      }
    }
    // Bent double skin over each curb, exposing the cable ladder inside.
    for (let j = 0; j < 8; j++) {
      const z = 2.31 - 0.666 * j
      if (!(side < 0 && j === 5)) {
        const bent = side < 0 && j === 6
        beam(
          x - side * 0.11,
          4.47,
          z,
          1.27,
          0.104,
          0.642,
          j % 3 === 0 ? dark : steel,
          bent ? 0.19 : 0,
          0,
          bent ? 0.09 : 0,
        )
        box(x - side * 0.671, 4.41, z, 0.093, 0.014, 0.507, silver)
      }
      box(x, 4.295, z, 0.91, 0.068, 0.057, tarnish)
      box(x, 4.376, z - 0.17, 0.411, 0.093, 0.32, steel)
      for (let k = -1; k <= 1; k++)
        box(x - side * 0.46, 4.28, z + k * 0.063, 0.018, 0.136, 0.032, dark)
    }
    for (let k = -1; k <= 1; k++) {
      let u = x + 0.236 * k
      pole(
        [u, 4.169, 2.83],
        [u, 4.169, -2.93],
        0.083,
        k === 0 ? tarnish : dark,
        metal,
        8,
      )
      for (let j = 0; j < 5; j++)
        cyl(
          u,
          4.169,
          -2.51 + j * 1.316,
          0.111,
          0.092,
          steel,
          8,
          1,
          metal,
          PI / 2,
        )
    }
    pole(
      [x - side * 0.41, 4.445, -2.827],
      [x - side * 0.41, 4.445, 2.78],
      0.099,
      steel,
    )
    pole(
      [x + side * 0.43, 4.445, -2.827],
      [x + side * 0.43, 4.445, 2.78],
      0.099,
      steel,
    )
    for (let k = 0; k < 3; k++)
      cable(
        [x - side * 0.54 - k * 0.053, 4.47, 2.57],
        [x - side * 0.54 - k * 0.053, 4.47, -2.57],
        0.397 + 0.13 * k,
        0.037,
        k === 2 ? oxide : rubber,
      )
  }
  // Torn transverse canopy: one edge of the lower duct has peeled away.
  for (const z of [2.68, -2.68]) {
    beam(0, 4.68, z, 11.834, 0.393, 0.52, steel)
    beam(0, 4.47, z, 11.756, 0.113, 0.718, dark)
    beam(0, 4.91, z, 11.916, 0.094, 0.57, silver)
    for (let i = -8; i <= 8; i++) {
      let x = i * 0.668
      box(x, 4.68, z + 0.272, 0.069, 0.381, 0.084, tarnish)
      for (let k of [-1, 1])
        cyl(
          x,
          4.68 + k * 0.118,
          z + 0.314,
          0.024,
          0.039,
          silver,
          6,
          1,
          metal,
          PI / 2,
        )
      if (i !== 0 && i % 3 === 0)
        box(x + 0.28, 4.677, z + 0.263, 0.298, 0.046, 0.023, oxide)
    }
  }
  for (let k = -2; k <= 2; k++) {
    const x = k * 2.14
    beam(x, 4.814, 0, 0.176, 0.205, 5.52, dark)
    for (let j = 0; j <= 5; j++) {
      const z = 2.123 - j * 0.836
      if ((k === 0 && j >= 3) || (k === 1 && j === 5)) continue
      const loose = k === -1 && j === 5
      box(
        x + 0.219,
        loose ? 4.709 : 4.962,
        z,
        2.119,
        0.093,
        0.829,
        j % 2 ? 0x394650 : 0x4f5c65,
        loose ? 0.09 : 0,
        0,
        metal,
        loose ? -0.29 : 0,
      )
      if (!loose)
        for (let n = 0; n < 6; n++)
          box(x - 0.68 + 0.326 * n, 4.909, z, 0.052, 0.062, 0.811, steel)
    }
  }
  // Deflected trim, independently snapped conduit bundles and frayed wiring.
  pole(
    [-4.815, 4.326, -2.56],
    [-1.611, 3.922, -2.441],
    0.102,
    tarnish,
    metal,
    4,
  )
  pole([-4.815, 4.356, -2.69], [-1.611, 3.952, -2.571], 0.044, steel)
  for (let i = 0; i < 4; i++) {
    let u = -3.96 + i * 0.028
    cable(
      [u, 4.486, -2.4 - i * 0.06],
      [-1.941, 4.431, -2.4 - i * 0.06],
      0.67 + i * 0.108,
      0.031,
      i === 0 ? oxide : rubber,
    )
    const v = 1.6 + i * 0.145
    root(
      [
        [v, 4.49, -2.465],
        [v + 0.147, 4.02, -2.153],
        [v - 0.001, 3.765, -2.094],
        [v + 0.08, 3.413 + i * 0.235, -2.15],
      ],
      0.032,
      false,
      metal,
      i === 2 ? tarnish : rubber,
    )
  }
  for (let j = 0; j < 2; j++) {
    let x = j ? 3.46 : -2.63
    beam(x, 4.345, -2.297, 1.627, 0.178, 0.321, dark)
    for (const k of [-1, 1]) {
      box(
        x,
        4.249,
        -2.29 + k * 0.069,
        1.496,
        0.022,
        0.074,
        j === 1 ? lens : 0x6b7c7d,
        0,
        0,
        j === 1 ? workLamp : metal,
      )
      for (let i = -3; i <= 3; i++)
        box(x + i * 0.221, 4.228, -2.297, 0.017, 0.034, 0.261, silver)
    }
    if (j === 1) {
      lamp(x, 4.216, -2.297, 1.79, lens)
      pool(x, 0.029, -2.32, 3.67, 4.92, 0x437aa4, 0.45, halo)
    }
  }
  rime(-4.74, 4.47, -2.295, 1.56, 0.54, 14)
  rime(3.57, 4.449, -2.27, 1.36, 0.319, 11)
  rime(-2.43, 4.059, -2.462, 0.647, 0.273, 7)
  // Cable trough rim, tiny locks and grounded ice ridges.
  frame()
  for (const side of [-1, 1]) {
    const x = 3.24 * side
    for (let j = 0; j < 6; j++) {
      let z = -j * 1.85
      for (let k of [-1, 1]) {
        const u = x + side * k * 0.439
        box(u, 0.018, z, 0.047, 0.037, 1.795, tarnish)
        for (let n of [-1, 1]) {
          cyl(u, 0.043, z + n * 0.761, 0.026, 0.016, silver, 6)
          cyl(u, 0.053, z + n * 0.761, 0.013, 0.006, dark, 6)
        }
      }
      if ((j + 1) % 3 === 0) {
        box(x, 0.058, z, 0.793, 0.033, 0.184, rubber)
        box(x, 0.092, z, 0.115, 0.054, 0.123, steel)
      }
      if (j % 2 === 0) {
        box(x, 0.088, z + 0.108, 0.523, 0.072, 0.038, steel)
        box(x, 0.088, z - 0.108, 0.523, 0.072, 0.038, steel)
        for (let i = -1; i <= 1; i++)
          box(x + i * 0.122, 0.139, z, 0.015, 0.019, 0.227, dark)
      }
      if (j === 2 || j === 5)
        for (let k = 0; k < 8; k++) {
          const l = 0.051 + 0.126 * weather()
          lump(
            x + side * (0.51 + weather() * 0.062),
            0.029,
            z - 0.71 + 0.148 * k,
            l,
            l * 0.328,
            l * 0.784,
            0x9bafba,
            iceSkin,
          )
        }
      pool(x, 0.004, z, 1.079, 1.58, 0x081018, 0.58)
    }
  }

  // Inlaid maintenance road, landing lights and sled guides.
  for (let side of [-1, 1]) {
    for (let j = -1; j <= 10; j++) {
      if (side < 0 && (j === 7 || j === 8)) continue
      let x = side * 3.24,
        z = j * -1.85
      box(x, 0.007, z, 1.08, 0.019, 1.806, dark)
      box(x, 0.021, z, 0.91, 0.014, 1.71, steel)
      for (let k = -4; k < 5; k++)
        box(x, 0.03, z + 0.145 * k, 0.76, 0.009, 0.045, rubber)
      box(x + 0.414 * side, 0.036, z, 0.041, 0.012, 1.74, orange)
      box(x - 0.517 * side, 0.035, z, 0.058, 0.015, 0.95, white)
      if (j % 2 === 0) {
        box(x, 0.076, z, 0.491, 0.093, 0.164, rubber)
        let danger = j >= 2 && j <= 6
        box(
          x,
          0.129,
          z,
          0.356,
          0.018,
          0.105,
          danger ? red : 0xffcb82,
          0,
          0,
          danger ? siren : hot,
        )
        lamp(x, 0.156, z, 0.94, danger ? red : amber)
        pool(
          x,
          0.043,
          z,
          danger ? 1.73 : 1.05,
          danger ? 2.13 : 1.22,
          danger ? red : amber,
          danger ? 1.1 : 0.65,
          danger ? spill : halo,
        )
      }
    }
    for (let i = 0; i < 2; i++) {
      const edge = side * (4 + i * 0.16)
      if (side === 1)
        cable(
          [edge, 0.06, 0],
          [edge, 0.06, -19],
          0,
          0.061,
          i ? rubber : orange,
          2,
        )
      else {
        cable(
          [edge, 0.06, 0],
          [edge, -0.088, -11.92],
          -0.036,
          0.061,
          i ? rubber : orange,
          6,
        )
        cable(
          [edge, 0.06, -19],
          [edge, -0.088, -16.2],
          -0.036,
          0.061,
          i ? rubber : orange,
          4,
        )
      }
    }
  }

  finish()
  const pylons = [],
    scanners = []
  for (let o of cores) {
    let hub = new T.Group()
    hub.position.set(o.x, 0, -o.z)
    scene.add(hub)
    frame()
    const col = o.id === 3 ? amber : cyan
    if (o.id !== 3) {
      cyl(0, 0.16, 0, 1, 0.32, steel, 8, 0.84)
      cyl(0, 0.32, 0, 0.825, 0.09, orange, 8)
      cyl(0, 0.58, 0, 0.82, 0.51, dark, 8, 0.66)
      cyl(0, 0.83, 0, 0.711, 0.076, white, 8)
      cyl(0, 0.945, 0, 0.551, 0.178, steel, 12)
      cyl(0, 1.731, 0, 0.29, 1.42, col, 8, 1, hot)
      cyl(0, 1.731, 0, 0.431, 1.4, col, 12, 1, halo)
      cyl(0, 2.488, 0, 0.51, 0.128, dark, 12)
      cyl(0, 2.677, 0, 0.72, 0.335, white, 8, 0.95)
      cyl(0, 2.87, 0, 0.653, 0.075, orange, 8)
      cyl(0, 2.94, 0, 0.634, 0.093, steel, 8, 0.75)
      cyl(0, 3.021, 0, 0.39, 0.065, col, 10, 1, hot)
      for (let i = 0; i < 4; i++) {
        frame(0, 0, 0, (i * PI) / 2 + 0.785)
        box(0, 1.702, 0.51, 0.166, 2.26, 0.171, steel)
        box(0, 1.56, 0.603, 0.058, 0.957, 0.018, col, 0, 0, hot)
        box(0, 0.64, 0.717, 0.247, 0.649, 0.181, silver)
        box(0, 0.66, 0.821, 0.178, 0.137, 0.036, orange)
        box(0, 2.657, 0.668, 0.281, 0.091, 0.047, rubber)
      }
      frame()
      for (let k = 0; k < 7; k++)
        ring(0, 1.1 + k * 0.195, 0, 0.337, 0.019, white, metal, 12)
    }
    pool(0, 0.045, 0, 4, 4, col, 0.61, halo)
    ring(0, 0.052, 0, 1.39, 0.024, col, hot, 36)
    for (let i = 0; i < 12; i++) {
      frame(0, 0, 0, (i * tau) / 12)
      box(0, 0.022, 1.73, 0.66, 0.048, 0.4, steel)
      box(0, 0.05, 1.86, 0.48, 0.014, 0.076, col, 0, 0, hot)
      box(0, 0.018, 4.82, 0.08, 0.04, 0.39, white)
    }
    finish(hub)
    const scanner = new T.Group()
    for (let i = 0; i < 8; i++) {
      frame(0, 0, 0, (i * PI) / 4)
      box(0, 0, 0.755, 0.243, 0.033, 0.057, col, 0, 0, hot)
      box(0.164, 0, 0.755, 0.032, 0.033, 0.057, white, 0, 0, hot)
    }
    finish(scanner)
    hub.add(scanner)
    scanners.push(scanner)
    pylons.push(hub)
  }
  if (flares.length) {
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        flares.flatMap(([p]) => p.toArray()),
        3,
      ),
    )
    g.setAttribute(
      'lum',
      new T.Float32BufferAttribute(
        flares.flatMap(([, s, c]) => [c.r, c.g, c.b, s]),
        4,
      ),
    )
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { clock: { value: 0 } },
      vertexShader:
        'uniform float clock; attribute vec4 lum; varying vec3 tint; void main(){vec4 p=modelViewMatrix*vec4(position,1.); tint=lum.rgb; if(lum.b<.024&&lum.g<.08)tint*=.22+max(0.,1.-abs(mod(clock,2.9)-.3)*5.4)+max(0.,1.-abs(mod(clock,2.9)-.87)*8.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(590.*lum.a/max(.01,-p.z),1.,120.);}',
      fragmentShader:
        'varying vec3 tint; void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint,pow(max(0.,1.-d),3.));}',
    })
    flaresMat = m
    scene.add(new T.Points(g, m))
  }
  return (time, count, player, currentCores = cores) => {
    const pulse =
      0.86 +
      0.14 * sin(time * 6) -
      0.67 * max(0, 1 - abs((time % 8.4) - 2.5) * 11) -
      0.5 * max(0, 1 - abs((time % 8.4) - 2.68) * 12)
    workLamp.color.setScalar(pulse)
    const t = time % 2.9,
      strobe = max(0, 1 - abs(t - 0.3) * 5.4) + max(0, 1 - abs(t - 0.87) * 8)
    const emergency = 0.19 + 0.81 * strobe
    siren.color.setScalar(emergency)
    spill.opacity = 0.08 + 0.64 * emergency
    pulseMat.color.setScalar(
      0.51 + 0.33 * sin(time * 2.6) + 0.1 * sin(time * 5.2),
    )
    if (flaresMat) flaresMat.uniforms.clock.value = time
    for (let [i, hub] of pylons.entries()) {
      const core = currentCores[i]
      hub.visible = i === 3 ? count === 3 : count < 3 && core.t < core.duration
      scanners[i].rotation.y = time * (0.6 + core.t / core.duration)
      scanners[i].position.y =
        i === 3 ? 0.069 : 1.72 + 0.62 * sin(time * 1.86 + i)
    }
  }
}
