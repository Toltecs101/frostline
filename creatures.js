// Single mono performance reel at 32 kHz. Entries in milliseconds, then indexed
// by Hollow, Raker and Bellwether. The 90 ms gaps accommodate MP3 decoder delay.
function createCreatures(ctx) {
  const cues = {
    emerge: [
      [
        [80, 2041],
        [2211, 2370],
      ],
      [
        [22580, 1491],
        [24161, 1591],
      ],
      [
        [39423, 2706],
        [42219, 2187],
      ],
    ],
    attack: [
      [
        [4671, 898],
        [5659, 939],
        [6688, 967],
      ],
      [
        [25842, 845],
        [26777, 748],
        [27615, 786],
      ],
      [
        [44496, 1246],
        [45832, 1338],
        [47260, 1431],
      ],
    ],
    die: [
      [
        [7745, 1301],
        [9136, 1193],
      ],
      [
        [28491, 957],
        [29538, 1092],
      ],
      [
        [48781, 1947],
        [50818, 1939],
      ],
    ],
    wound: [
      [
        [10419, 454],
        [10963, 394],
      ],
      [
        [30720, 384],
        [31194, 331],
      ],
      [
        [52847, 637],
        [53574, 671],
      ],
    ],
    near: [
      [
        [11447, 1664],
        [13201, 1617],
        [14908, 1638],
      ],
      [
        [31615, 792],
        [32496, 895],
        [33481, 821],
      ],
      [
        [54335, 1381],
        [55806, 1471],
        [57367, 1729],
      ],
    ],
    far: [
      [
        [16636, 2910],
        [19636, 2854],
      ],
      [
        [34392, 2308],
        [36790, 2543],
      ],
      [
        [59186, 2909],
        [62185, 3143],
      ],
    ],
  }
  const mix = {
    emerge: 0.365,
    attack: 0.312,
    die: 0.235,
    wound: 0.142,
    near: 0.158,
    far: 0.191,
  }
  const spacing = {
    emerge: 0.73,
    attack: 0.285,
    die: 0.37,
    wound: 0.48,
    near: 1.68,
    far: 4.51,
  }
  const voices = new Set(),
    previous = new Map(),
    cooldown = new Map(),
    rest = new Map()
  let active = false,
    buffer,
    clock = 0,
    nextBreath = 0,
    nextTrack = 0
  const ready = ctx
    ? fetch('choir.mp3')
        .then((response) => {
          if (!response.ok) throw new Error('Could not load creature audio')
          return response.arrayBuffer()
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((decoded) => {
          buffer = decoded
          return true
        })
        .catch(() => false)
    : Promise.resolve(false)

  function release(v, fade) {
    // The envelope is separate from the smoothed positional gain.
    const now = ctx.currentTime
    v.env.gain.cancelScheduledValues(now)
    v.env.gain.setValueAtTime(v.env.gain.value, now)
    v.env.gain.linearRampToValueAtTime(0, now + fade)
    v.source.stop(now + fade + 0.005)
    voices.delete(v)
  }
  function quiet() {
    for (const v of voices) release(v, 0.014)
    cooldown.clear()
    rest.clear()
    nextBreath = nextTrack = 0
  }
  function setActive(on) {
    active = !!on
    if (!active) quiet()
  }
  function position(v, distance, pan, initial) {
    const d = Math.max(0, distance)
    function steer(param, value) {
      if (initial) param.value = value
      else param.setTargetAtTime(value, ctx.currentTime, 0.043)
    }
    if (v.stereo)
      steer(v.stereo.pan, Math.max(-0.91, Math.min(0.91, pan * 0.91)))
    steer(v.filter.frequency, Math.max(1150, 12100 / (1 + d * 0.137)))
    steer(v.volume.gain, v.level / (1 + d * (v.type === 'far' ? 0.059 : 0.084)))
  }
  function event(type, kind, distance = 0, pan = 0, id) {
    if (!active || clock < 14) return true
    const options = cues[type]?.[kind]
    if (!buffer || !options) return false
    const now = ctx.currentTime
    for (const v of voices) {
      if (v.end <= now) voices.delete(v)
      else if (
        id != null &&
        v.id === id &&
        (type === 'die' || (type === 'attack' && v.type !== 'attack'))
      )
        release(v, 0.048)
    }
    // Reserve the last channel for a lunge. Excess calls are skipped instead
    // of cutting off other performances, even when a wave fills the room.
    const cap = type === 'attack' ? 5 : type === 'wound' ? 3 : 4
    if (voices.size >= cap || clock < (cooldown.get(type) || 0)) return true
    const key = type + kind
    const last = previous.get(key)
    const pick =
      last == null
        ? Math.floor(Math.random() * options.length)
        : (last + 1 + Math.floor(Math.random() * (options.length - 1))) %
          options.length
    previous.set(key, pick)
    const [offset, length] = options[pick]
    const rate = 0.904 + 0.173 * Math.random()
    const end = now + (length + 41) / (1000 * rate)
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter()
    const volume = ctx.createGain(),
      env = ctx.createGain(),
      stereo = ctx.createStereoPanner?.()
    source.buffer = buffer
    source.playbackRate.value = rate
    filter.type = 'lowpass'
    filter.Q.value = -0.6
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(1, now + 0.005)
    env.gain.setValueAtTime(1, end - 0.025)
    env.gain.linearRampToValueAtTime(0, end)
    const level =
      (mix[type] * (0.92 + Math.random() * 0.15)) /
      Math.sqrt(1 + voices.size * 0.18)
    const v = { type, id, end, source, filter, volume, env, stereo, level }
    position(v, distance, pan, true)
    source.connect(filter)
    filter.connect(volume)
    volume.connect(env)
    env.connect(stereo || ctx.destination)
    stereo?.connect(ctx.destination)
    source.onended = () => {
      voices.delete(v)
      for (const node of [source, filter, volume, env, stereo])
        node?.disconnect()
    }
    voices.add(v)
    source.start(now, offset / 1000)
    source.stop(end)
    cooldown.set(type, clock + spacing[type])
    if (id != null)
      rest.set(id, clock + (end - now) + 0.77 + 1.85 * Math.random())
    nextBreath = Math.max(nextBreath, clock + (type === 'wound' ? 0.36 : 0.91))
    return true
  }

  function update(time, dt, threats = []) {
    if (time < clock) quiet()
    clock = time
    if (!active || clock < 14 || !buffer || time < nextTrack) return
    nextTrack = time + 0.05
    // Only a living, physically uncovered enemy can make a breathing call.
    // Track it as the wearer turns their head and let a death echo decay in place.
    for (const v of voices) {
      if (v.id == null || v.type === 'die') continue
      const t = threats.find((t) => t.id === v.id)
      if (t) position(v, t.distance, t.pan, false)
      else release(v, 0.075)
    }
    for (const [id, until] of rest) if (until <= clock) rest.delete(id)
    if (clock < nextBreath || voices.size >= 2) return
    let nearest, far
    for (const t of threats) {
      if (t.attacking || t.climb < 0.88 || rest.has(t.id) || t.distance > 30)
        continue
      if (t.distance < 7.8) {
        if (!nearest || t.distance < nearest.distance) nearest = t
      } else if (!far || t.distance < far.distance) far = t
    }
    const subject = nearest || far
    if (subject) {
      const type = nearest ? 'near' : 'far'
      if (clock < (cooldown.get(type) || 0)) return
      event(type, subject.kind, subject.distance, subject.pan, subject.id)
      nextBreath =
        clock +
        (nearest ? 1.83 + Math.random() * 1.19 : 2.32 + Math.random() * 1.74)
    }
  }
  return { setActive, update, event, ready }
}
