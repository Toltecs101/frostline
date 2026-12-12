'use strict'
const $ = (id) => document.getElementById(id),
  canvas = document.querySelector('#overlay'),
  c = canvas.getContext('2d', { alpha: true }),
  dialog = document.querySelector('dialog'),
  PI = Math.PI,
  { sin, cos, hypot, min, max, abs, random, floor } = Math,
  clamp = (v, a, b) => min(b, max(a, v)),
  wrap = (a) => Math.atan2(sin(a), cos(a)),
  touch = matchMedia('(pointer:coarse)').matches
let classicReady = false
const art = {},
  sprites = [
    [0, 130, 894, 480],
    [895, 0, 359, 610],
    [10, 710, 700, 500],
    [730, 620, 510, 585],
    [0, 55, 431, 930],
    [438, 10, 505, 978],
    [945, 5, 591, 985],
    [0, 0, 400, 900],
  ]
let W,
  H,
  F,
  Y,
  u,
  quality = 1,
  autoScale = 1,
  sensitivity = 1,
  muted = false,
  audio,
  state = 'menu',
  best = 0
try {
  best = +localStorage.frostBest || 0
} catch {}
function record() {
  $('best').textContent = best ? best + ' PTS' : '—'
}
record()
let chosen = 5,
  reveal = 0,
  readyModel = false
let engine = null,
  render3D = null,
  glCanvas,
  gl,
  fx,
  creatures,
  failed = false
let stride = 0,
  sprint = false,
  turn = 0,
  tilt = 0,
  rawX = 0,
  rawY = 0,
  bank = 0,
  eyeY = 1.38,
  inspect = 0,
  swap = 0,
  previous = 0,
  vx = 0,
  vz = 0,
  walkTime = 0,
  lastStep = 0,
  dtFrame = 0,
  impulse = 0,
  slide = 0
