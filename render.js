import { maintenance } from './ports.js'
import { iceFloor } from './ice.js'
import { optics } from './optic.js'
import * as T from './three.module.min.js'
import { makeWorld } from './world.js'
import { makeEnemy } from './enemy.js'
import { makeView } from './view.js'
import { rig, reflection } from './light.js'

// The pressure front lives on the ice, so machinery, the hosts, and the
// wearer's hands occlude it. The two fronts share a single instanced draw.
function pressureFronts(scene) {
  const geometry = new T.PlaneGeometry(2, 2)
  geometry.rotateX(-Math.PI / 2)
  const ink = new T.InstancedBufferAttribute(new Float32Array(12 * 4), 4)
  geometry.setAttribute('ink', ink)
  const mat = new T.ShaderMaterial({
    vertexShader: `attribute vec4 ink;
    varying vec4 tint; varying vec2 plane;
    void main(){
      tint=ink;
      plane=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec4 tint; varying vec2 plane;
    void main(){
      float r=length(plane);
      float offset=0.006*sin(plane.x*51.+plane.y*38.)+0.004*sin(plane.y*87.-plane.x*82.);
      float sd=.87-r+offset;
      float aa=max(.001,fwidth(sd)*.52);
      float front=1.-smoothstep(.008,.014+aa,abs(sd));
      float echo=1.-smoothstep(.002,.008+aa,abs(sd-.088-offset));
      float ripple=.53+.47*sin(sd*54.);
      float cloud=exp(-abs(sd)*12.)*(.46+.23*ripple);
      float feather=1.-smoothstep(.94,1.,r);
      gl_FragColor=vec4(tint.rgb,(front*1.2+echo*.45+cloud)*feather*tint.a);
    }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const mesh = new T.InstancedMesh(geometry, mat, 12)
  mesh.frustumCulled = false
  scene.add(mesh)
  const matrix = new T.Matrix4(),
    color = new T.Color()
  return function update(frame) {
    mesh.count = 0
    function add(x, z, radius, col, alpha) {
      if (mesh.count >= 12 || alpha < 0.01 || radius < 0.01) return
      const r = radius / 0.87
      matrix.makeScale(r, 1, r).setPosition(x, 0.095, -z)
      mesh.setMatrixAt(mesh.count, matrix)
      color.set(col)
      ink.setXYZW(
        mesh.count++,
        color.r * 2.3,
        color.g * 2.3,
        color.b * 2.3,
        alpha,
      )
    }
    for (const wave of frame.echoes) {
      if (wave.aftershock && !wave.fired) continue
      const t = wave.aftershock
        ? (wave.age - 0.095) / 0.405
        : wave.age / wave.life
      if (wave.solar && wave.age < 0.26) {
        add(wave.x, wave.z, 1.05 - wave.age * 3, wave.col, 0.88)
        continue
      }
      const f = wave.solar ? (wave.age - 0.26) / 0.5 : t
      add(wave.x, wave.z, wave.size * (1 - (1 - f) ** 3), wave.col, 1 - f * f)
    }
    if (frame.pulse > 0)
      add(
        frame.p.x,
        frame.p.z,
        18 * (0.66 - frame.pulse),
        '#a7faff',
        Math.min(1, frame.pulse * 3),
      )
    mesh.visible = !!mesh.count
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = ink.needsUpdate = true
  }
}

// Low, wind-driven ice crystals. Vertex shading keeps the sky and HUD clear.
function lowFog() {
  const g = new T.PlaneGeometry(1, 1),
    mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { clock: { value: 0 } },
      vertexShader: `uniform float clock;varying vec2 v;varying float phase;varying float strength;
    void main(){
     float seed=float(gl_InstanceID);phase=seed*7.124;v=uv;
     vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
     p.x+=sin(phase+clock*.17)*1.7;p.y+=.1*sin(phase+clock*.31);
     vec4 q=modelViewMatrix*vec4(p,1.);strength=smoothstep(0.7,4.,-q.z)*(1.-smoothstep(19.,48.,-q.z));
     gl_Position=projectionMatrix*q;
    }`,
      fragmentShader: `uniform float clock;varying vec2 v;varying float phase;varying float strength;
    float hash(vec2 p){return fract(sin(dot(p,vec2(31.17,73.78)))*21737.5);}
    float n(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+vec2(1)),f.x),f.y);}
    void main(){
    vec2 p=v*vec2(8.,3.)+vec2(-clock*.45+phase,clock*.056);
    float cloud=n(p)*.58+n(p*2.1)*.31+n(p*5.)*.11;
    float f=clamp(1.-length(v*2.-1.),0.,1.)*cloud*strength;
    gl_FragColor=vec4(.19,.25,.36,.26*f);}`,
    })
  const fog = new T.InstancedMesh(g, mat, 52)
  let a = new T.Object3D()
  for (let i = 0; i < 52; i++) {
    a.position.set(
      Math.sin(i * 3.91) * 25,
      0.43 + (i % 3) * 0.23,
      7 - ((i * 11.92) % 60),
    )
    a.rotation.y = i * 0.72
    a.scale.set(11 + (i % 8), 1.66 + (i % 5) * 0.44, 1)
    a.updateMatrix()
    fog.setMatrixAt(i, a.matrix)
  }
  fog.frustumCulled = false
  return fog
}
function sky(scene, img) {
  const map = img.isTexture ? img : new T.Texture(img)
  map.needsUpdate = true
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { pano: { value: map } },
    vertexShader:
      'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform sampler2D pano;
 void main(){vec3 d=normalize(v);float a=atan(d.x,-d.z)/3.14159265;
 float u=1.-abs(fract(.76-a*.50)*2.-1.);
 float t=asin(d.y)*.98+.108;
 vec3 rgb=texture2D(pano,vec2(u,clamp(t,.01,.999))).rgb;
 gl_FragColor=vec4(pow(mix(rgb,vec3(.008,.026,.055),smoothstep(.9,1.13,t)),vec3(2.15)),1.);}`,
  })
  let s = new T.Mesh(new T.SphereGeometry(145, 48, 32), mat)
  s.renderOrder = -100
  scene.add(s)
  return s
}
function strip(x, z, id) {
  const hub = new T.Group(),
    tint = id === 3 ? 0xff672a : 0x69ebff
  hub.position.set(x, 0.055, -z)
  let ring = new T.Mesh(
    new T.RingGeometry(4.98, 5.012, 128),
    new T.MeshBasicMaterial({
      color: tint,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.34,
    }),
  )
  ring.rotation.x = -Math.PI / 2
  hub.add(ring)
  let beam = new T.Mesh(
    new T.CylinderGeometry(0.028, 0.045, 43, 6),
    new T.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  beam.position.y = 21.6
  hub.add(beam)
  for (let j = 1; j <= 3; j++) {
    let outer = beam.clone()
    outer.scale.set(2 * j, 1, 2 * j)
    outer.material = beam.material.clone()
    outer.material.opacity = 0.04 / j
    hub.add(outer)
  }
  return hub
}
export function renderer({
  canvas,
  gl,
  art,
  tex,
  objects,
  cores,
  device,
  custom,
}) {
  const r =
    custom ||
    new T.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  r.autoClear = false
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(64, 1, 0.05, 200),
    front = new T.Scene(),
    eye = new T.PerspectiveCamera(64, 1, 0.012, 5)
  const environment = reflection()
  scene.environment = front.environment = environment
  scene.environmentIntensity = 0.175
  front.environmentIntensity = 0.36
  scene.fog = new T.FogExp2(0x163045, 0.025)
  const sun = rig(scene)
  sun.position.set(-41, 36, -51)
  sun.intensity *= 0.81
  sun.target.position.set(0, 0, -19)
  scene.add(sun.target)
  sun.castShadow = true
  let dim = device ? 1024 : 2048
  sun.shadow.mapSize.set(dim, dim)
  Object.assign(sun.shadow.camera, {
    left: -49,
    right: 49,
    top: 49,
    bottom: -49,
    near: 0.6,
    far: 145,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.04
  const dome = sky(scene, art.sky)
  const updateIce = iceFloor(scene, tex, device),
    shafts = maintenance(scene),
    lens = optics(r, device)
  const world = makeWorld(scene, objects, cores),
    hubs = cores.map((o) => strip(o.x, o.z, o.id))
  scene.add(...hubs)
  // The lamp and emergency lights give actors a warm edge against cold moonlight.
  const headlamp = new T.SpotLight(0xfff5de, 48, 31, 0.56, 0.82, 1.5),
    aim = new T.Vector3()
  // Offset the chest lamp from the sensor. Boots and broken rails cast
  // narrow moving shadows as the operator turns.
  headlamp.castShadow = !device
  headlamp.shadow.mapSize.set(768, 768)
  headlamp.shadow.camera.near = 0.21
  headlamp.shadow.camera.far = 30
  headlamp.shadow.normalBias = 0.009
  headlamp.shadow.bias = -0.00043
  headlamp.shadow.radius = 1.9
  const signal = new T.PointLight(0xff1c0f, 27, 15, 1.64)
  const nearBeacon = new T.PointLight(0xff1d12, 1.5, 7)
  scene.add(headlamp, headlamp.target, signal, nearBeacon)
  const fronts = pressureFronts(scene)
  const mist = lowFog()
  scene.add(mist)
  const flash = new T.PointLight(0x8bffff, 0, 10)
  const strikeLight = new T.PointLight(0xffffff, 0, 7, 1.62)
  scene.add(flash, strikeLight)
  const lightKit = rig(front, true)
  front.add(eye)
  const muzzleLight = new T.PointLight(0xb5fcff, 0, 1.6)
  front.add(muzzleLight)
  const pose = makeView(eye),
    vec = new T.Vector3()
  const footprints = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      vertexShader:
        'varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 coord;void main(){gl_FragColor=vec4(.006,.019,.044,.82*pow(max(0.,1.-2.*length(coord-.5)),1.4));}',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    48,
  )
  footprints.frustumCulled = false
  scene.add(footprints)
  const contact = new T.Object3D()
  contact.rotation.x = -Math.PI / 2
  const pool = [[], [], []],
    used = [0, 0, 0]
  function create(k) {
    let a = makeEnemy(k)
    a.root.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
      }
    })
    scene.add(a.root)
    return a
  }
  let width, height
  return function draw(frame) {
    const {
      W,
      H,
      p,
      F,
      time,
      count,
      enemies,
      cores,
      zoom,
      kick,
      mode,
      eyeY,
      bank,
      colors,
    } = frame
    if (width !== W || height !== H) {
      width = W
      height = H
      r.setSize(W, H, false)
      cam.aspect = eye.aspect = W / H
      eye.fov = Math.min(
        106,
        Math.max(64, (Math.atan(0.77 / eye.aspect) * 360) / Math.PI),
      )
      eye.updateProjectionMatrix()
    }
    if (eye.aspect < 1.24) {
      const extend = frame.show
        ? 1
        : Math.min(1, frame.inspect * 5, (1 - frame.inspect) * 5)
      const half = Math.max(0.625, (0.677 + extend * 0.301) / eye.aspect)
      eye.fov = (Math.atan(half) * 360) / Math.PI
      eye.updateProjectionMatrix()
    }
    cam.fov = (Math.atan(H / (2 * F)) * 360) / Math.PI
    cam.updateProjectionMatrix()
    const mount = frame.mount
    cam.rotation.set(
      -Math.atan(p.pitch + mount.pitch) + kick * 0.006,
      -p.a - mount.yaw,
      bank,
      'YXZ',
    )
    cam.position.set(
      p.x + Math.cos(p.a) * mount.sway,
      eyeY,
      -p.z + Math.sin(p.a) * mount.sway,
    )
    dome.position.copy(cam.position)
    scene.fog.density =
      0.027 +
      Math.max(0, time - 180) * 0.000085 +
      frame.danger * 0.002 +
      count * 0.0017
    world(time, count, p, cores, frame)
    updateIce(time, count, cores)
    shafts(frame.ports, time, p)
    hubs.forEach(
      (h, i) =>
        (h.visible =
          count === 3 ? i === 3 : i < 3 && cores[i].t < cores[i].duration),
    )
    used.fill(0)
    footprints.count = 0
    for (let e of enemies) {
      let k = e.s - 4,
        i = used[k]++
      let a = (pool[k][i] ??= create(k))
      contact.position.set(e.x, 0.04, -e.z)
      contact.scale.set(
        e.h * (0.18 + 0.82 * e.climb),
        e.h * 0.78 * (0.18 + 0.82 * e.climb),
        1,
      )
      contact.updateMatrix()
      footprints.setMatrixAt(footprints.count++, contact.matrix)
      a.root.visible = true
      a.root.scale.setScalar(e.h)
      a.root.position.set(
        e.x,
        -e.h * e.depth - Math.max(0, e.dead - 1.23) * 1.7,
        -e.z,
      )
      a.root.rotation.y = Math.PI - e.heading
      a.animate({
        phase: e.step,
        time,
        hit: Math.max(0, e.flash / 0.15),
        death: Math.min(1, e.dead / 0.68),
        attack: e.swipe,
        attackProgress: e.attackProgress,
        idle: e.idle,
        emerge: e.emerge,
        climb: e.climb,
        depth: e.depth,
      })
    }
    footprints.instanceMatrix.needsUpdate = true
    pool.forEach((list, k) => {
      for (let i = used[k]; i < list.length; i++) list[i].root.visible = false
    })
    fronts(frame)
    flash.color.set(colors[mode])
    flash.position.copy(cam.position)
    flash.intensity =
      kick * kick * [12, 25, 19, 16, 31, 21][mode] + frame.pulse * 45
    const blast = frame.blast
    if (blast) {
      strikeLight.color.set(blast.color)
      strikeLight.position.set(blast.x, blast.y, -blast.z)
    }
    strikeLight.intensity = blast?.power || 0
    headlamp.position.copy(cam.position)
    headlamp.position.y += 0.22
    headlamp.position.x += 0.215 * Math.cos(p.a)
    headlamp.position.z += 0.215 * Math.sin(p.a)
    cam.getWorldDirection(aim)
    aim.y -= 0.095 + frame.tilt * 0.027
    aim.x -= 0.032 * Math.cos(p.a) + 0.037 * frame.turn
    aim.z -= 0.032 * Math.sin(p.a)
    headlamp.target.position.copy(cam.position).addScaledVector(aim, 9)
    headlamp.intensity =
      (frame.lamp ? 41 - 21 * frame.danger : 0) *
      (1 + 0.018 * Math.sin(time * 2.37)) *
      (1 - 0.68 * frame.dropout)
    signal.intensity =
      6 +
      count * 6 +
      (31 + count * 10) * Math.pow(0.5 + 0.5 * Math.cos(time * 2.27), 6)
    signal.position.set(-6, 2.5, -13)
    nearBeacon.position.copy(cam.position)
    nearBeacon.position.x += 1.34
    nearBeacon.position.z -= 1
    nearBeacon.intensity = frame.danger * 1.23 + frame.kick * 1.45
    mist.material.uniforms.clock.value = time
    if (frame.show) {
      eye.updateProjectionMatrix()
      r.setClearColor(0x0b1621, 1)
      r.clear()
    } else {
      lens.begin(frame)
      r.clear()
      // Encode both independently projected cameras into one depth texture
      // so that the final lens pass can shade contact on both surfaces.
      cam.projectionMatrix.elements[10] =
        cam.projectionMatrix.elements[10] * 0.76 - 0.24
      cam.projectionMatrix.elements[14] *= 0.76
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      r.render(scene, cam)
      eye.updateProjectionMatrix()
      eye.projectionMatrix.elements[10] =
        eye.projectionMatrix.elements[10] * 0.24 + 0.76
      eye.projectionMatrix.elements[14] *= 0.24
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    }
    lightKit.intensity = frame.show
      ? 2.9
      : 1.93 + frame.kick + frame.danger * 0.38
    pose(frame)
    eye.updateMatrixWorld(true)
    let emitter = eye.getObjectByName('emitter')
    if (emitter) emitter.getWorldPosition(vec)
    else vec.set(0.12, -0.13, -0.95)
    muzzleLight.color.copy(flash.color)
    muzzleLight.position.copy(vec)
    muzzleLight.position.y += 0.15
    muzzleLight.intensity =
      kick * kick * [0.46, 0.96, 0.8, 0.58, 1.05, 0.82][mode]
    r.render(front, eye)
    if (!frame.show) lens.end(frame)
    vec.project(eye)
    return [(vec.x * 0.5 + 0.5) * W, (0.5 - vec.y * 0.5) * H]
  }
}
