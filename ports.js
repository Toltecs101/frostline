import * as T from './three.module.min.js'
// All service shafts exist from the first frame. Grooved shutters pull apart
// under the rim, pressure bleeds out, then the occupant can climb through.
export function maintenance(scene) {
  const steel = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.51,
    metalness: 0.63,
  })
  const lamp = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  const slots = 20
  function collect(draw) {
    const p = [],
      n = [],
      c = [],
      idx = []
    function add(g, tint) {
      const a = g.attributes.position,
        normal = g.attributes.normal,
        base = p.length / 3,
        col = new T.Color(tint)
      for (let i = 0; i < a.count; i++) {
        p.push(a.getX(i), a.getY(i), a.getZ(i))
        n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
        c.push(col.r, col.g, col.b)
      }
      for (let i of g.index.array) idx.push(base + i)
      g.dispose()
    }
    function block(x, y, z, w, h, l, col, rot = 0) {
      add(new T.BoxGeometry(w, h, l).rotateY(rot).translate(x, y, z), col)
    }
    draw(block, add)
    let geo = new T.BufferGeometry()
    geo.setIndex(idx)
    for (let [k, v] of [
      ['position', p],
      ['normal', n],
      ['color', c],
    ])
      geo.setAttribute(k, new T.Float32BufferAttribute(v, 3))
    return geo
  }
  const black = 0x090c10,
    iron = 0x475057,
    paint = 0xba7c32,
    edge = 0x94a4aa
  let rims = collect((box, add) => {
    box(0, 0.014, 0, 2, 0.02, 2, 0x020307)
    for (let s of [-1, 1]) {
      box(s * 1.016, 0.048, 0, 0.182, 0.096, 2.36, iron)
      box(0, 0.049, s * 1.061, 2.05, 0.098, 0.217, 0x20262e)
      box(0, 0.1, s * 1.13, 2.2, 0.028, 0.031, edge)
      box(s * 0.964, 0.103, 0, 0.034, 0.021, 1.97, black)
      box(s * 1.131, 0.055, 0, 0.026, 0.08, 2.1, edge)
      for (let j = -6; j <= 6; j++) {
        box(j * 0.148, 0.102, s * 1.048, 0.064, 0.009, 0.125, paint, 0.47)
        if (j % 2 === 0)
          add(
            new T.CylinderGeometry(0.033, 0.037, 0.014, 6).translate(
              s * 1.056,
              0.102,
              j * 0.16,
            ),
            edge,
          )
      }
      for (let side of [-1, 1]) {
        box(s * 1.113, 0.099, side * 0.841, 0.189, 0.159, 0.32, black)
        box(s * 1.113, 0.185, side * 0.841, 0.141, 0.019, 0.267, iron)
        box(s * 1.11, 0.202, side * 0.85, 0.052, 0.024, 0.21, 0xb12b0e)
      }
    }
  })
  let lid = collect((box) => {
    box(0.49, 0.043, 0, 0.976, 0.033, 1.93, 0x35434c)
    for (let j = -5; j <= 5; j++) {
      box(0.485, 0.065, j * 0.17, 0.81, 0.009, 0.018, black)
      box(0.486, 0.069, j * 0.17 + 0.014, 0.813, 0.011, 0.012, iron)
    }
    box(0.016, 0.069, 0, 0.024, 0.013, 1.95, edge)
    box(0.136, 0.072, 0.147, 0.111, 0.029, 0.31, black)
    box(0.136, 0.09, 0.14, 0.039, 0.019, 0.22, paint)
  })
  const batch = (g, m, n) => {
    const a = new T.InstancedMesh(g, m, n)
    a.receiveShadow = true
    a.frustumCulled = false
    scene.add(a)
    return a
  }
  const frames = batch(rims, steel, slots),
    covers = batch(lid, steel, slots * 2),
    signals = batch(new T.BoxGeometry(0.058, 0.036, 0.18), lamp, slots * 4)
  const dummy = new T.Object3D(),
    glow = new T.Color()
  let positioned = false
  function set(a, i, x, y, z, s, dir = 0, width = 1) {
    dummy.position.set(x, y, z)
    dummy.rotation.y = dir
    dummy.scale.set(s * width, s, s)
    dummy.updateMatrix()
    a.setMatrixAt(i, dummy.matrix)
  }
  const vapor = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 xy;varying float phase;
    void main(){
      xy=uv*2.-1.;phase=float(gl_InstanceID);
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      mv.xy+=position.xy*length(instanceMatrix[0].xyz);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `uniform float clock;varying vec2 xy;varying float phase;
    void main(){
      vec2 p=xy;
      p.x+=.1*sin(p.y*7.+phase+clock*3.);
      float f=max(0.,1.-dot(p,p));
      gl_FragColor=vec4(mix(vec3(.49,.087,.034),vec3(.32,.44,.53),.6+p.y*.4),f*f*.22);
    }`,
    }),
    slots * 6,
  )
  vapor.frustumCulled = false
  scene.add(vapor)
  const spill = new T.PointLight(0xff3516, 0, 6, 1.72)
  scene.add(spill)
  return function update(ports, time, p) {
    if (!ports?.length) return
    let index = 0,
      best = Infinity
    vapor.count = 0
    spill.intensity = 0
    for (let v of ports) {
      const { x, z, r, open, id } = v
      if (!positioned) set(frames, id, x, 0, -z, r)
      let signal = v.warn
        ? 0.55 + 0.45 * Math.sin((time - v.start) * 10)
        : 0.024
      glow.setRGB(signal * 3.1, 0.137 * signal, 0.01 * signal)
      for (let s of [-1, 1]) {
        set(
          covers,
          id * 2 + (s > 0 ? 0 : 1),
          x + s * open * 0.97 * r,
          0,
          -z,
          r,
          s > 0 ? 0 : Math.PI,
          Math.max(0.001, 1 - open),
        )
        for (let q of [-1, 1]) {
          if (!positioned)
            set(
              signals,
              index,
              x + s * r * 1.114,
              r * 0.216,
              -z + q * r * 0.857,
              r,
            )
          signals.setColorAt(index++, glow)
        }
      }
      if (!v.warn) continue
      const d = Math.hypot(x - p.x, z - p.z)
      if (d < best) {
        best = d
        spill.position.set(x, 0.42, -z)
        spill.intensity = 1.1 + signal * 5 + open * 3
      }
      if (v.steam > 0.01)
        for (let j = 0; j < 6; j++) {
          const a = ((time - v.start) * 0.78 + j * 0.183) % 1
          set(
            vapor,
            vapor.count++,
            x +
              (j % 2 ? 0.74 : -0.74) * r +
              Math.sin(id + j * 13) * 0.3 +
              a * 0.48,
            0.09 + a * 1.48,
            -z + 0.9 * Math.cos(j * 3.65),
            (0.63 + 2.1 * a) * Math.sin(Math.PI * a) ** 0.48 * v.steam,
          )
        }
    }
    if (!positioned)
      frames.instanceMatrix.needsUpdate =
        signals.instanceMatrix.needsUpdate = true
    covers.instanceMatrix.needsUpdate = signals.instanceColor.needsUpdate = true
    vapor.instanceMatrix.needsUpdate = true
    vapor.material.uniforms.clock.value = time
    positioned = true
  }
}