function loadArt(k) {
  if (k.startsWith('inspect'))
    for (let other of Object.keys(art))
      if (other.startsWith('inspect') && other !== k) delete art[other]
  if (art[k]) return art[k].decode()
  let a = (art[k] = new Image())
  a.src = k + '.webp'
  return a.decode()
}
async function fallback() {
  if (failed) return
  failed = true
  render3D = engine = null
  if (glCanvas) glCanvas.hidden = true
  await Promise.all(
    [
      'props',
      'shaft',
      'column',
      'view0',
      'view1',
      'view2',
      'view3',
      'view4',
      'view5',
      'enemy0',
      'enemy1',
      'enemy2',
    ].map(loadArt),
  )
  classicReady = true
}
async function prepare() {
  try {
    await loadArt('sky')
    glCanvas = $('surface')
    try {
      gl = glCanvas?.getContext('webgl2', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
      if (gl) {
        engine = (await import('./render.js')).renderer
        glCanvas.addEventListener('webglcontextlost', () => {
          if (state === 'play') pause()
          fallback()
        })
      }
    } catch (e) {
      console.error(e)
      engine = null
    }
    if (!engine) await fallback()
    $('armory').disabled = false
    $('ready').textContent = 'Deploy'
    $('start').disabled = false
  } catch (e) {
    $('ready').textContent = 'Retry load'
    $('start').disabled = false
    $('start').onclick = () => location.reload()
  }
}
if (typeof window !== 'undefined') prepare()
function resize() {
  let scale =
    min(devicePixelRatio, 1920 / innerWidth, 1300 / innerHeight) *
    quality *
    autoScale
  W = canvas.width = Math.round(innerWidth * scale)
  H = canvas.height = Math.round(innerHeight * scale)
  u = scale * clamp(innerWidth / 1200, 0.83, 1.3)
  F = max(0.58 * W, 0.74 * H)
}
onresize = resize
resize()
function tone(a, b, d = 0.15, v = 0.06, type = 'sine') {
  if (muted || !audio) return
  let o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.type = type
  o.frequency.value = a
  o.frequency.exponentialRampToValueAtTime(b, t + d)
  g.gain.value = v
  g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(t + d)
}
function sound() {
  $('sound').innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q7 8 0 16"/>' +
    (muted ? '<path stroke="orange" d="M2 22L22 2"/>' : '') +
    '</svg>'
}
sound()
$('sound').onclick = () => {
  muted = !muted
  sound()
  fx?.setActive(false)
  creatures?.setActive(false)
}
let keys = {},
  fire = false,
  aim = false,
  jx = 0,
  jz = 0,
  p,
  cores,
  enemies,
  objects,
  time,
  score,
  kills,
  count,
  serial,
  mode,
  heat,
  locked,
  kick,
  cd,
  wave,
  pulse,
  hurt,
  hit,
  boost,
  velocity,
  bob,
  exitTime,
  pendingFire = 0,
  shotAge = 99,
  fireIndex = 0,
  killFlash = 0,
  testing = false,
  volley = 0,
  zoom,
  focus,
  gamepadLast = []
const modes = [
    'ION STREAM',
    'SHATTER',
    'PHASE BOLT',
    'HELIX',
    'SUNDER',
    'REQUIEM',
  ],
  colors = ['#69ecff', '#ff9851', '#c399ff', '#84ffa8', '#ffd15a', '#ff385d']
function release() {
  fx?.setActive(false)
  creatures?.setActive(false)
  keys = {}
  fingers = {}
  jx = jz = 0
  pendingFire = 0
  fire = aim = false
  $('aim').setAttribute?.('aria-pressed', 'false')
  $('nub').style.transform = ''
  document.exitPointerLock?.()
}
function panel(title, body, buttons) {
  release()
  dialog.className = ''
  dialog.removeAttribute?.('aria-label')
  dialog.innerHTML = '<h2>' + title + '</h2>' + body
  buttons.forEach(([name, fn], i) => {
    let b = document.createElement('button')
    b.textContent = name
    if (!i) b.className = 'primary'
    b.onclick = () => {
      dialog.close()
      fn()
    }
    dialog.append(b)
  })
  dialog.showModal()
}
dialog.oncancel = (e) => {
  e.preventDefault()
  if (dialog.className === 'perks' && state === 'menu') {
    dialog.close()
    $('guide').onclick()
    return
  }
  if (state === 'pause') {
    dialog.close()
    play()
  } else if (state === 'menu') dialog.close()
}
function settings() {
  panel(
    'Settings',
    '<label>Look speed<input id=sens type=range min=0.3 max=2 step=0.1 value=' +
      sensitivity +
      '></label><label>High resolution<input type=checkbox id=hq ' +
      (quality === 1 ? 'checked' : '') +
      '></label><label>Minimal HUD<input type=checkbox id=clean ' +
      (clean ? 'checked' : '') +
      '></label><label>Steady camera<input type=checkbox id=steady ' +
      (stabilized ? 'checked' : '') +
      '></label><label>Chest light<input type=checkbox id=lamp ' +
      (lamp ? 'checked' : '') +
      '></label><label>Sound<input type=checkbox id=music ' +
      (!muted ? 'checked' : '') +
      '></label>',
    [
      [
        'Back',
        () => {
          if (state === 'pause') pause()
        },
      ],
    ],
  )
  $('sens').oninput = (e) => (sensitivity = +e.target.value)
  $('hq').onchange = (e) => {
    quality = e.target.checked ? 1 : 0.65
    autoScale = 1
    resize()
  }
  $('clean').onchange = (e) => (clean = e.target.checked)
  $('steady').onchange = (e) => (stabilized = e.target.checked)
  $('lamp').onchange = (e) => (lamp = e.target.checked)
  $('music').onchange = (e) => {
    muted = !e.target.checked
    sound()
  }
}
$('settings').onclick = settings
$('guide').onclick = () =>
  panel(
    'Field manual',
    '<p>Follow the cable to a lit relay. Stay inside the ring after the uplink syncs. The first few seconds are quiet. Watch the hatches when the seals start to grind. Each recovered core ends a round. Pick one of three new perks to keep for the rest of the run. Return to the orange landing zone and survive the final lockdown.</p><p>Each recovery pulls more infected crew to the surface. Listen for dragging boots, a Raker’s screech and the Bellwether’s low call. Leave the red ring before the shock hits. At evacuation, destroy the marked host before the shuttle can land.</p><p>Use Test Fire in the Armory to compare all six weapons. Deploy with your selection and switch at any time. Wave pushes threats away and interrupts attacks.</p><p>Move with WASD, aim with the mouse or arrow keys, hold click or Space to fire. Shift sprints, right click zooms, 1–6 select weapons, Q triggers wave, I inspects your gear. F toggles the chest light, H hides the combat display and Esc pauses. Use Settings to steady the camera.</p><p>Touch the left side to move. Drag the right side or Fire to look. On a controller use both sticks, RT, LT, Y, A and Start. X inspects your gear.</p>',
    [
      ['Browse perks', () => openBank(0, true)],
      ['Back', () => {}],
    ],
  )
function menu() {
  state = 'menu'
  $('bench').hidden = true
  $('hud').hidden = true
  $('menu').hidden = false
  release()
}
function play() {
  state = 'play'
  creatures?.setActive(!muted)
  fx?.setActive(!muted)
  $('menu').hidden = true
  $('hud').hidden = false
  audio?.resume()
  if (!touch) canvas.requestPointerLock?.()?.catch(() => {})
}
function pause() {
  state = 'pause'
  panel(
    'Paused',
    '<p>' +
      count +
      ' / 3 cores recovered &nbsp; · &nbsp; ' +
      score +
      ' points</p><p>Round ' +
      (count + 1) +
      ' of 4 · ' +
      perkReadout() +
      '</p><p>' +
      (touch
        ? 'Drag to look · Swap cycles weapons'
        : 'WASD move · Click fire · Q wave · 1–6 mode') +
      '</p>',
    [
      ['Resume', play],
      ['Settings', settings],
      ['End run', menu],
    ],
  )
}
$('pause').onclick = pause
function end(win) {
  state = 'end'
  if (win) score += floor(2000 + (300 - time) * 10)
  if (score > best) {
    best = score
    try {
      localStorage.frostBest = best
    } catch {}
    record()
  }
  tone(win ? 300 : 180, win ? 1200 : 32, 1, 0.15)
  panel(
    win ? 'Extracted' : time >= 300 ? 'Storm arrived' : 'Signal lost',
    '<p>' +
      score +
      ' points · ' +
      kills +
      ' hostiles down</p><p>' +
      count +
      ' cores recovered in ' +
      floor(time) +
      ' seconds</p>',
    [
      ['Deploy again', start],
      ['Main menu', menu],
    ],
  )
}
function start(show = false) {
  try {
    audio ??= new AudioContext()
    audio.resume?.()
    if (typeof createCreatures === 'function')
      creatures ??= createCreatures(audio)
    fx ??= createSound(audio)
  } catch {}
  stride =
    turn =
    tilt =
    rawX =
    rawY =
    bank =
    inspect =
    swap =
    previous =
    vx =
    vz =
    walkTime =
    lastStep =
    impulse =
    slide =
      0
  sprint = false
  eyeY = 1.38
  focus = null
  let seed = 16913,
    random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  p = { x: 0, z: 0, a: 0, pitch: 0, hp: 100, max: 100 }
  cores = [
    [0, 19, 'RIDGE'],
    [-22, 37, 'VAULT'],
    [21, 40, 'ARRAY'],
    [0, 0, 'EVAC'],
  ].map(([x, z, name], i) => ({
    x,
    z,
    name,
    t: 0,
    r: 0.82,
    duration: i === 3 ? 22 : 16,
    id: i,
  }))
  enemies = []
  testing = false
  creatures?.setActive(false)
  pendingFire = killFlash = volley = fireIndex = 0
  shotAge = 99
  discharges.length = 0
  objects = []
  time =
    score =
    kills =
    count =
    serial =
    mode =
    heat =
    kick =
    cd =
    wave =
    pulse =
    hurt =
    hit =
    velocity =
    bob =
    exitTime =
    zoom =
      0
  mode = chosen
  locked = false
  boost = { power: 1, cool: 1, perks: [], since: -10 }
  for (let i = 0; i < 64; i++) {
    let a = i * 2.4,
      r = 40 + random() * 20
    objects.push({
      x: sin(a) * r,
      z: 21 + cos(a) * r,
      h: i % 19 === 0 ? 10 : i % 13 === 0 ? 5 : 2 + random() * 6,
      s: i % 19 === 0 ? 1 : i % 13 === 0 ? 0 : 2,
    })
  }
  for (let [x, z, h, s] of [
    [-17, 22, 7, 0],
    [15, 25, 11, 1],
    [25, 14, 5, 0],
    [-11, 47, 5, 2],
    [7, 54, 7, 0],
    [-31, 11, 9, 1],
    [-24, 0, 6, 0],
    [12, -12, 6, 0],
  ])
    objects.push({ x, z, h, s, r: h * (s ? 0.21 : 0.84) })
  for (let i = 0; i < 150; i++) {
    let x = random() * 72 - 36,
      z = random() * 70 - 14,
      h = 0.08 + random() ** 4 * 1.6
    if (cores.every((o) => hypot(o.x - x, o.z - z) > 7) && abs(x) > 3)
      objects.push({ x, z, h, s: 2, r: h > 0.78 ? h * 0.6 : 0 })
  }
  objects = objects.filter(
    (o) =>
      o.s !== 2 ||
      !vents.some((v) => hypot(v.x - o.x, v.z - o.z) < v.r + 1.1 + (o.r || 0)),
  )
  solids = objects.filter((o) => o.r)
  for (const [x, z] of [
    [-5.2, 2.45],
    [5.69, 2.89],
    [-5.41, 7.81],
    [5.48, 8.24],
  ])
    solids.push({ x, z, r: 0.59, h: 4.5, column: true, s: 7 })
  mount = {
    pitch: 0,
    yaw: 0,
    heave: 0,
    lean: 0,
    step: 0,
    low: 1,
    steady: 0,
    sway: 0,
  }

  director = {
    approach: new Set(),
    linked: new Set(),
    queue: [],
    line: '',
    until: 0,
    boss: null,
    echoes: [],
    danger: 0,
    first: false,
    stage: 0,
    pending: false,
    nextPressure: 28,
    patrol: 0,
    ports: vents.map((v) => ({
      ...v,
      open: 0,
      steam: 0,
      start: Infinity,
      lead: 1.5,
      close: -Infinity,
      booked: 0,
    })),
  }
  if (show !== true) {
    say('DISPATCH', 'Relay power is down. Follow the cable.', 4.3)
  }
  if (engine && !render3D) {
    try {
      render3D = engine({
        canvas: glCanvas,
        gl,
        art,
        tex,
        objects,
        cores,
        device: touch,
      })
    } catch (e) {
      console.error(e)
      fallback()
    }
  }
  if (show === true) {
    state = 'bench'
    $('menu').hidden = true
    $('bench').hidden = false
    enemies = []
    p.a = -0.84
    p.pitch = -0.08
    fx?.setActive(!muted)
    choose(chosen)
  } else {
    $('bench').hidden = true
    play()
    fx?.radio?.(0)
  }
}
async function choose(n, trial = testing) {
  testing = trial
  $('bench').setAttribute?.('data-test', String(testing))
  $('testfire').textContent = testing ? 'Fire again' : 'Test fire'
  p.a = testing ? 0 : -0.84
  p.pitch = testing ? 0 : -0.08
  mount.low = 0
  director.echoes.length = discharges.length = 0
  kick = impulse = heat = hit = killFlash = 0
  shotAge = 99
  locked = false
  volley = testing ? [8, 2, 1, 3, 1, 2][n] : 0
  cd = mode === n ? 0.145 : 0.37
  for (const target of trialTargets) target.last = -10
  const old = mode
  mode = chosen = n
  previous = old
  swap = old === n ? 0 : 0.34
  readyModel = false
  reveal = 0
  inspect = 0
  $('model').textContent = modes[n]
  $('trait').textContent = [
    'Sustained ion stream',
    'Wide close-range burst',
    'Piercing violet beam',
    'Arcs between nearby hosts',
    'Solar blast with a delayed shock front',
    'Drains infected tissue to repair your suit',
  ][n]
  $('code').textContent = [
    'IC–07   /   POLAR',
    'SH–22   /   CINDER',
    'PV–03   /   UMBRA',
    'HX–04   /   VERDANT',
    'SD–12   /   SOLAR',
    'RQ–09   /   ECHO',
  ][n]
  $('bench').style?.setProperty?.('--tone', colors[n])
  for (let i = 0; i < 6; i++)
    $('pick' + i).setAttribute?.('aria-pressed', String(i === n))
  if (!testing || old !== n) fx?.swap(n)
  if (!render3D && !testing) {
    try {
      await loadArt('inspect' + n)
    } catch {
      return
    }
  }
  if (state === 'bench' && n === mode) readyModel = true
}
function showroom(dt) {
  dtFrame = dt
  time += dt
  swap = max(0, swap - dt)
  if (testing) {
    advanceFeedback(dt)
    heat = max(0, heat - 0.21 * dt)
    if (volley && !swap && cd <= 0) {
      shoot()
      volley--
    }
    advanceEchoes(dt)
    scene()
    return
  }
  if (readyModel && !swap) {
    if (reveal < 0.8 && reveal + dt >= 0.8) fx?.inspect?.(mode)
    reveal += dt
  }
  inspect = clamp(
    reveal < 1
      ? reveal * 0.47
      : reveal < 2.4
        ? 0.47 + 0.042 * (reveal - 1)
        : 0.529 + (reveal - 2.4) * 0.471,
    0,
    1,
  )
  if (reveal > 3.45) inspect = 0
  if (reveal > 4.25) reveal = 0
  scene()
}
$('armory').onclick = () => start(true)
$('take').onclick = () => start()
$('back').onclick = menu
$('replay').onclick = () => choose(mode, false)
$('testfire').onclick = () => choose(mode, true)
for (let i = 0; i < 6; i++) $('pick' + i).onclick = () => choose(i)

let solids = []
$('start').onclick = start
let director,
  mount,
  stabilized = matchMedia('(prefers-reduced-motion:reduce)').matches,
  lamp = true
function say(source, text, duration = 3.7) {
  director.line = text
  director.source = source
  director.until = time + duration
}
// Fixed maintenance shafts. Each seal can open only when the previous climber has cleared it.
const vents = [
  [-3.5, 14],
  [4.8, 24],
  [-7.8, 25],
  [9, 14],
  [1, 29],
  [-29, 42],
  [-17, 32],
  [-30, 29],
  [-15, 45],
  [-25, 49],
  [16, 49],
  [29, 36],
  [12, 37],
  [27, 48],
  [22, 30],
  [-9, -4],
  [8.5, -5],
  [-10, 5],
  [9.5, 6],
  [0, 11.3],
].map(([x, z], id) => ({
  x,
  z,
  id,
  r: [4, 5, 8, 10, 12, 15, 19].includes(id) ? 1.55 : 1.15,
}))
const sites = [
  {
    name: 'RIDGE',
    ports: [1, 2, 3, 0, 4],
    line: 'The drill came up empty. Then it started knocking.',
  },
  {
    name: 'VAULT',
    ports: [5, 6, 7, 8, 9],
    line: 'We cut the lift cables. They kept climbing.',
  },
  {
    name: 'ARRAY',
    ports: [10, 11, 12, 13, 14],
    line: 'One pulse from the array. Every suit answered.',
  },
  {
    name: 'EVAC',
    ports: [19, 15, 18, 17, 16],
    line: 'Something is following the signal home.',
  },
]
// Times relative to starting the recovery. Quiet first contact, flanking pairs,
// mixed groups, then a boss and a full lockdown. The order of sites is up to you.
const waves = [
  [
    [3.6, 0, 1],
    [7.9, 0, 2],
    [11.2, 1, 0],
  ],
  [
    [0, 0, 0],
    [2.1, 1, 3],
    [4.8, 0, 1],
    [7.3, 1, 2],
    [10, 0, 4],
    [12.5, 1, 0],
  ],
  [
    [0, 2, 0],
    [1.8, 0, 1],
    [2.9, 1, 2],
    [5.7, 1, 4],
    [6.8, 0, 3],
    [9, 2, 0],
    [10.7, 1, 1],
    [13, 0, 2],
    [14.6, 1, 3],
  ],
  [
    [0, 2, 0, true],
    [1, 0, 2],
    [2.8, 1, 3],
    [4.3, 0, 4],
    [5.4, 2, 1],
    [7.7, 1, 2],
    [9, 1, 3],
    [10.4, 0, 4],
    [12, 1, 0],
    [13, 0, 1],
    [14.3, 1, 2],
    [15.5, 1, 3],
  ],
]
const smooth = (n) => {
  n = clamp(n, 0, 1)
  return n * n * (3 - 2 * n)
}
function schedule(
  delay,
  kind,
  port,
  boss = false,
  first = false,
  difficulty = count,
) {
  let shaft = director.ports[port]
  const due = max(time + delay, shaft.booked),
    lead = first ? 2.6 : boss ? 2.05 : 1.45,
    duration = first
      ? 5.7
      : boss
        ? 4.6
        : [3.7, 2.75, 2.27, 1.84][difficulty] + (kind === 2 ? 1 : 0)
  const job = { due, kind, port, boss, first, lead, duration }
  director.queue.push(job)
  shaft.booked = due + lead + duration + 1.15
  if (boss) director.pending = true
}
function advanceEchoes(dt) {
  const D = director
  for (const a of D.echoes) {
    a.age += dt
    if (a.aftershock && !a.fired && a.age >= 0.095) detonatePerk(a)
    if (a.burst && a.age >= 0.26) {
      for (const e of enemies)
        if (
          e.hp > 0 &&
          e.depth < 0.32 &&
          hypot(e.x - a.x, e.z - a.z) < a.size
        ) {
          damage(e, boost.power * 4)
          e.knock = 6
        }
      a.burst = false
      if (testing) for (const t of trialTargets) t.last = time
      fx?.burst?.(4, distance(a), sin(bearing(a)))
    }
  }
  D.echoes = D.echoes.filter((a) => a.age < a.life)
}
function direct(dt) {
  const D = director
  const nearest = cores.slice(0, 3).sort((a, b) => distance(a) - distance(b))[0]
  // Even a sprint straight to a relay cannot skip the silent opening.
  if (!D.first && time >= 10) {
    D.first = true
    const options = sites[nearest.id].ports.map((i) => D.ports[i])
    const score = (h) =>
      abs(bearing(h)) * 11 + abs(distance(h) - 9) + (distance(h) < 4 ? 60 : 0)
    const port =
      distance(nearest) > 15 && distance(cores[3]) < 5
        ? 0
        : options.sort((a, b) => score(a) - score(b))[0].id
    D.firstPort = port
    schedule(0, 0, port, false, true)
    say('DISPATCH', 'That hatch was welded shut.', 3)
  }
  for (let core of cores) {
    if (core.id === 3 ? count < 3 : core.t >= core.duration) continue
    const d = distance(core),
      script = sites[core.id]
    if (d < 13 && !D.approach.has(core.id)) {
      D.approach.add(core.id)
      if (count > 0 || time > 18) {
        if (count > 0) {
          schedule(0.6, count === 1 ? 0 : 1, script.ports[4])
          if (count === 2) schedule(1.9, 0, script.ports[3])
        }
        say(script.name + ' / LOG', script.line)
        fx?.radio?.(core.id)
      }
    }
    if (d < 5 && !D.linked.has(core.id) && time >= 13) {
      // Abandoning a relay keeps its progress, but cannot reset the next wave.
      const stage = D.linked.size
      D.linked.add(core.id)
      if (core.id === 3)
        say('DISPATCH', 'Silence the Bellwether. We can’t land.', 4.5)
      core.duration = [16, 18, 20, 22][stage]
      for (const [delay, kind, idx, boss] of waves[stage]) {
        let port = script.ports[idx]
        if (!count && port === D.firstPort)
          port = script.ports[4] === port ? script.ports[3] : script.ports[4]
        schedule(delay, kind, port, boss, false, stage)
      }
    }
  }
  // Once the first seal has failed, waiting outside a relay is no longer safe.
  // Adjacent access points fail in a repeatable order, with shorter gaps over time.
  if (time >= D.nextPressure) {
    const relay =
      count === 3
        ? cores[3]
        : cores
            .slice(0, 3)
            .filter((c) => c.t < c.duration)
            .sort((a, b) => distance(a) - distance(b))[0]
    const distanceToRelay = distance(relay)
    if (distanceToRelay > 5.1) {
      const zone = distance(cores[3]) + 3 < distanceToRelay ? 3 : relay.id
      const pool = sites[zone].ports
      const pass = D.patrol++
      const difficulty = min(3, max(count, floor((time - 27) / 30)))
      const sequence = [[0], [0, 1], [1, 0], [1, 1, 2]][difficulty]
      for (let j = 0; j < sequence.length; j++) {
        let slot = pool[(pass * 2 + j + 2) % 5]
        if (zone === 3 && slot === 19) slot = 18
        if (D.ports[slot].booked <= time) schedule(j * 1.95, sequence[j], slot)
      }
      D.nextPressure = time + [14, 12, 11, 9][difficulty]
    } else D.nextPressure = time + 11
  }
  for (const v of D.ports) {
    v.open = smooth(
      min((time - v.start - 0.35) / (v.lead - 0.35), (v.close - time) / 0.9),
    )
    v.warn = time >= v.start && time < v.close
    v.steam = clamp(1 - abs(time - v.start - v.lead) / 1.7, 0, 1)
  }
  for (const job of D.queue) {
    if (job.due > time || job.sent) continue
    const v = D.ports[job.port]
    if (!job.begun) {
      if (time < v.close + 0.18 || (!job.boss && distance(v) < 1.8)) continue
      if (
        !job.boss &&
        enemies.filter((e) => e.hp > 0).length +
          D.queue.filter((q) => q.begun && !q.sent).length >=
          10
      )
        continue
      job.begun = true
      v.start = time
      v.lead = job.lead
      v.close = time + job.lead + job.duration + 1.13
      fx?.hatch?.(job.kind, distance(v), sin(bearing(v)))
    }
    if (time < v.start + job.lead) continue
    job.sent = true
    const e = enemy(v.x, v.z, job.kind)
    e.climb = 0
    e.depth = 1.2
    e.emerge = 1
    e.rise = job.duration
    e.first = job.first
    e.gate = v
    if (job.boss) {
      e.boss = true
      e.h = 3.85
      e.hp = e.max = 58
      D.boss = e
      D.pending = false
    }
  }
  D.queue = D.queue.filter((a) => !a.sent)
  advanceEchoes(dt)
  let near = 0
  for (const e of enemies)
    if (e.hp > 0)
      near = max(
        near,
        clamp(1 - distance(e) / 15, 0, 1) * smooth(e.climb * 1.7),
      )
  D.danger += (near - D.danger) * (1 - Math.exp(-dt * 3))
  D.stage = D.first ? count + 1 : 0
  fx?.status?.(clamp(p.hp / p.max, 0, 1), D.danger)
  fx?.tension?.(D.stage, time, velocity)
}
function enemy(x, z, s) {
  // Hosts retain the health they had on entry. A perk pick never heals a wounded host.
  const hp = [
    [4, 4, 16],
    [4, 4, 16],
    [5, 4, 17],
    [5, 5, 18],
  ][min(count, 3)][s]
  enemies.push({
    x,
    z,
    h: [2.25, 1.7, 3.2][s],
    s: s + 4,
    hp,
    max: hp,
    step: (serial++ * 2.39) % (PI * 2),
    sid: serial,
    age: 0,
    emerge: 0,
    climb: 1,
    depth: 0,
    sleep: 0,
    attackProgress: 0,
    strike: [0.92, 0.73, 1.74][s],
    idle: 1,
    frozen: 0,
    boss: false,
    flash: 0,
    delay: 0,
    swipe: 0,
    dead: 0,
    windup: 0,
    heading: Math.atan2(p.x - x, p.z - z),
    speed: 0,
    knock: 0,
  })
  return enemies[enemies.length - 1]
}
function distance(o) {
  return hypot(o.x - p.x, o.z - p.z)
}
function bearing(o) {
  return wrap(Math.atan2(o.x - p.x, o.z - p.z) - p.a)
}
function move(o, x, z) {
  o.x += x
  o.z += z
  for (let b of [...solids, ...cores.slice(0, 3)]) {
    if (b.t >= b.duration) continue
    let dx = o.x - b.x,
      dz = o.z - b.z,
      d = hypot(dx, dz),
      r = (b.r ?? 0.82) + 0.45
    if (d < r && d) {
      o.x += dx * (r / d - 1)
      o.z += dz * (r / d - 1)
    }
  }
}
function cycle(n) {
  if (swap > 0.12) return
  previous = mode
  mode = n ?? (mode + 1) % 6
  if (mode === previous) return
  inspect = 0
  swap = 0.34
  kick = pendingFire = 0
  shotAge = 99
  fx?.swap(mode)
}
function examine() {
  if (swap <= 0 && !locked && !inspect) {
    if (render3D || art['inspect' + mode]?.complete) {
      inspect = 0.001
      return
    }
    const current = mode
    loadArt('inspect' + mode).then(() => {
      if (mode === current && !locked && state === 'play') inspect = 0.001
    })
  }
}

function damage(e, n) {
  if (e.hp <= 0) return
  e.hp -= n * (boost.titan && e.s === 6 ? 1.6 : 1)
  e.flash = 0.15
  hit = 0.17
  const pan = sin(bearing(e)),
    d = distance(e)
  creatures?.event(e.hp <= 0 ? 'die' : 'wound', e.s - 4, d, pan, e)
  fx?.confirm?.(mode, e.hp <= 0, pan, d)
  if (e.hp <= 0) {
    e.dead = 0.001
    killFlash = 0.24
    score += e.boss ? 1450 : e.s === 6 ? 450 : 100
    if (e.boss) say('DISPATCH', 'Signal clear. Stay on the pad.')
    kills++
    p.hp = min(p.max, p.hp + (boost.reclaim ? 10 : 2))
    onHostDown(e)
    tone(120, 25, 0.35, 0.11, 'triangle')
  }
}
function shock() {
  if (wave > 0) return
  wave = boost.banshee ? 5 : 10
  pulse = 0.65
  inspect = 0
  fx?.wave()
  for (let e of enemies) {
    let d = distance(e)
    if (d < 12 && e.depth < 0.25) {
      if (e.hp > 0) damage(e, boost.banshee ? 8 : 4)
      e.knock = e.s === 6 ? 9 : 21
      e.windup = e.swipe = e.attackProgress = 0
      e.delay = 1.2
    }
  }
}
function shoot() {
  shotAge = pendingFire = 0
  fireIndex++
  kick = 1
  cd = [0.115, 0.61, 0.86, 0.27, 0.94, 0.48][mode]
  heat += [0.067, 0.24, 0.33, 0.136, 0.375, 0.21][mode] * (boost.sink ? 0.7 : 1)
  locked = heat >= 1
  if (locked) fx?.vent()
  inspect = 0
  fx?.shot(mode)
  impulse = [0.006, 0.023, 0.013, 0.01, 0.031, 0.018][mode]
  let victims = enemies
    .filter((e) => {
      let d = distance(e),
        angle = abs(bearing(e))
      return (
        e.hp > 0 &&
        e.depth < 0.38 &&
        angle <
          Math.atan2(e.h * 0.27, d) +
            (mode === 1 ? 0.21 : touch ? 0.095 : 0.028) &&
        abs((eyeY - e.h * 0.56) / max(0.5, d) - p.pitch) <
          (e.h * 0.54) / d + 0.14 &&
        !solids.some(
          (b) =>
            b.h > 1.6 &&
            distance(b) < d - b.r &&
            abs(wrap(bearing(b) - bearing(e))) <
              Math.atan2(b.r * 0.84, distance(b)),
        )
      )
    })
    .sort((a, b) => distance(a) - distance(b))
  const selected = testing
    ? trialSelection()
    : victims.slice(0, [1, 7, 4, 1, 1, 1][mode])
  if (mode === 3 && selected.length) {
    while (selected.length < 4) {
      const last = selected[selected.length - 1]
      let next = null,
        d = 7.5
      for (let e of enemies)
        if (e.hp > 0 && e.depth < 0.38 && !selected.includes(e)) {
          let sep = hypot(last.x - e.x, last.z - e.z)
          if (sep < d) {
            next = e
            d = sep
          }
        }
      if (!next) break
      selected.push(next)
    }
  }
  const shot = discharge(selected)
  if (mode === 4) {
    const o = selected[0] || shot.points[0]
    director.echoes.push({
      x: o.x,
      z: o.z,
      age: 0,
      size: 5,
      col: colors[4],
      life: 0.76,
      burst: true,
      solar: true,
    })
  }
  if (testing) {
    for (const node of selected) node.last = time
    fx?.confirm?.(mode, false, 0, 7)
    return
  }
  for (let e of selected) {
    if (mode === 5) p.hp = min(p.max, p.hp + 5)
    if (mode === 3) e.frozen = 0.58
    if (boost.rime) e.chilled = time + 1.5
    damage(e, boost.power * [1, distance(e) < 13 ? 5 : 2, 7, 2, 6, 3.7][mode])
  }
}
function upgrade() {
  state = 'upgrade'
  score += 600
  p.hp = p.max
  wave = heat = cd = 0
  locked = false
  release()
  tone(320, 1280, 0.55)
  openBank(count - 1)
}
function look(x, y) {
  rawX += x
  rawY += y
  p.a = wrap(p.a + x * sensitivity * (1 - zoom * 0.4))
  p.pitch = clamp(p.pitch + y * sensitivity, -0.36, 0.39)
}
function action(k) {
  if (state !== 'play') return
  if (k === 'KeyQ') shock()
  if (k === 'KeyF') lamp = !lamp
  if (k === 'KeyH') clean = !clean
  if (/^Digit[1-6]$/.test(k)) cycle(+k[5] - 1)
  if (k === 'KeyE') cycle()
  if (k === 'KeyI') examine()
  if (k === 'Escape' || k === 'KeyP') pause()
}
onkeydown = (e) => {
  if (state === 'bench') {
    if (e.code === 'Escape') menu()
    if (e.code === 'KeyI') choose(mode, false)
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) choose(mode, true)
    }
    if (/^Digit[1-6]$/.test(e.code)) choose(+e.code[5] - 1)
  }
  if (state === 'upgrade' && !e.repeat) {
    if (/^Digit[123]$/.test(e.code)) {
      e.preventDefault()
      loadPerk(Number(e.code[5]) - 1)
      return
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault()
      const buttons = [...dialog.querySelectorAll('button')]
      buttons[
        (buttons.indexOf(document.activeElement) +
          (['ArrowLeft', 'ArrowUp'].includes(e.code) ? 2 : 1)) %
          3
      ].focus()
    }
    return
  }
  if (state === 'play') {
    if (e.code === 'Space' && !e.repeat) pendingFire = 0.14
    keys[e.code] = 1
    if (!e.repeat) action(e.code)
    e.preventDefault()
  }
}
onkeyup = (e) => (keys[e.code] = 0)
onblur = () => {
  if (state === 'play') pause()
  if (state === 'bench') fx?.setActive(false)
}
if (typeof window !== 'undefined')
  window.addEventListener('focus', () => {
    if (state === 'bench') fx?.setActive(!muted)
  })
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && state === 'play' && !touch) pause()
}
oncontextmenu = (e) => e.preventDefault()
let fingers = {}
onpointerdown = (e) => {
  if (state !== 'play') return
  if (e.target.closest('#aim')) {
    aim = !aim
    $('aim').setAttribute('aria-pressed', String(aim))
    return
  }
  if (e.target === $('blast')) return shock()
  if (e.target === $('swap')) return cycle()
  if (e.target.closest('#inspect')) {
    aim = false
    $('aim').setAttribute('aria-pressed', 'false')
    return examine()
  }
  if (e.target.closest('button') && e.target !== $('fire')) return
  if (e.pointerType === 'mouse') {
    if (!document.pointerLockElement)
      canvas.requestPointerLock?.()?.catch(() => {})
    if (e.button === 0) {
      fire = true
      pendingFire = 0.14
    }
    if (e.button === 2) aim = true
    return
  }
  let shooting = e.target === $('fire')
  if (shooting) {
    fire = true
    pendingFire = 0.14
  }
  fingers[e.pointerId] = {
    x: e.clientX,
    y: e.clientY,
    shooting,
    left: !shooting && e.clientX < innerWidth * 0.45,
  }
}
onpointermove = (e) => {
  if (state !== 'play') return
  if (e.pointerType === 'mouse') {
    if (document.pointerLockElement || e.buttons)
      look(e.movementX * 0.0024, e.movementY * 0.0024)
    return
  }
  let q = fingers[e.pointerId]
  if (!q) return
  let x = e.clientX - q.x,
    y = e.clientY - q.y
  if (q.left) {
    let d = max(42, hypot(x, y))
    jx = x / d
    jz = -y / d
    $('nub').style.transform = 'translate(' + jx * 32 + 'px,' + -jz * 32 + 'px)'
  } else {
    look(x * 0.005, y * 0.004)
    q.x = e.clientX
    q.y = e.clientY
  }
}
onpointerup = onpointercancel = (e) => {
  let q = fingers[e.pointerId]
  if (q?.left) {
    jx = jz = 0
    $('nub').style.transform = ''
  }
  if (q?.shooting || (e.pointerType === 'mouse' && e.button === 0 && !q))
    fire = false
  if (e.button === 2) aim = false
  delete fingers[e.pointerId]
}
function pad() {
  let g
  try {
    g = navigator.getGamepads?.()?.[0]
  } catch {
    return []
  }
  if (!g) return []
  let b = g.buttons.map((x) => x.pressed),
    tap = (i) => b[i] && !gamepadLast[i]
  gamepadLastCopy()
  function gamepadLastCopy() {
    if (state === 'bench') {
      if (tap(1)) menu()
      else if (tap(0)) start()
      else if (tap(2)) choose(mode, false)
      else if (tap(7)) choose(mode, true)
      else if (tap(15) || tap(14)) choose((mode + (tap(15) ? 1 : 5)) % 6)
    } else if (tap(9) && state === 'play') pause()
    else if (state === 'play') {
      if (tap(3)) cycle()
      if (tap(2)) examine()
      if (tap(0)) shock()
    } else if (tap(0) || tap(9)) {
      if (dialog.open)
        (
          dialog.querySelector('button:focus') || dialog.querySelector('button')
        ).click()
      else $('start').click()
    } else if (dialog.open && (tap(12) || tap(13) || tap(14) || tap(15))) {
      let a = [...dialog.querySelectorAll('button')]
      a[
        (a.indexOf(document.activeElement) +
          (tap(12) || tap(14) ? -1 : 1) +
          a.length) %
          a.length
      ].focus()
    }
    gamepadLast = b
  }
  return [...g.axes.map((x) => (abs(x) > 0.16 ? x : 0)), b[7], b[6]]
}

