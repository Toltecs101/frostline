import * as T from './three.module.min.js'

// One packed, mip-filtered ice microrelief. Local red and green encode slope,
// blue stores wind-packed snow and alpha the opaque edge of a pressure crack.
function freeze() {
  const size = 512,
    mask = size - 1,
    n = size * size
  let state = 702671
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const height = new Float32Array(n),
    powder = new Float32Array(n),
    fissure = new Float32Array(n),
    lattice = Float32Array.from({ length: n }, () => rand() - 0.5)
  function field(x, y, step) {
    const i = (x | 0) & -step,
      j = (y | 0) & -step,
      a = (i + step) & mask,
      b = ((j + step) & mask) * size
    let u = (x - i) / step,
      v = (y - j) / step
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const l = j * size
    return (
      (lattice[l + i] * (1 - u) + lattice[l + a] * u) * (1 - v) +
      (lattice[b + i] * (1 - u) + lattice[b + a] * u) * v
    )
  }
  const clamp = (v) => Math.min(1, Math.max(0, v))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const p = y * size + x,
        warp = field(x, y, 32),
        u = (x + size + warp * 15) % size,
        v = (y + size + warp * 11) % size,
        wide = field(u, v, 64),
        mid = field(u, v, 16),
        fine = field(u, v, 4),
        grit = lattice[p],
        wind = (y + 0.8 * warp + size) % size,
        streak = field(Math.abs(x - 256) * 0.135 + 64, wind, 4),
        deposit =
          0.43 +
          wide * 0.7 +
          mid * 0.48 +
          fine * 0.27 +
          grit * 0.19 +
          streak * 0.085,
        ridge =
          1 -
          Math.min(
            1,
            Math.abs(0.6 * wide + mid * 0.42 + 0.15 * fine + grit * 0.05) * 23,
          )
      powder[p] = clamp(deposit + ridge * 0.18)
      height[p] =
        7 * wide +
        2.9 * mid +
        0.57 * fine +
        0.32 * ridge +
        grit * (0.05 + 0.42 * deposit) +
        streak * 0.41
    }
  // Recursively split a small number of fractures with their own branch angles.
  function slash(x, y, a, b, w, depth) {
    const dx = a - x,
      dy = b - y,
      d = Math.sqrt(dx * dx + dy * dy)
    if (d > 6 && depth < 12) {
      const k = (rand() - 0.5) * 0.22,
        m = (x + a) * 0.5 + dy * k,
        l = (y + b) * 0.5 - dx * k
      slash(x, y, m, l, w, depth + 1)
      slash(m, l, a, b, w * 0.96, depth + 1)
      if (d > 39 && w > 0.93 && rand() > 0.33) {
        let r = rand() > 0.5 ? 1 : -1
        slash(
          m,
          l,
          m + dx * 0.31 - dy * 0.38 * r,
          l + dy * 0.31 + dx * 0.38 * r,
          w * 0.47,
          depth + 1,
        )
      }
      return
    }
    for (
      let j = Math.floor(Math.min(y, b) - 2 * w);
      j <= Math.ceil(Math.max(y, b) + 2 * w);
      j++
    ) {
      for (
        let i = Math.floor(Math.min(x, a) - 2 * w);
        i <= Math.ceil(Math.max(x, a) + 2 * w);
        i++
      ) {
        const t = clamp(((i - x) * dx + (j - y) * dy) / Math.max(0.001, d * d))
        const sx = i - x - dx * t,
          sy = j - y - dy * t,
          f = clamp(1 - Math.sqrt(sx * sx + sy * sy) / (w * 1.8))
        const p = (j & mask) * size + (i & mask)
        fissure[p] = Math.max(fissure[p], f * Math.min(1, w + 0.23))
      }
    }
  }
  slash(40, 65, 354, 334, 2.2, 0)
  slash(70, 103, -71, 431, 0.99, 0)
  slash(317, 366, 472, 335, 1.32, 0)
  for (let i = 0; i < 43; i++) {
    const x = rand() * size,
      y = rand() * size,
      angle = rand() * Math.PI * 2,
      len = rand() ** 2 * 80 + 8
    const dx = Math.cos(angle) * len,
      dy = Math.sin(angle) * len
    const lines = 2 + Math.floor(rand() * 4)
    for (let j = 0; j < lines; j++) {
      let u = x + rand() * 11,
        v = y + rand() * 11,
        d = 0.35 + 0.65 * rand()
      slash(u, v, u + d * dx, v + d * dy, 0.28 + rand() * 0.4, 12)
    }
  }
  for (let p = 0; p < n; p++) {
    let f = fissure[p]
    height[p] += (1 - Math.abs(f - 0.43) * 3.2) * f * 2.1 - f * f * 1.9
  }
  const rgba = new Uint8ClampedArray(n * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const p = y * size + x
      rgba[p * 4] =
        127.5 +
        102 *
          (height[y * size + ((x - 1) & mask)] -
            height[y * size + ((x + 1) & mask)])
      rgba[p * 4 + 1] =
        127.5 +
        102 * (height[(p - size) & (n - 1)] - height[(p + size) & (n - 1)])
      rgba[p * 4 + 2] = 255 * powder[p]
      rgba[p * 4 + 3] = 255 * fissure[p]
    }
  const tex = new T.DataTexture(new Uint8Array(rgba.buffer), size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
const surface = freeze()

export function iceFloor(scene, noise, device) {
  surface.anisotropy = device ? 2 : 4
  const lightStatus = { value: new T.Vector4(1, 1, 1, 0) },
    beacon = { value: 0.8 },
    warning = { value: 0.2 }
  const mat = new T.MeshStandardMaterial({
    map: surface,
    roughness: 0.64,
    metalness: 0.08,
    envMapIntensity: 0.48,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.iceRelays = lightStatus
    shader.uniforms.iceBeacon = beacon
    shader.uniforms.iceWarning = warning
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      uniform vec4 iceRelays;
      uniform float iceBeacon;
      uniform float iceWarning;
      // Project a beacon into the plane using the viewing angle, with an
      // elongated glint along the camera axis where the ice is exposed.
      float iceGlint(vec3 surfacePt, vec3 lamp, vec3 N, vec3 V, float roughnessIce) {
        vec3 L=lamp-surfacePt;
        vec3 H=normalize(normalize(L)+V);
        float falloff=1.0/(1.0+0.098*dot(L,L));
        float sheen=max(0.,dot(H,N));
        float tail=exp2((sheen-1.0)*mix(110.,25.,roughnessIce));
        return falloff*(tail+.07);
      }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 metres=(vMapUv-.5)*220.0;
        vec3 surfacePt=vec3(metres.x,0.,-metres.y-15.);
        // Three incommensurate spatial scales and rotations prevent
        // repeating albedo and specular features from marching together.
        mat2 M=mat2(.8,.6,-.6,.8);
        mat2 C=mat2(.28,-.96,.96,.28);
        vec4 bed=texture2D(map, M*metres*.0291+.57);
        vec4 slab=texture2D(map,metres*.112+vec2(.224,.32));
        vec4 frost=texture2D(map,C*metres*.469+vec2(.426,.785));
        float crystal=frost.b-.44;
        float drift=bed.b*.53+slab.b*.49+crystal*.31;
        float snow=smoothstep(.326,.604,drift);
        float crevice=max(bed.a*.43,slab.a)*(1.-snow*.56);
        float rim=(1.-smoothstep(.035,.215,abs(crevice-.39)))*(.54+crystal*.72+frost.a*.44);
        float shattered=smoothstep(.45,.75,crevice);
        float abrasion=frost.a*(.35+snow*.46);
        vec3 groundTone=mix(vec3(.021,.036,.055),vec3(.142,.176,.201),snow);
        groundTone*=max(.45,.9+crystal*.65+(slab.b-.45)*.85);
        groundTone+=vec3(.058,.098,.139)*(rim+abrasion);
        groundTone*=1.-shattered*.88;
        // Transit slots shade the adjoining ice near the rail flange.
        float road=1.-smoothstep(8.55,11.25,abs(metres.y-23.55));
        float trough=(1.-smoothstep(.51,.84,abs(abs(metres.x)-3.24)))*road;
        diffuseColor=vec4(groundTone*(1.-.66*trough),1.);
        float roughIce=clamp(.228+snow*.58+crystal*.28+abrasion*.34+crevice*.145,.12,.93);
        vec2 tilt=((bed.rg-.5)*M)*.18 + (slab.rg-.5)*.34 + ((frost.rg-.5)*C)*(.10+.12*snow);
        vec3 worldIce=normalize(vec3(tilt.x,1.,-tilt.y));
        vec3 viewIce=normalize(cameraPosition-surfacePt);
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor=roughIce;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        'normal=normalize(mat3(viewMatrix)*worldIce);',
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // Analytic reflection of the canopy and its still-working tube.
        // Intersect the reflected ray against the underside at y = 4.4m.
        vec3 mirrorIce = reflect(-viewIce,worldIce);
        vec2 roofHit = surfacePt.xz + mirrorIce.xz * (4.4 / max(.035,mirrorIce.y));
        vec2 roofLocal = mat2(.999,.04,-.04,.999)*(roofHit-vec2(.14,-5.35));
        float roof = (1.-smoothstep(4.98,5.98,abs(roofLocal.x)))*(1.-smoothstep(2.37,3.,abs(roofLocal.y)));
        vec2 tube = abs(roofLocal-vec2(3.46,-2.29));
        float tubeLight = (1.-smoothstep(.69,1.,tube.x))*(1.-smoothstep(.04,.24,tube.y));
        reflectedLight.indirectSpecular *= 1.-.71*roof;
        reflectedLight.indirectDiffuse *= 1.-.18*roof;
        totalEmissiveRadiance += vec3(.16,.265,.32)*tubeLight*(1.-snow)*roof;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        vec4 iceSpec=vec4(
          iceGlint(surfacePt,vec3(0.,1.6,-19.),worldIce,viewIce,roughIce),
          iceGlint(surfacePt,vec3(-22.,1.6,-37.),worldIce,viewIce,roughIce),
          iceGlint(surfacePt,vec3(21.,1.6,-40.),worldIce,viewIce,roughIce),
          iceGlint(surfacePt,vec3(0.,1.7,0.),worldIce,viewIce,roughIce));
        float alarmSpec=iceGlint(surfacePt,vec3(-6.,2.5,-13.),worldIce,viewIce,roughIce);
        float leftLamp=iceGlint(surfacePt,vec3(-5.41,2.83,-7.29),worldIce,viewIce,roughIce);
        float rightLamp=iceGlint(surfacePt,vec3(5.48,2.83,-7.72),worldIce,viewIce,roughIce);
        totalEmissiveRadiance+=(1.-snow*.91)*(
          vec3(.72,.026,.012)*leftLamp*iceWarning+
          vec3(.093,.162,.21)*rightLamp+
          vec3(.061,.51,.72)*dot(iceRelays.xyz,iceSpec.xyz)+
          vec3(.7,.12,.013)*iceRelays.w*iceSpec.w+
          vec3(.61,.022,.009)*alarmSpec*iceBeacon);
      `,
      )
  }
  const ice = new T.Mesh(new T.PlaneGeometry(220, 220), mat)
  ice.name = 'Brittle sheet ice'
  ice.rotation.x = -Math.PI / 2
  ice.position.z = -15
  ice.receiveShadow = true
  scene.add(ice)
  return (time = 0, count = 0, cores = []) => {
    for (let i = 0; i < 3; i++)
      lightStatus.value.setComponent(
        i,
        count < 3 && (!cores[i] || cores[i].t < cores[i].duration) ? 1 : 0,
      )
    lightStatus.value.w = count === 3 ? 1 : 0
    beacon.value = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(time * 2.27)) ** 5
    const t = time % 2.9
    warning.value =
      0.19 +
      0.81 *
        (Math.max(0, 1 - Math.abs(t - 0.3) * 5.4) +
          Math.max(0, 1 - Math.abs(t - 0.87) * 8))
  }
}