function update(dt, g) {
  time += dt
  let x = jx + (keys.KeyD || 0) - (keys.KeyA || 0) + (g[0] || 0),
    z = jz + (keys.KeyW || 0) - (keys.KeyS || 0) - (g[1] || 0),
    l = hypot(x, z)
  let damp = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt))
  swap = max(0, swap - dt)
  if (inspect > 0) {
    let previousInspect = inspect
    inspect += dt * 0.5
    if (inspect >= 0.42 && previousInspect < 0.42) fx?.inspect?.(mode)
    if (inspect >= 1 || aim || g[5]) inspect = 0
  }
  sprint =
    !!(keys.ShiftLeft || (l > 0.92 && (touch || g.length))) &&
    z > 0.15 &&
    !aim &&
    !g[5] &&
    !fire &&
    !keys.Space &&
    !g[4] &&
    !inspect
  zoom = damp(zoom, (aim || g[5]) && !locked && !swap ? 1 : 0, 14)
  look(
    ((g[2] || 0) + (keys.ArrowRight || 0) - (keys.ArrowLeft || 0)) * dt * 2.5,
    ((g[3] || 0) + (keys.ArrowDown || 0) - (keys.ArrowUp || 0)) * dt * 1.3,
  )
  turn = damp(turn, clamp((rawX / max(0.01, dt)) * 0.29, -1, 1), 15)
  tilt = damp(tilt, clamp((rawY / max(0.01, dt)) * 0.38, -1, 1), 15)
  rawX = rawY = 0
  let speed =
      (((sprint ? 7.6 : 4.55) * (1 - 0.46 * zoom)) / max(1, l)) *
      (z < 0 ? 0.8 : 1),
    x0 = p.x,
    z0 = p.z
  vx = damp(vx, (x * cos(p.a) + z * sin(p.a)) * speed, l ? 11 : 16)
  vz = damp(vz, (z * cos(p.a) - x * sin(p.a)) * speed, l ? 11 : 16)
  move(p, vx * dt, vz * dt)
  p.x = clamp(p.x, -32, 32)
  p.z = clamp(p.z, -10, 52)
  let travelled = hypot(p.x - x0, p.z - z0)
  stride = damp(stride, sprint ? 1.75 : 1.28, 10)
  velocity = damp(velocity, min(1, travelled / max(dt, 0.001) / 4.2), 14)
  bob += (min(travelled, 0.7) * PI) / max(1.28, stride)
  if (floor(bob / PI) > lastStep) {
    lastStep = floor(bob / PI)
    fx?.step(sprint)
    mount.step = sprint ? 1 : 0.55
  }
  // A shoulder strap transmits a very short heel impact, followed by a much
  // slower torso roll and breathing cycle. The aim itself stays responsive.
  mount.step *= Math.exp(-dt * 16)
  mount.steady = damp(mount.steady, stabilized ? 1 : 0, 10)
  const travel = velocity * (sprint ? 1.27 : 1),
    drift = (1 - zoom * 0.78) * (1 - mount.steady * 0.89),
    strideSin = sin(bob - 0.39),
    heel = cos(2 * bob - 0.81),
    breath = sin(time * 1.93 + sin(time * 0.51) * 0.24),
    floorKick = mount.step,
    hitKick = hurt > 0 ? sin((0.55 - hurt) * 37) * hurt : 0
  eyeY =
    1.375 +
    drift *
      (0.009 * breath +
        (0.011 * strideSin - 0.026 * heel) * travel -
        0.012 * floorKick)
  mount.sway = damp(
    mount.sway,
    (0.043 * strideSin * travel + 0.034 * x) * drift,
    13,
  )
  mount.pitch = damp(
    mount.pitch,
    drift *
      (0.004 * breath +
        0.01 * heel * travel +
        0.018 * floorKick +
        0.009 * tilt +
        0.031 * hitKick +
        0.004 * sin(time * 7.1) * velocity) +
      (sprint ? 0.042 : 0.008) * (1 - zoom),
    19,
  )
  mount.yaw = damp(
    mount.yaw,
    drift *
      (0.009 * sin(bob + 0.51) * travel -
        0.013 * turn +
        0.0022 * cos(time * 1.8)),
    12,
  )
  const ready =
    pendingFire ||
    fire ||
    keys.Space ||
    g[4] ||
    aim ||
    g[5] ||
    inspect > 0 ||
    kick > 0.01
  if (ready) mount.engaged = 1.6
  mount.engaged = max(0, (mount.engaged || 0) - dt)
  const low =
    ready || mount.engaged > 0
      ? 0
      : sprint
        ? 1
        : clamp((0.71 - director.danger) * 1.45, 0, 1)
  mount.low = damp(mount.low, low, low < mount.low ? 18 : 3.6)
  bank = damp(
    bank,
    drift *
      (-x * 0.042 -
        turn * 0.043 +
        0.017 * sin(bob - 0.83) * travel +
        0.003 * breath +
        0.044 * hitKick),
    11,
  )
  impulse = damp(impulse, 0, 12)
  wave = max(0, wave - dt)
  pulse = max(0, pulse - dt)
  hurt = max(0, hurt - dt)
  advanceFeedback(dt)
  if (locked || !(fire || keys.Space || g[4]) || cd < -0.06)
    heat = max(0, heat - dt * 0.43 * boost.cool)
  if (locked && heat < 0.1) {
    locked = false
    tone(410, 870)
  }
  if (
    (pendingFire || fire || keys.Space || g[4]) &&
    cd <= 0 &&
    !locked &&
    swap <= 0.05
  ) {
    // Carry only the fraction of this frame that passed the cooldown.
    // Sustained volleys keep their tempo on slower screens without banking shots.
    const spill = cd + dt > 0 ? cd : 0
    shoot()
    cd += spill
  }
  pendingFire = max(0, pendingFire - dt)
  direct(dt)
  for (let e of enemies) {
    e.flash -= dt
    e.delay -= dt
    if (e.hp <= 0) {
      e.dead += dt
      continue
    }
    let d = distance(e),
      kind = e.s - 4,
      a = Math.atan2(p.x - e.x, p.z - e.z)
    let oldX = e.x,
      oldZ = e.z,
      target = kind === 2 ? 3.95 : kind === 1 ? 2.85 : 1.78
    e.age += dt
    if (e.climb < 1) {
      const prior = e.climb
      e.climb = min(1, e.climb + dt / e.rise)
      const t = e.climb
      e.depth = 1.2 * (1 - min(t / 0.74, 1)) ** 1.48
      e.emerge = 1 - smooth((t - 0.44) / 0.56)
      if (t < 0.14 || t > 0.8)
        e.heading = wrap(
          e.heading + clamp(wrap(a - e.heading), -0.55 * dt, 0.55 * dt),
        )
      if (
        prior < 0.34 &&
        t >= 0.34 &&
        !creatures?.event('emerge', kind, d, sin(bearing(e)), e)
      )
        fx?.alert?.(kind, d, sin(bearing(e)))
      if (prior < 0.64 && t >= 0.64) fx?.foe?.(d, sin(bearing(e)), kind)
      if (e.first && prior < 0.72 && t >= 0.72)
        say('SUIT 09', 'Help me out.', 2.3)
      continue
    }
    e.frozen = max(0, e.frozen - dt)
    if (e.knock > 0.3) {
      move(e, -sin(a) * dt * e.knock, -cos(a) * dt * e.knock)
      e.knock *= Math.exp(-5 * dt)
      continue
    }
    let pace = [1.33, 3.7, 1.18][kind] + count * 0.13
    // Hollow pauses, then presses in. Rakers hook around the side before a committed pounce.
    if (kind === 0) {
      pace *= 0.92 + 0.22 * sin(e.step)
      if (
        d > 4.8 &&
        d < 9 &&
        abs(bearing(e)) < 0.14 &&
        e.age > 2 &&
        (e.age + e.sid) % 5.6 < 1.55
      )
        pace = 0
      if (d < 4.4) pace *= 1.62
    }
    if (kind === 1 && d > 4 && !e.windup)
      a += (e.sid % 2 ? 1 : -1) * min(0.93, (d - 4) * 0.23)
    if (e.frozen > 0) pace *= 0.38
    else if (e.chilled > time) pace *= 0.5
    if (e.windup > 0) {
      const before = e.attackProgress
      e.windup = max(0, e.windup - dt)
      e.attackProgress = 1 - e.windup / e.strike
      const t = e.attackProgress
      e.swipe = sin(t * PI)
      if (kind === 1 && t > 0.26 && t < 0.68 && d > 1.76) {
        const jump = min(d - 1.76, dt * 7.7 * sin((PI * (t - 0.26)) / 0.42))
        move(e, sin(e.heading) * jump, cos(e.heading) * jump)
      }
      if (before < 0.57 && t >= 0.57) {
        if (kind === 2) {
          director.echoes.push({
            x: e.x,
            z: e.z,
            age: 0,
            size: 5,
            col: '#ff3638',
            life: 0.55,
          })
          fx?.impact()
        }
        if (distance(e) < [2.46, 2.12, 5][kind]) {
          hurt = 0.55
          injure([12, 14, 29][kind])
          fx?.impact()
        }
      }
    } else {
      e.attackProgress = 0
      if (d < target + 0.22 && e.delay <= 0 && e.frozen <= 0) {
        e.windup = e.strike
        e.delay = e.strike + [0.65, 0.75, 1.3][kind]
        if (!creatures?.event('attack', kind, d, sin(bearing(e)), e))
          fx?.attack?.(kind, d, sin(bearing(e)))
      }
    }
    let block = [
      ...solids,
      ...cores.slice(0, 3).filter((o) => o.t < o.duration),
    ].find(
      (b) =>
        hypot(e.x - b.x, e.z - b.z) < b.r + 1.3 &&
        cos(a - Math.atan2(b.x - e.x, b.z - e.z)) > 0.35,
    )
    if (block) {
      let da = wrap(a - Math.atan2(block.x - e.x, block.z - e.z))
      a += (da > 0 ? 1 : -1) * (1.5 - abs(da))
    }
    if (!e.windup || e.attackProgress < 0.24)
      e.heading = wrap(
        e.heading + wrap(a - e.heading) * min(1, dt * [5, 9, 3][kind]),
      )
    e.idle = damp(e.idle, d <= target || e.windup || pace === 0 ? 1 : 0, 9)
    e.speed = damp(e.speed, d > target && !e.windup ? pace : 0, 10)
    let dx = sin(e.heading) * e.speed,
      dz = cos(e.heading) * e.speed
    for (let other of enemies)
      if (other !== e && other.hp > 0 && other.depth < 0.5) {
        let sep = hypot(other.x - e.x, other.z - e.z)
        if (sep < 1.05 && sep > 0.001) {
          let force = ((1.05 - sep) * 4) / sep
          dx += (e.x - other.x) * force
          dz += (e.z - other.z) * force
        }
      }
    const clearance = kind === 1 ? 1.73 : 1.1
    if (d < clearance) {
      dx -= sin(a) * (clearance - d) * 8
      dz -= cos(a) * (clearance - d) * 8
    }
    move(e, dx * dt, dz * dt)
    let step = e.step
    if (!e.windup)
      e.step +=
        (2 * PI * hypot(e.x - oldX, e.z - oldZ)) /
        ([0.7, 1.22, 0.6][kind] * e.h)
    if (floor(e.step / PI) > floor(step / PI)) fx?.foe(d, sin(bearing(e)), kind)
  }
  enemies = enemies.filter((e) => e.dead < 1.82)
  creatures?.update(
    time,
    dt,
    enemies
      .filter((e) => e.hp > 0 && e.climb >= 0.34)
      .map((e) => ({
        id: e,
        kind: e.s - 4,
        distance: distance(e),
        pan: sin(bearing(e)),
        climb: e.climb,
        attacking: e.windup > 0,
      })),
  )
  if (p.hp <= 0 || time >= 300) return end(false)
  let active = cores.filter((o) =>
    count === 3 ? o.id === 3 : o.id < 3 && o.t < o.duration,
  )
  focus = active.sort((a, b) => distance(a) - distance(b))[0]
  if (distance(focus) < 5 && director.linked.has(focus.id)) {
    focus.t += dt
    if (focus.t >= focus.duration) {
      if (count === 3 && (director.pending || director.boss?.hp > 0)) {
        focus.t = focus.duration
        return
      }
      if (count === 3) return end(true)
      count++
      if (count === 3) say('DISPATCH', 'Head back to the landing pad.', 4)
      upgrade()
    }
  }
}
// Perspective ground texture sampled in world space
const ground = document.createElement('canvas'),
  gc = ground.getContext('2d'),
  N = 512,
  noise = Float32Array.from({ length: N * N }, () => random() - 0.5),
  tex = new Uint8Array(N * N)
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    let v = 0
    for (let s = 1; s <= 64; s *= 2) {
      let a = (x % s) / s,
        b = (y % s) / s,
        k = x - (x % s),
        j = y - (y % s),
        r = (k + s) % N,
        t = (j + s) % N
      v +=
        ((noise[j * N + k] * (1 - a) + noise[j * N + r] * a) * (1 - b) +
          (noise[t * N + k] * (1 - a) + noise[t * N + r] * a) * b) *
        (s < 4 ? 47 : 24)
    }
    tex[y * N + x] = clamp(117 + v, 20, 220)
  }
const shadow = document.createElement('canvas')
shadow.width = shadow.height = 128
const sc = shadow.getContext('2d'),
  sg = sc.createRadialGradient(64, 64, 5, 64, 64, 64)
sg.addColorStop(0, '#030816dc')
sg.addColorStop(0.43, '#03081687')
sg.addColorStop(1, '#03081600')
sc.fillStyle = sg
sc.fillRect(0, 0, 128, 128)
let buf
function terrain() {
  let w = floor(W * 0.43),
    h = floor((H - Y) * 0.43)
  if (h <= 0) return
  if (!buf || buf.width !== w || buf.height !== h) {
    ground.width = w
    ground.height = h
    buf = gc.createImageData(w, h)
  }
  let data = buf.data,
    cs = cos(p.a),
    sn = sin(p.a),
    i = 0
  for (let y = 0; y < h; y++) {
    let d = (F * eyeY * 0.43) / (y + 1),
      dx = d / F / 0.43,
      tx = (p.x + d * sn - dx * w * 0.5 * cs) * 45,
      tz = (p.z + d * cs + dx * w * 0.5 * sn) * 45,
      light = 0.56 + min(0.51, d * 0.018),
      fog = min(1, d / 54)
    for (let x = 0; x < w; x++) {
      let v =
        tex[(floor(tx) & 511) + ((floor(tz) & 511) << 9)] * light * (1 - fog) +
        fog * 116
      data[i++] = v * 0.77
      data[i++] = v * 0.95 + 6
      data[i++] = v * 1.13 + 16
      data[i++] = 255
      tx += dx * 45 * cs
      tz -= dx * 45 * sn
    }
  }
  gc.putImageData(buf, 0, 0)
  c.drawImage(ground, 0, Y, W, H - Y)
}
// Inverse of the radial lens, so sparks, shock fronts and contact points
// on the transparent overlay agree with the recorded image.
function warp(x, y) {
  let a = x - W / 2,
    b = y - H / 2,
    r2 = (4 * (a * a + b * b)) / (W * W + H * H),
    s = 1
  const m = 1 - (stabilized ? 0.8 : 0.32 * zoom)
  for (let k = 0; k < 3; k++) {
    let r = min(1, r2 * s * s)
    s = 1 / (1 + m * (-0.184 + 0.134 * r + 0.05 * r * r))
  }
  return [W / 2 + a * s, H / 2 + b * s]
}
function point(x, z, y = 0) {
  if (render3D) {
    const a = x - p.x - cos(p.a) * mount.sway,
      b = z - p.z + sin(p.a) * mount.sway,
      angle = p.a + mount.yaw,
      r = a * cos(angle) - b * sin(angle),
      fw = a * sin(angle) + b * cos(angle),
      up = y - eyeY,
      pitch = Math.atan(p.pitch + mount.pitch) - kick * 0.006,
      d = fw * cos(pitch) - up * sin(pitch),
      v = fw * sin(pitch) + up * cos(pitch),
      k = F / max(0.001, d)
    const out = warp(
      W * 0.5 + (r * cos(bank) + v * sin(bank)) * k,
      H * 0.5 + (r * sin(bank) - v * cos(bank)) * k,
    )
    return { x: out[0], y: out[1], d, k }
  }
  let a = x - p.x,
    b = z - p.z,
    d = a * sin(p.a) + b * cos(p.a),
    k = F / d
  return {
    x: W / 2 + (a * cos(p.a) - b * sin(p.a)) * k,
    y: Y + (eyeY - y) * k,
    d,
    k,
  }
}
function line(x, y, X, B, col, w = 2) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(X, B)
  c.strokeStyle = col
  c.lineWidth = w
  c.stroke()
}
function circle(x, y, r, col, fill = true, ry = r) {
  c.beginPath()
  c.ellipse(x, y, r, ry, 0, 0, PI * 2)
  if (fill) {
    c.fillStyle = col
    c.fill()
  } else {
    c.strokeStyle = col
    c.lineWidth = 1.5
    c.stroke()
  }
}
function glow(x, y, r, col) {
  let g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, col)
  g.addColorStop(1, 'transparent')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function ring(o, r, col) {
  c.strokeStyle = col
  c.lineWidth = 3 * u
  c.beginPath()
  for (let j = 0; j <= 128; j++) {
    let a = (j * PI) / 64,
      q = point(o.x + sin(a) * r, o.z + cos(a) * r)
    if (q.d < 0.4) {
      c.stroke()
      c.beginPath()
      continue
    }
    c.lineTo(q.x, q.y)
  }
  c.strokeStyle = col
  c.lineWidth = 3 * u
  c.stroke()
}
function scene() {
  F =
    max(W * 0.451, H * 0.633) *
    (1 + 0.56 * zoom) *
    (1 - (stabilized ? 0 : kick * kick * impulse * 0.65))
  Y = H * 0.5 - (p.pitch + mount.pitch) * F + kick * 0.006 * F
  c.clearRect(0, 0, W, H)
  let emitter
  if (render3D) {
    try {
      emitter = render3D({
        W,
        H,
        F,
        time,
        p,
        count,
        cores,
        enemies,
        mode,
        heat,
        zoom,
        locked,
        velocity,
        bob,
        turn,
        tilt,
        kick,
        wave,
        pulse,
        bank,
        colors,
        eyeY,
        sprint,
        inspect,
        show: state === 'bench' && !testing,
        shotAge,
        fireIndex,
        blast: impactLight(),
        ports: director.ports,
        mount,
        lowReady: state === 'bench' ? 0 : mount.low,
        stabilized,
        lamp,
        dropout:
          state !== 'bench' && time > 10 && time < 12.4
            ? Math.pow(0.5 + 0.5 * cos((time - 10) * 9.8), 12)
            : 0,
        stage: director.stage,
        danger: director.danger,
        echoes: director.echoes,
        dt: dtFrame,
      })
    } catch (e) {
      console.error(e)
      fallback()
      return
    }
  } else {
    if (!classicReady && typeof window !== 'undefined') return
    c.save()
    c.translate(W / 2, H / 2)
    c.rotate(bank)
    c.translate(-W / 2, -H / 2)
    if (state === 'bench' && !testing) {
      let grad = c.createRadialGradient(
        W * 0.5,
        H * 0.5,
        0,
        W * 0.5,
        H * 0.5,
        W * 0.92,
      )
      grad.addColorStop(0, '#324861')
      grad.addColorStop(1, '#040b14')
      c.fillStyle = grad
      c.fillRect(0, 0, W, H)
    } else fallbackScene()
    c.restore()
  }
  commonEffects(emitter)
}
function fallbackScene() {
  let sw = F * PI,
    sh = sw / 3,
    top = Y - sh * 0.887,
    offset = ((-p.a / PI + 0.5) * sw) % sw
  c.fillStyle = '#040c16'
  c.fillRect(0, 0, W, H)
  for (let i = -2; i <= 2; i++) {
    let x = W / 2 + offset + i * sw
    if (i % 2 === 0 ? x < 0 || x - sw > W : x > W || x + sw < 0) continue
    c.save()
    c.translate(x, top)
    if (i % 2 === 0) c.scale(-1, 1)
    c.drawImage(art.sky, 0, 0, sw + 1, sh)
    c.restore()
  }
  terrain()
  // Damaged red power lines connect each station to the main circuit.
  for (let [ax, az, bx, bz] of [
    [-3.1, 0, -2, 19],
    [3.1, -3, 2, 19],
    [-2, 19, -22, 37],
    [2, 19, 21, 40],
  ]) {
    let prev = null
    for (let j = 0; j <= 54; j++) {
      let t = j / 54,
        q = point(
          ax + (bx - ax) * t + 0.18 * sin(t * 14) + 0.07 * sin(t * 47),
          az + (bz - az) * t,
          0.04,
        )
      if (prev && prev.d > 1 && q.d > 1) {
        let size = min(35, 0.12 * q.k)
        line(prev.x, prev.y, q.x, q.y, '#07080e', size)
        line(
          prev.x,
          prev.y - size * 0.26,
          q.x,
          q.y - size * 0.26,
          '#8d211e',
          size * 0.17,
        )
        if (j % 8 === 3 && q.x > 0 && q.x < W) {
          glow(q.x, q.y, size * 3, '#ff30299a')
          circle(
            q.x,
            q.y,
            max(1, size * 0.31),
            '#ff4439',
            true,
            max(1, size * 0.1),
          )
        }
      }
      prev = q
    }
  }
  let nodes = cores.filter((o) =>
    count === 3 ? o.id === 3 : o.id < 3 && o.t < o.duration,
  )
  for (let o of nodes) ring(o, 5, count === 3 ? '#ff9145' : '#7cffff')
  if (pulse) ring(p, 18 * (0.66 - pulse), '#a7faff')
  // Project the sliding hatch onto the same ground plane as the cable.
  const ca = cos(p.a),
    sa = sin(p.a)
  for (let v of director.ports) {
    const q = point(v.x, v.z)
    if (q.d < 0.55) continue
    const r = q.k * v.r
    if (q.x < -2.7 * r || q.x > W + 2.7 * r || q.y < 0) continue
    const f = Math.round(7 * v.open)
    if (art.shaft?.width) {
      const a = 1.36 * v.r,
        n = r > 115 ? 8 : r > 44 ? 4 : 1,
        step = (a * 2) / n,
        dimension = 384 / n
      for (let iz = 0; iz < n; iz++)
        for (let ix = 0; ix < n; ix++) {
          const t = point(
            v.x - a + (ix + 0.5) * step,
            v.z + a - (iz + 0.5) * step,
            0.043,
          )
          if (t.d < 0.29 || t.y > H + step * t.k * 1.4) continue
          const scale = (t.k * step) / dimension,
            x = (t.x - W / 2) / F,
            y = (t.y - Y) / F
          c.save()
          c.transform(
            scale * (ca - x * sa),
            -scale * y * sa,
            scale * (sa + x * ca),
            scale * y * ca,
            t.x,
            t.y,
          )
          c.drawImage(
            art.shaft,
            (f % 4) * 384 + ix * dimension,
            floor(f / 4) * 384 + iz * dimension,
            dimension,
            dimension,
            -dimension * 0.51,
            -dimension * 0.51,
            dimension * 1.02,
            dimension * 1.02,
          )
          c.restore()
        }
    }
    if (v.warn) {
      const power = 0.55 + 0.45 * sin((time - v.start) * 10)
      c.save()
      c.globalAlpha = 0.4 + 0.6 * power
      glow(q.x, q.y, r * 1.2, '#ff451491')
      c.restore()
      for (let j = 0; j < 6; j++) {
        const age = ((time - v.start) * 0.78 + j * 0.183) % 1
        const steam = point(
          v.x + (j % 2 ? 0.65 : -0.65) * v.r + age * 0.48,
          v.z + 0.9 * cos(j * 3.65),
          0.09 + age * 1.48,
        )
        if (steam.d < 0.5) continue
        c.save()
        c.globalAlpha = v.steam * sin(age * PI) * 0.29
        glow(steam.x, steam.y, r * (0.41 + age), j % 2 ? '#dcc1bc' : '#a4bac8')
        c.restore()
      }
    }
  }
  let all = [
    ...objects,
    ...solids.filter((o) => o.column),
    ...enemies,
    ...nodes.map((o) => ({ ...o, s: 3, h: 3.2 })),
  ]
  for (let o of all) o.q = point(o.x, o.z)
  all.sort((a, b) => b.q.d - a.q.d)
  for (let o of all) {
    let { x, y, d, k } = o.q
    if (d < 0.35) continue
    let s = o.s,
      enemy = s >= 4 && !o.column,
      [a, b, w, h] = sprites[s],
      height = o.h * k,
      width = (height * w) / h
    if (x + width < 0 || x - width > W || height < 2) continue
    c.save()
    c.translate(x, y - height * 0.024)
    c.scale(1, 0.18)
    c.drawImage(shadow, -width * 0.8, -width * 0.7, width * 1.6, width * 1.4)
    c.restore()

    if (s === 3 && d > 2) {
      let col = count === 3 ? '#ff8338' : '#51faff'
      glow(x, y - height * 0.6, height * 0.9, col + '99')
      line(x, y - height, x, 0, col + '88', max(2, k * 0.08))
    }
    c.globalAlpha = clamp(1 - (d - 25) * 0.009, 0.52, 1)
    if (s === 3 && d < 4) c.globalAlpha = clamp((d - 1) / 3, 0, 1)
    if (o.flash > 0 && !o.dead) c.globalCompositeOperation = 'lighter'
    if (enemy) {
      if (o.depth > 0) {
        c.save()
        c.beginPath()
        c.rect(x - height, y - height * 1.8, height * 2, height * 1.8)
        c.clip()
      }
      let f = o.dead
        ? 36 + min(11, floor((o.dead / 0.68) * 12))
        : o.climb < 1
          ? 64 + min(23, floor(o.climb * 24))
          : o.emerge > 0.001
            ? 48 + min(7, floor((1 - o.emerge) * 8))
            : o.idle > 0.6 && !o.windup
              ? 56 + (floor(o.age * 6) % 8)
              : o.windup > 0
                ? 24 + min(11, floor(o.attackProgress * 12))
                : floor((o.step * 12) / PI) % 24
      let ew = height * 1.2
      c.globalAlpha *= clamp((1.82 - o.dead) * 2.2, 0, 1)
      c.drawImage(
        art['enemy' + (s - 4)],
        (f % 8) * 304,
        floor(f / 8) * 336,
        304,
        336,
        x - ew * 0.5,
        y - height * (1.12 - o.depth),
        ew,
        height * 1.2,
      )
      if (o.depth > 0) c.restore()
    } else if (o.column) {
      c.save()
      c.translate(x, y)
      if (o.x > 0) c.scale(-1, 1)
      c.drawImage(art.column, -width * 0.5, -height, width, height)
      glow(-width * 0.055, -height * 0.635, width * 0.33, '#ff211b68')
      c.restore()
    } else
      c.drawImage(
        art.props,
        a,
        b,
        w,
        h,
        x - width * 0.5,
        y - height,
        width,
        height,
      )
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    if (enemy && !o.dead) {
      if (o.emerge < 0.25 && !o.windup)
        glow(x, y - height * 0.84, height * 0.12, '#ff151545')
      if (o.hp < o.max) {
        c.fillStyle = '#f66b38'
        c.fillRect(
          x - width * 0.35,
          y - height - 6,
          (width * 0.7 * o.hp) / o.max,
          3 * u,
        )
      }
    }
  }
}
function air() {
  if (state === 'bench' && !testing) return
  // Helmet falloff and rim reflections. Preserve light at the center of the visor.
  const shade = c.createRadialGradient(
    W * 0.5,
    H * 0.51,
    H * 0.062,
    W * 0.5,
    H * 0.51,
    max(H * 0.71, W * 0.65),
  )
  shade.addColorStop(0, 'transparent')
  shade.addColorStop(0.56, render3D ? '#03081504' : '#00142566')
  shade.addColorStop(1, render3D ? '#02020d13' : '#01050dbd')
  c.fillStyle = shade
  c.fillRect(0, 0, W, H)
  if (!render3D) {
    c.fillStyle = '#05112a42'
    c.fillRect(0, 0, W, H)
    c.globalCompositeOperation = 'lighter'
    if (lamp) glow(W * 0.5, H * 0.5, min(W, H) * 0.46, '#c1d2dc38')
    for (let obj of objects)
      if (obj.s < 2) {
        let q = point(obj.x, obj.z, obj.h * 0.62)
        if (q.d < 3 || q.x < 0 || q.x > W) continue
        let k = q.k * obj.h
        glow(q.x, q.y, min(H * 0.5, k * 0.44), '#f8171b47')
        glow(q.x, q.y, min(H * 0.19, k * 0.14), '#f62115ab')
        circle(q.x, q.y, min(4 * u, 0.023 * k), '#ff9285')
      }
    c.globalCompositeOperation = 'source-over'
  }
  for (let e of enemies) {
    if (e.hp <= 0 || e.depth > 0.36) continue
    if (e.s === 6 && e.windup > 0 && e.attackProgress < 0.57) {
      ring(e, 5, '#ff3b3caa')
      ring(e, (5 * e.attackProgress) / 0.57, '#ff4b33')
    }
    let q = point(e.x, e.z, e.h * 0.65)
    if (q.d < 0.4 || q.x < -W * 0.15 || q.x > W * 1.15) continue
    if (e.chilled > time)
      glow(q.x, q.y, min(H * 0.39, e.h * q.k * 0.57), '#66deff50')
    if (e.frozen > 0)
      glow(q.x, q.y, min(H * 0.42, e.h * q.k * 0.5), '#57ff9747')
    if (e.flash > 0 && !e.dead) {
      c.globalAlpha = e.flash / 0.15
      glow(q.x, q.y, min(H * 0.26, e.h * q.k * 0.37), colors[mode] + '92')
      c.globalAlpha = 1
    }
    if (e.windup > 0 && e.attackProgress < 0.57) {
      let w = e.h * q.k
      glow(q.x, q.y - w * 0.12, min(w * 0.39, H * 0.36), '#ff1a1948')
    }
  }
  for (let event of director.echoes) {
    if (event.aftershock) {
      if (!event.fired) continue
      const t = (event.age - 0.095) / 0.405
      const ground = point(event.x, event.z, 0.18)
      if (ground.d > 0.3) {
        const r = min(H * 0.5, ground.k * (0.48 + 2.7 * t))
        c.save()
        c.globalCompositeOperation = 'lighter'
        bloom(
          ground.x,
          ground.y,
          r * 1.7,
          r * 0.95,
          '#ff5935',
          0.84 * (1 - t) ** 2,
        )
        for (let i = 0; i < 23; i++) {
          const a = i * 2.4,
            h = (0.37 + variation(i) * 0.79) * (1 - (1 - t) ** 3)
          const x = ground.x + cos(a) * ground.k * 2.05 * h,
            y = ground.y - ground.k * h * (1.42 + sin(a))
          c.globalAlpha = (1 - t) ** 1.7
          line(
            x,
            y,
            x - ground.k * cos(a) * 0.098,
            y + ground.k * 0.104,
            '#ffbc6c',
            (1 + (i % 3)) * u * 0.67,
          )
        }
        c.restore()
      }
    }
    let f = event.aftershock
      ? (event.age - 0.095) / 0.405
      : event.age / event.life
    c.globalAlpha = clamp(1 - f * f, 0, 1)
    let r = event.size * (1 - (1 - f) ** 3)
    if (!render3D) {
      if (event.solar)
        r =
          event.age < 0.26
            ? 1.05 - event.age * 3
            : event.size * (1 - (1 - (event.age - 0.26) / 0.5) ** 3)
      ring(event, r, event.col)
      ring(event, r * 0.93, event.col + '83')
    }
    let q = point(event.x, event.z, 0.38)
    if (q.d > 0.4)
      glow(q.x, q.y, min(H * 0.52, r * q.k * 0.86), event.col + '66')
    c.globalAlpha = 1
  }
}
function commonEffects(emitter) {
  air()
  if (testing) showTargets()
  for (let i = 1; i < 67; i++) {
    let x = (((i * 714.53 - time * (20 + i * 0.7) - sin(p.a) * F) % W) + W) % W,
      y = (i ** 2 * 8.93 + time * (6 + (i % 18))) % H
    line(
      x,
      y,
      x - ((i % 5) + 1) * 0.68 * u,
      y + 1.4 * u,
      '#d7e7f749',
      ((i % 3) + 0.5) * 0.51 * u,
    )
  }
  // Keep the emitter clear of the bottom controls in portrait play.
  const fitted = (state === 'bench' && !testing) || inspect ? 1070 : 560
  let scale = min(H / 720, W / fitted),
    vw = scale * 1280,
    vh = scale * 720
  let baked,
    swing = sin((swap / 0.34) * PI)
  let ox = (W - vw) / 2 + scale * (turn * 22 + sin(bob / 2) * velocity * 12),
    oy =
      H -
      vh +
      scale *
        (tilt * 16 +
          sin(time * 1.8) * 3 +
          sin(bob) * velocity * 7 +
          220 * swing +
          (sprint ? 55 : 0) +
          (state === 'bench' ? 0 : mount.low * 94))
  if (state === 'bench' && !testing && !emitter && H > W)
    oy = H * 0.57 - vh * 0.6
  if (!emitter) {
    if (inspect && art['inspect' + mode]?.naturalWidth) {
      let f = clamp(Math.round(inspect * 35), 0, 35)
      c.drawImage(
        art['inspect' + mode],
        (f % 6) * 640,
        floor(f / 6) * 360,
        640,
        360,
        ox,
        oy,
        vw,
        vh,
      )
    } else {
      let f = locked
        ? 8
        : zoom > 0.15
          ? 3 + Math.round(zoom * 4)
          : Math.round(kick * 3)
      let disp = swap > 0.17 ? previous : mode
      const xy = emitters[disp]?.[f] || [690, 433]
      baked = [ox + xy[0] * scale, oy + xy[1] * scale]
      c.drawImage(
        art['view' + disp],
        (f % 3) * 960,
        floor(f / 3) * 468,
        960,
        468,
        ox + 320 * scale,
        oy + 252 * scale,
        960 * scale,
        468 * scale,
      )
    }
  }
  if (state === 'bench' && !testing && H > W) {
    let shade = c.createLinearGradient(
      0,
      emitter ? H * 0.63 : oy + vh * 0.73,
      0,
      emitter ? H * 0.83 : oy + vh,
    )
    shade.addColorStop(0, '#09121f00')
    shade.addColorStop(1, '#09121f')
    c.fillStyle = shade
    c.fillRect(0, emitter ? H * 0.63 : oy + vh * 0.73, W, H)
  }
  if (state === 'play' || testing) {
    if (baked && kick > 0.04) {
      c.save()
      c.globalCompositeOperation = 'lighter'
      bloom(
        baked[0] + 76 * scale,
        baked[1] + 84 * scale,
        232 * scale,
        172 * scale,
        colors[mode],
        kick * kick * 0.36,
      )
      c.restore()
    }
    drawDischarges(emitter ? warp(...emitter) : baked)
  }
  if (time > 180 && state !== 'bench') {
    c.fillStyle = 'rgba(173,213,240,' + (time - 180) / 950 + ')'
    c.fillRect(0, 0, W, H)
  }
  let grad = c.createRadialGradient(
    W * 0.5,
    H * 0.48,
    H * 0.21,
    W * 0.5,
    H * 0.5,
    hypot(W, H) * 0.56,
  )
  grad.addColorStop(0, 'transparent')
  grad.addColorStop(
    1,
    hurt > 0 ? '#9c1e05bc' : render3D ? '#01050916' : '#000917bc',
  )
  c.fillStyle = grad
  c.fillRect(0, 0, W, H)
  if (focus && state !== 'bench') hud()
}

function label(
  str,
  x,
  y,
  size = 15,
  color = 'white',
  align = 'left',
  bold = false,
) {
  c.font = size * u + 'px ' + (bold ? 'bar' : 'mono')
  c.fillStyle = color
  c.textAlign = align
  c.shadowColor = '#000'
  c.shadowBlur = 5
  c.fillText(str, x, y)
  c.shadowBlur = 0
}
function bar(x, y, w, f, col) {
  c.fillStyle = '#061121af'
  c.fillRect(x, y, w, 6 * u)
  c.fillStyle = col
  c.fillRect(x, y, w * clamp(f, 0, 1), 6 * u)
}
let clean = false
const pad2 = (n) => String(floor(n)).padStart(2, '0')
function hud() {
  const cx = W / 2,
    cy = H / 2,
    narrow = W / u < 645,
    inside = distance(focus) < 5,
    left = Math.ceil(300 - time),
    white = '#e8eeeff1',
    dim = '#c4ced4ec',
    red = '#ff5446',
    mx = max(23 * u, W * 0.032),
    my = max(23 * u, H * 0.041),
    ty = my + 13 * u
  const tc =
    pad2(time / 3600) + ':' + pad2((time / 60) % 60) + ':' + pad2(time % 60)
  const recX = mx + 4 * u
  c.save()
  c.globalAlpha = 0.93
  c.shadowBlur = u * 4
  c.shadowColor = '#eb1919'
  circle(recX, ty - 5.6 * u, 5 * u, sin(time * 4) < -0.68 ? '#9c291f' : red)
  c.shadowBlur = 0
  label('REC  ' + tc, recX + 13 * u, ty, 15, white)
  label('ROUND 0' + (count + 1) + ' / 04', mx, ty + 20 * u, 12.5, dim)
  if (!clean) drawLoadout(c, mx, ty + 40 * u, u)
  const a = bearing(focus),
    d = distance(focus),
    ww = min(163 * u, W * 0.37),
    mid = narrow ? W * 0.6 : cx,
    top = narrow ? ty + 59 * u : ty
  if (!narrow) {
    label('OUTPOST 07', W - mx - 65 * u, ty, 15, white, 'right')
    label(
      'EUROPA  /  ' + (lamp ? 'LAMP ON' : 'LAMP OFF'),
      W - mx - 65 * u,
      ty + 20 * u,
      12,
      dim,
      'right',
    )
  }
  if (!clean || inside) {
    const target = inside
      ? !director.linked.has(focus.id)
        ? 'SYNC  ' + Math.ceil(max(0, 13 - time)) + 's'
        : count === 3 &&
            (director.pending || director.boss?.hp > 0) &&
            focus.t >= focus.duration
          ? 'SILENCE THE HOST'
          : 'HOLD  ' + Math.ceil(focus.duration - focus.t) + 's'
      : (a < -0.48 ? '◀  ' : '') +
        focus.name +
        '  ' +
        Math.round(d) +
        ' m' +
        (a > 0.48 ? '  ▶' : '')
    const center = narrow ? cx : mid
    label(target, center, top, 16, white, 'center')
    label(
      (count === 3 ? 'EVAC' : count + '/3 CORES') +
        '   ' +
        pad2(left / 60) +
        ':' +
        pad2(left % 60),
      center,
      top + 19 * u,
      13,
      left < 30 ? red : dim,
      'center',
    )
    if (inside || focus.t > 0)
      bar(
        center - ww / 2,
        top + 28 * u,
        ww,
        focus.t / focus.duration,
        '#d7f7ff',
      )
    if (director.boss?.hp > 0 && director.boss.depth < 0.5) {
      const b = director.boss
      label('BELLWETHER', center, top + 55 * u, 13, '#ff8773', 'center')
      bar(center - ww / 2, top + 61 * u, ww, b.hp / b.max, '#e54035')
    }
  }
  if (!clean) {
    if (!inspect) {
      reticle(cx, cy, white)
    }
    for (const e of enemies)
      if (
        e.hp > 0 &&
        e.climb >= 0.9 &&
        distance(e) < 7 &&
        abs(bearing(e)) > 0.9
      ) {
        let t = bearing(e) - PI / 2
        c.beginPath()
        c.arc(cx, cy, min(H, W) * 0.252, t - 0.14, t + 0.14)
        c.lineWidth = u * (e.windup ? 4 : 2)
        c.strokeStyle = e.windup ? '#ff492cce' : '#d7cbac80'
        c.stroke()
      }
    const y = H - my
    const cw = min(134 * u, W * 0.32)
    label(
      'SUIT  ' + Math.max(0, Math.ceil(p.hp)),
      mx,
      y - 11 * u,
      16,
      p.hp < 35 ? red : white,
    )
    label(
      locked ? 'COOLING' : modes[mode],
      W - mx,
      y - 11 * u,
      16,
      locked ? red : white,
      'right',
    )
    for (let i = 0; i < 12; i++) {
      const w = cw / 12
      c.fillStyle =
        i / 12 < p.hp / p.max ? (p.hp < 35 ? red : white) : '#b4c2d841'
      c.fillRect(mx + w * i, y - 3 * u, w - 2 * u, 3.5 * u)
      c.fillStyle =
        (i + 0.5) / 12 < heat ? (locked ? red : colors[mode]) : '#cad2de72'
      c.fillRect(W - mx - w * (i + 1), y - 3 * u, w - 2 * u, 3.5 * u)
    }
    if (!touch && !narrow)
      label(
        'Q  WAVE ' +
          (wave ? Math.ceil(wave) + 's' : 'READY') +
          '     I  INSPECT',
        cx,
        y,
        12,
        dim,
        'center',
      )
  }
  if (touch || narrow)
    $('blast').textContent = wave ? Math.ceil(wave) + 's' : 'WAVE'
  if (
    time < director.until &&
    (!clean || inside) &&
    !(touch && H < 540 * u && director.boss?.hp > 0)
  ) {
    let text = director.line
    const available = touch && W > H ? max(215 * u, W - 395 * u) : W * 0.91,
      sz = min(16 * u, available / (text.length * 0.63)),
      yy =
        touch && H > W
          ? max(170 * u, H * 0.19)
          : H - (touch ? max(66 * u, H * 0.22) : 87 * u)
    c.globalAlpha = clamp((director.until - time) * 3, 0, 1)
    const width = min(W * 0.93, text.length * sz * 0.62 + 28 * u)
    const strip = c.createLinearGradient(
      cx - width * 0.53,
      yy,
      cx + width * 0.53,
      yy,
    )
    strip.addColorStop(0, '#01030400')
    strip.addColorStop(0.18, '#010304a0')
    strip.addColorStop(0.82, '#010304a0')
    strip.addColorStop(1, '#01030400')
    c.fillStyle = strip
    c.fillRect(cx - width * 0.54, yy - 25 * u, width * 1.08, 45 * u)
    label(director.source, cx, yy - 10 * u, 11.5, '#e1c8b9', 'center')
    label(text, cx, yy + 10 * u, sz / u, white, 'center')
  }
  c.restore()
}
let slow = 0,
  last = performance.now()
function frame(now) {
  let dt = min(0.08, (now - last) / 1000)
  last = now
  let g = pad()
  if (dialog.className === 'perks' && dialog.open) refreshBank(now)
  if (state === 'bench') showroom(dt)
  if (state === 'play') {
    slow = dt > 0.052 ? slow + 1 : max(0, slow - 1)
    if (slow > 14 && autoScale > 0.7 && quality === 1) {
      autoScale = 0.68
      resize()
      slow = 0
    }
    dtFrame = dt
    update(dt, g)
    scene()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
