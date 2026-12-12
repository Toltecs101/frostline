// Frostline • suit conduction, electronic transients and exterior ambience.
// Bake once at a modest sample rate. A live cue costs one source and an optional panner.
function createSound(ctx) {
  'use strict'
  const rate = 24000,
    tau = Math.PI * 2
  let seed = 127941
  function rand() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  const pick = (a) => a[(rand() * a.length) | 0]
  function bake(seconds, draw, echo = 0, room = 0.091) {
    const n = Math.ceil(seconds * rate),
      clip = ctx.createBuffer(1, n, rate)
    const w = clip.getChannelData(0)
    // Rapid pitch transitions settle into a slow resonant tail.
    function ring(t, from, to, bend, life, amp, attack = 0.0014, edge = 0) {
      const start = Math.round(t * rate),
        end = Math.min(n, start + Math.ceil(life * rate))
      let a = 0,
        f = ((from - to) * tau) / rate,
        g = amp
      const f0 = (to * tau) / rate,
        drag = Math.exp(-1 / (bend * rate)),
        damp = Math.exp(-6 / (life * rate))
      const up = Math.max(2, attack * rate)
      for (let i = start; i < end; ++i) {
        a += f0 + f
        const v = Math.sin(a)
        w[i] +=
          g * Math.min(1, (i - start) / up) * (v + edge * v * (3 - 4 * v * v))
        f *= drag
        g *= damp
      }
    }
    function air(t, lo, hi, life, amp, attack = 0.001) {
      const h = 1 - Math.exp((-tau * hi) / rate),
        l = 1 - Math.exp((-tau * lo) / rate)
      const start = Math.round(t * rate),
        end = Math.min(n, start + Math.ceil(life * rate))
      let a = 0,
        b = 0,
        g = amp
      const damp = Math.exp(-6 / (life * rate)),
        up = Math.max(2, attack * rate)
      for (let i = start; i < end; ++i) {
        const white = rand() * 2 - 1
        a += h * (white - a)
        b += l * (white - b)
        w[i] += g * (a - b) * Math.min(1, (i - start) / up)
        g *= damp
      }
    }
    draw(ring, air, w)
    if (echo) {
      const k = Math.round(room * rate)
      let low = 0
      for (let i = k; i < n; ++i) {
        low += 0.29 * (w[i - k] - low)
        w[i] += low * echo
      }
    }
    for (let i = 0; i < n; ++i)
      w[i] = (w[i] / (1 + Math.abs(w[i]))) * Math.min(1, (n - i) / 300)
    return clip
  }

  // A resonant pulse train through three throat cavities. The vocal cords
  // skip cycles unevenly, and each suit's broken seal vents between pulses.
  function voice(
    w,
    start,
    seconds,
    f0,
    end,
    resonances,
    power,
    rasp,
    slope = 1,
  ) {
    const first = Math.round(start * rate)
    const n = Math.min(Math.round(seconds * rate), w.length - first)
    const pole = resonances.map((f, i) => {
      const r = Math.exp((-Math.PI * (64 + 43 * i)) / rate)
      return [2 * r * Math.cos((tau * f) / rate), -r * r, 1 - r]
    })
    let phase = 0,
      flip = 1,
      freq = f0,
      pressure = 0,
      a = 0,
      b = 0,
      c = 0,
      d = 0,
      e = 0,
      f = 0,
      last = 0
    const [p, q, r] = pole
    for (let i = 0; i < n; i++) {
      const t = i / n
      if ((i & 63) === 0) {
        freq =
          (f0 + (end - f0) * Math.pow(t, slope)) *
          (1 + 0.042 * Math.sin(33 * t) + 0.027 * Math.sin(87 * t))
        pressure =
          Math.min(1, t * 11, (1 - t) * 4) * (1 - 0.17 * Math.cos(t * 47))
      }
      phase += freq / rate
      if (phase >= 1) {
        phase -= 1
        flip *= -1
      }
      const white = rand() * 2 - 1
      const pulse = phase < 0.14 ? 1 - phase / 0.14 : -0.08
      const vent = white - last
      last = white
      const x =
        (pulse * (1 + flip * 0.37) + rasp * (0.48 * white + 0.18 * vent)) *
        pressure
      const y = x * p[2] + p[0] * a + p[1] * b
      const z = x * q[2] + q[0] * c + q[1] * d
      const v = x * r[2] + r[0] * e + r[1] * f
      b = a
      a = y
      d = c
      c = z
      f = e
      e = v
      const throat = 5.8 * y + 5.2 * z + 2.9 * v
      w[first + i] += (power * throat) / (1 + Math.abs(throat))
    }
  }
  const bursts = [
    bake(
      0.49,
      (r, a) => {
        // Ion arcs. A short glassy harmonic over a round low pulse.
        r(0, 365, 82, 0.012, 0.26, 0.65, 0.001, 0.15)
        r(0.003, 1380, 288, 0.016, 0.19, 0.24, 0.001, 0.13)
        a(0, 1300, 7500, 0.061, 0.78)
        a(0.006, 170, 1350, 0.22, 0.63)
        r(0.019, 443, 324, 0.025, 0.21, 0.074)
        r(0.042, 875, 657, 0.037, 0.28, 0.055)
      },
      0.19,
      0.074,
    ),
    bake(
      1.12,
      (r, a) => {
        // Shatter. Split knock, granular ice and a receding subharmonic.
        r(0, 207, 44, 0.028, 0.64, 0.87, 0.002, 0.24)
        r(0.011, 390, 105, 0.014, 0.43, 0.46, 0.001, 0.18)
        a(0, 550, 7100, 0.13, 1.3)
        a(0.014, 90, 1350, 0.61, 1.7)
        for (let j = 0; j < 15; j++) {
          const t = 0.016 + rand() ** 2 * 0.225
          a(t, 2000, 6200, 0.035, 0.24)
          r(t, 970 + rand() * 1430, 780 + rand() * 600, 0.045, 0.145, 0.055)
        }
        r(0.24, 129, 58, 0.079, 0.66, 0.158, 0.04)
      },
      0.26,
      0.123,
    ),
    bake(
      1.24,
      (r, a) => {
        // Phase bolt. A bright snap, falling fifths, then a reverse shimmer.
        a(0, 1600, 8000, 0.102, 0.89)
        a(0.009, 160, 960, 0.54, 1.2)
        r(0, 260, 51, 0.019, 0.73, 0.8, 0.002, 0.19)
        r(0.003, 2170, 295, 0.027, 0.29, 0.32, 0.002, 0.09)
        r(0.007, 1030, 147, 0.047, 0.55, 0.25)
        r(0.039, 880, 440, 0.08, 0.62, 0.135)
        r(0.118, 190, 659, 0.195, 0.93, 0.139, 0.119)
        r(0.154, 290, 665, 0.137, 0.81, 0.096, 0.12)
      },
      0.25,
      0.158,
    ),
    // Helix. Opposed, branching electrical discharges with a dry ceramic click.
    bake(
      0.65,
      (r, a) => {
        r(0, 384, 76, 0.015, 0.32, 0.65, 0.002, 0.28)
        r(0.01, 640, 295, 0.027, 0.38, 0.19, 0.004, 0.35)
        for (let j = 0; j < 7; j++) {
          const t = j * 0.018
          a(t, 1150, 7300, 0.037, 0.56 - j * 0.056)
          r(
            t,
            480 + j * 131,
            1900 - j * 195,
            0.008,
            0.069,
            0.16 - j * 0.015,
            0.001,
            0.26,
          )
        }
        a(0.07, 145, 760, 0.31, 0.59, 0.024)
      },
      0.21,
      0.079,
    ),
    // Sunder. Two interlocking bass waves. Vents bloom after the impact.
    bake(
      1.55,
      (r, a) => {
        r(0, 510, 76, 0.021, 0.71, 0.85, 0.001, 0.38)
        r(0.021, 152, 39, 0.06, 1.32, 1.04, 0.002, 0.21)
        a(0.007, 420, 5000, 0.14, 1.31)
        a(0.029, 56, 1030, 0.91, 1.53)
        for (let j = 0; j < 5; j++) {
          r(
            0.012 + j * 0.017,
            786 - j * 58,
            93 + j * 26,
            0.06,
            0.69,
            0.135,
            0.004,
            0.29,
          )
          a(0.12 + j * 0.04, 100, 1600, 0.79, 0.54, 0.033)
        }
        r(0.23, 58, 43, 0.22, 1.2, 0.34, 0.031)
      },
      0.29,
      0.166,
    ),
    // Requiem. The same narrow resonances as the parasite, briefly reversed.
    bake(
      1.66,
      (r, a, w) => {
        r(0, 310, 59, 0.031, 0.88, 0.74, 0.003, 0.25)
        a(0, 1730, 6400, 0.086, 1.06)
        a(0.026, 95, 810, 0.77, 1.01)
        voice(w, 0.004, 0.63, 425, 96, [460, 1080, 2190], 0.54, 0.28, 0.4)
        voice(w, 0.097, 0.91, 136, 48, [317, 730, 2100], 0.31, 0.36)
        r(0.039, 1810, 330, 0.043, 0.51, 0.16, 0.003, 0.28)
      },
      0.34,
      0.177,
    ),
  ]
  // Emission, suit coupling, then the return off the walls. Synthesize the
  // carrier as a pair of oscillators so its sidebands move with the charge.
  const environmentSeed = seed
  function sweep(w, t, length, startHz, endHz, fm, grit, level, bloom = 0.03) {
    const from = Math.round(t * rate)
    const size = Math.min(Math.round(length * rate), w.length - from)
    let phase = 0,
      mod = 0,
      wander = 0
    for (let j = 0; j < size; j++) {
      const u = j / size
      const a = 1 - u
      const hz = endHz + (startHz - endHz) * a * a * a
      wander += (rand() - 0.5 - wander) * 0.135
      phase += (tau * hz) / rate
      mod += (tau * (hz * fm + 6 + 32 * u)) / rate
      const wave = Math.sin(phase + grit * a * (Math.sin(mod) + wander))
      const env = Math.min(1, u / bloom) * a * a
      w[from + j] += level * wave * env
    }
  }
  // A different energy signature for each projector. This layer sits just
  // above the low pulse so compact speakers still reproduce its weight.
  const returns = bursts.map((clip, mode) => {
    const color = bake(
      [0.25, 0.68, 0.79, 0.38, 0.62, 0.65][mode],
      (r, a, w) => {
        switch (mode) {
          case 0: // Ion Stream — tiny sparks skip across a rapidly closing field.
            sweep(w, 0, 0.089, 1070, 228, 1.43, 2.35, 0.27)
            r(0.009, 180, 94, 0.024, 0.245, 0.5, 0.002, 0.29)
            a(0.018, 230, 2500, 0.128, 0.91)
            r(0.048, 743, 1484, 0.03, 0.132, 0.092, 0.014)
            break
          case 1: // Shatter — brittle fracture with a moving shower of splinters.
            r(0.004, 333, 77, 0.019, 0.53, 0.83, 0.001, 0.36)
            sweep(w, 0.024, 0.29, 268, 96, 2.97, 1.9, 0.32)
            for (let j = 0; j < 27; ++j) {
              const t = 0.008 + 0.394 * (j / 27) ** 2
              const h = 710 + 2190 * rand()
              r(
                t,
                h,
                h * 0.915,
                0.024,
                0.13 + 0.197 * rand(),
                0.11 - j * 0.003,
                0.00055,
              )
              a(t, 340, 5320, 0.049, 0.52 - j * 0.015)
            }
            break
          case 2: // Phase Bolt — crossing tones compress into one harmonic.
            sweep(w, 0, 0.273, 1660, 182, 0.51, 2.25, 0.28)
            r(0.012, 308, 81, 0.034, 0.58, 0.73, 0.002, 0.33)
            sweep(w, 0.088, 0.631, 98, 456, 1.004, 0.9, 0.21, 0.21)
            sweep(w, 0.11, 0.545, 805, 454, 1.007, 0.7, 0.129, 0.22)
            a(0.143, 530, 3910, 0.61, 0.63, 0.136)
            break
          case 3: // Helix — two intertwined strands, each arc answering the last.
            r(0.006, 232, 93, 0.021, 0.368, 0.59, 0.001, 0.21)
            for (let j = 0; j < 5; j++) {
              const t = 0.003 + 0.028 * j + 0.003 * j * j
              const f = 1130 + j * 191,
                power = 1 - j * 0.146
              sweep(
                w,
                t,
                0.073,
                j % 2 ? 311 : f,
                j % 2 ? f : 276,
                1.79,
                2.6,
                power * 0.32,
              )
              a(t, 710, 6850, 0.076, power * 0.78)
            }
            break
          case 4: // Sunder — an outward solar flare followed by the field folding in.
            sweep(w, 0, 0.268, 770, 108, 2.25, 2.8, 0.43)
            r(0.011, 384, 109, 0.016, 0.62, 0.69, 0.001, 0.24)
            sweep(w, 0.079, 0.238, 105, 628, 1.503, 0.53, 0.28, 0.59)
            a(0.021, 790, 6580, 0.29, 0.84)
            break
          case 5: // Requiem — double heartbeat, organic rasp, then a returning siphon.
            sweep(w, 0.003, 0.298, 470, 101, 0.483, 3.35, 0.41)
            r(0.012, 187, 71, 0.045, 0.47, 0.66, 0.002, 0.29)
            r(0.133, 162, 64, 0.047, 0.51, 0.45, 0.009, 0.29)
            sweep(w, 0.163, 0.319, 161, 657, 0.997, 1.76, 0.21, 0.38)
            a(0.029, 310, 3940, 0.371, 0.77)
            break
        }
      },
    )
    const dry = clip.getChannelData(0)
    const tone = color.getChannelData(0)
    for (let i = 0; i < dry.length; i++) {
      const value = dry[i] + (i < tone.length ? tone[i] * 0.88 : 0)
      dry[i] = value / (1 + 0.31 * Math.abs(value))
    }
    // Uneven early reflections. Alternating sides avoid a static mono echo.
    return bake(mode === 0 ? 0.245 : 0.68, (_, __, w) => {
      const response = new Float32Array(Math.min(dry.length, w.length))
      let low = 0,
        rumble = 0
      for (let i = 0; i < response.length; i++) {
        low += 0.48 * (dry[i] - low)
        rumble += 0.066 * (low - rumble)
        response[i] = low - rumble
      }
      for (let j = 0; j < 5; j++) {
        const offset = Math.round(rate * (0.031 + j * 0.048 + rand() * 0.015))
        const gain = 0.64 / (1 + j * 0.65)
        const end = Math.min(response.length, w.length - offset)
        for (let i = 0; i < end; i++) w[offset + i] += response[i] * gain
      }
    })
  })
  // All confirmations share the same short broken-glass doublet. The high
  // resolving tone is reserved for the last contact with a suit.
  const confirmations = [false, true].map((final) =>
    bake(
      final ? 0.55 : 0.207,
      (r, a) => {
        a(0.009, 1490, 7200, 0.063, 1.09)
        r(0.009, 1870, 823, 0.003, 0.081, 0.56, 0.0006)
        r(0.023, 1260, 447, 0.006, 0.075, 0.5, 0.0006)
        a(0.023, 275, 5700, 0.067, 0.9)
        if (final) {
          r(0.042, 385, 103, 0.016, 0.291, 0.73, 0.001, 0.22)
          r(0.063, 1957, 1319, 0.007, 0.345, 0.29)
          r(0.092, 1997, 1976, 0.016, 0.284, 0.133)
          a(0.054, 1210, 7100, 0.237, 0.79)
        }
      },
      0.13,
      0.068,
    ),
  )
  const collapse = bake(
    1.58,
    (r, a, w) => {
      r(0, 218, 41, 0.036, 1.29, 0.96, 0.002, 0.33)
      sweep(w, 0.006, 0.438, 527, 86, 1.519, 3.15, 0.64)
      a(0.004, 710, 6740, 0.207, 1.16)
      a(0.017, 59, 980, 1.38, 1.91)
      for (let i = 0; i < 18; i++) {
        const t = 0.023 + rand() ** 2 * 0.376
        r(t, 332 + rand() * 890, 83 + 173 * rand(), 0.011, 0.174, 0.133)
        a(t, 1420, 5300, 0.083, 0.376)
      }
    },
    0.365,
    0.138,
  )
  seed = environmentSeed
  const steps = Array.from({ length: 6 }, () =>
    bake(0.47, (r, a) => {
      const heel = 0.016 + rand() * 0.034
      a(0, 550, 4800, 0.155, 0.43)
      a(heel, 190, 1130, 0.22, 0.57)
      r(0, 117 + rand() * 31, 51 + rand() * 8, 0.014, 0.345, 0.45, 0.003, 0.18)
      r(heel, 174, 94, 0.02, 0.28, 0.22, 0.003, 0.07)
      for (let i = 0; i < 12; ++i)
        a(rand() * 0.145, 1300, 6800, 0.038, 0.13 + rand() * 0.12)
      a(0.087, 950, 2400, 0.24, 0.18, 0.03)
    }),
  )
  const swaps = [420, 275, 610, 525, 190, 121].map((f, index) =>
    bake(
      0.54,
      (r, a) => {
        a(0, 100, 1400, 0.29, 1.1, 0.013)
        r(0.016, 265, 115, 0.027, 0.19, 0.35)
        a(0.06, 1500, 6000, 0.085, 0.41)
        a(0.159, 240, 5900, 0.108, 0.64)
        r(0.16, 416, 116, 0.016, 0.213, 0.42, 0.001, 0.27)
        r(0.203, f * 0.7, f, 0.012, 0.285, 0.151, 0.012)
        r(0.267, f * 1.45, f * 1.5, 0.008, 0.195, 0.076)
        if (index === 3)
          for (let j = 0; j < 5; j++)
            a(0.22 + j * 0.036, 1380, 4700, 0.046, 0.17)
        if (index === 4) r(0.09, 240, 53, 0.06, 0.37, 0.49, 0.004, 0.37)
        if (index === 5) r(0.06, 276, 49, 0.117, 0.45, 0.35, 0.053, 0.42)
      },
      0.09,
    ),
  )
  const cool = bake(1.69, (r, a) => {
    r(0, 690, 97, 0.117, 0.83, 0.22, 0.016)
    a(0, 1400, 6900, 0.32, 0.53)
    a(0.06, 490, 4100, 1.61, 0.76, 0.097)
    a(0.22, 200, 1640, 1.36, 0.63, 0.21)
    r(1.21, 260, 82, 0.023, 0.26, 0.32)
    a(1.21, 370, 5500, 0.15, 0.47)
  })
  const hit = bake(
    0.36,
    (r, a) => {
      a(0, 1600, 8100, 0.11, 0.92)
      r(0, 870, 193, 0.006, 0.13, 0.57)
      r(0.011, 1480, 1130, 0.044, 0.195, 0.15)
      a(0.025, 250, 1380, 0.24, 0.69)
    },
    0.08,
  )
  const surge = bake(
    1.88,
    (r, a) => {
      r(0, 179, 38, 0.085, 1.22, 0.98, 0.003, 0.29)
      r(0.021, 320, 84, 0.03, 0.92, 0.53)
      r(0.07, 150, 586, 0.46, 1.56, 0.27, 0.124)
      a(0, 200, 4990, 0.34, 0.91)
      a(0.036, 160, 1700, 1.42, 1.47, 0.18)
    },
    0.29,
    0.196,
  )
  const hand = [390, 226, 525, 613, 137, 105].map((f, k) =>
    bake(0.69, (r, a, w) => {
      a(0, 310, 1870, 0.17, 0.62, 0.008)
      r(0.028, 223, 131, 0.02, 0.16, 0.28, 0.004, 0.21)
      a(0.066, 1320, 7420, 0.054, 0.34)
      r(0.069, f * 2, f, 0.032, 0.39, 0.16, 0.004, 0.21)
      if (k === 5) voice(w, 0.078, 0.47, 65, 95, [309, 705, 1830], 0.18, 0.32)
      else if (k === 4) r(0.14, 171, 79, 0.015, 0.33, 0.38)
      else a(0.085, 740, 3430, 0.43, 0.34, 0.024)
    }),
  )
  const calls = [
    // Hollow. A syllable caught behind a leaking mask.
    bake(
      1.84,
      (r, a, w) => {
        a(0, 350, 2650, 1.19, 0.44, 0.093)
        voice(w, 0.036, 0.77, 99, 56, [315, 858, 2020], 0.68, 0.51, 0.63)
        voice(w, 0.81, 0.56, 74, 45, [283, 680, 1690], 0.52, 0.59)
        r(0.061, 208, 104, 0.097, 0.62, 0.18, 0.031, 0.28)
      },
      0.33,
      0.138,
    ),
    // Raker. An inhaled rasp, then the claws snap twice.
    bake(
      1.21,
      (r, a, w) => {
        a(0.003, 1400, 5670, 0.85, 0.96, 0.139)
        voice(w, 0.035, 0.54, 153, 275, [710, 1310, 2430], 0.59, 0.49, 1.6)
        for (const t of [0.52, 0.62]) {
          r(t, 1340, 312, 0.007, 0.12, 0.34)
          a(t, 570, 6400, 0.082, 0.63)
        }
      },
      0.29,
      0.131,
    ),
    // Bellwether. One low distorted bell through the pressure hull.
    bake(
      2.52,
      (r, a, w) => {
        voice(w, 0.061, 1.56, 71, 37, [180, 392, 764], 0.75, 0.29, 0.49)
        for (const f of [51, 78, 118, 174, 284, 383]) {
          r(0, f * 1.06, f, 0.131, 2.3, (0.26 * 62) / f, 0.023, 0.17)
        }
        a(0, 110, 1140, 1.39, 0.78, 0.042)
      },
      0.3,
      0.221,
    ),
  ]
  const lunges = [
    bake(
      0.83,
      (r, a, w) => {
        voice(w, 0, 0.45, 74, 167, [520, 785, 1860], 0.79, 0.44, 1.4)
        a(0.03, 470, 2510, 0.52, 0.56, 0.056)
      },
      0.18,
    ),
    bake(
      0.64,
      (r, a, w) => {
        voice(w, 0, 0.32, 287, 109, [420, 1340, 2930], 0.73, 0.32)
        for (const t of [0.01, 0.049, 0.078]) a(t, 1150, 6800, 0.115, 0.65)
      },
      0.15,
    ),
    bake(
      0.91,
      (r, a, w) => {
        voice(w, 0, 0.62, 53, 89, [221, 419, 784], 0.84, 0.38)
        r(0.033, 134, 54, 0.12, 0.78, 0.58, 0.017, 0.35)
        a(0, 110, 1410, 0.72, 0.76, 0.037)
      },
      0.2,
    ),
  ]
  const feet = [
    // Hollow alternates a heavy boot and the scrape of its dragging foot.
    [
      bake(0.4, (r, a) => {
        r(0, 151, 61, 0.026, 0.32, 0.68, 0.002, 0.31)
        a(0, 330, 2070, 0.25, 0.84)
        r(0.043, 419, 181, 0.021, 0.17, 0.21)
      }),
      bake(0.49, (r, a) => {
        a(0, 510, 3820, 0.47, 1.09, 0.049)
        a(0.076, 145, 810, 0.33, 0.71)
        r(0.1, 116, 81, 0.02, 0.24, 0.27)
      }),
    ],
    [0.0, 0.024].map((t) =>
      bake(0.26, (r, a) => {
        for (const j of [0, 0.018, 0.047 + t]) {
          a(j, 750, 4910, 0.074, 0.53)
          r(j, 550, 103, 0.009, 0.144, 0.28, 0.001, 0.31)
        }
      }),
    ),
    [84, 109].map((f) =>
      bake(
        0.81,
        (r, a) => {
          r(0, f * 2, 46, 0.044, 0.73, 0.84, 0.003, 0.28)
          r(0.041, 277, 89, 0.026, 0.39, 0.42)
          a(0, 72, 930, 0.54, 1.27)
          a(0.087, 500, 2850, 0.21, 0.72)
        },
        0.24,
        0.13,
      ),
    ),
  ]
  // Thermal fracture and a burst of damaged carrier, tied to the mission.
  const crack = bake(
    1.94,
    (r, a) => {
      for (const t of [0, 0.049, 0.126, 0.158, 0.31, 0.49, 0.78]) {
        a(t, 460, 4840, 0.116, 0.66 / (1 + t))
        r(t, 740 + 1061 * t, 102, 0.032, 0.351, 0.33 / (1 + 3 * t), 0.001, 0.17)
      }
      r(0.038, 131, 39, 0.182, 1.55, 0.62, 0.012, 0.29)
    },
    0.39,
    0.189,
  )
  const transmission = bake(
    1.89,
    (r, a, w) => {
      for (const t of [0, 0.06, 0.19, 0.207, 0.57, 0.86, 0.938, 1.21, 1.269]) {
        a(t, 610, 3670, 0.18, 0.67, 0.003)
        r(t, 440, 105, 0.014, 0.13, 0.18)
      }
      voice(w, 0.146, 0.37, 162, 123, [415, 1270, 2050], 0.29, 0.49)
      voice(w, 0.58, 0.21, 143, 175, [657, 990, 1710], 0.32, 0.55)
      voice(w, 0.834, 0.4, 123, 85, [422, 811, 1780], 0.35, 0.43)
      a(0.02, 970, 2010, 1.6, 0.57, 0.015)
    },
    0.12,
  )
  const inhale = bake(2.17, (r, a, w) => {
    a(0, 245, 1320, 1.37, 0.97, 0.207)
    a(0.12, 680, 2510, 1.08, 0.48, 0.24)
    a(0.73, 171, 915, 1.55, 1.07, 0.19)
    a(0.82, 315, 1760, 1.32, 0.74, 0.23)
    voice(w, 0.72, 0.61, 109, 79, [221, 481, 883], 0.095, 0.75)
  })
  const heart = bake(0.57, (r, a) => {
    r(0, 109, 54, 0.016, 0.33, 0.69, 0.008, 0.18)
    r(0.168, 124, 63, 0.014, 0.26, 0.38, 0.008, 0.19)
    a(0, 68, 296, 0.32, 0.38, 0.009)
  })
  // Close mic. Filter the noise into the tiny chamber behind the recorder
  // grille. Its resonance briefly changes as the strap rubs against the shell.
  function friction(
    w,
    onset,
    length,
    low,
    high,
    amplitude,
    softness,
    grain = 0,
  ) {
    let a = 0,
      b = 0,
      env = 0,
      band = 0
    const from = Math.floor(onset * rate),
      n = Math.min(w.length - from, Math.floor(length * rate))
    const cutoff = 1 - Math.exp((-tau * low) / rate)
    for (let j = 0; j < n; j++) {
      if ((j & 31) === 0) {
        const t = j / n,
          v = Math.sin(t * Math.PI)
        env =
          amplitude *
          v *
          v *
          (1 + grain * Math.sin(49 * t) + 0.08 * Math.sin(93 * t))
        band =
          1 - Math.exp((-tau * high * (softness + (1 - softness) * v)) / rate)
      }
      const source = rand() * 2 - 1
      a += band * (source - a)
      b += cutoff * (source - b)
      w[from + j] += (a - b) * env
    }
  }
  // Buckle and webbing shift in two directions on each step. The final
  // movement is the camera pulling back against its rubber isolator.
  const cloth = [0, 0.024, 0.039, 0.011].map((skew, idx) =>
    bake(0.43, (r, a, w) => {
      friction(w, 0, 0.186 + skew, 265, 3550, 0.24, 0.32, 0.22)
      friction(w, 0.099 + skew, 0.235, 130, 1040, 0.31, 0.49, 0.31)
      for (let j = 0; j < 7; j++)
        a(0.026 + rand() * 0.14, 1220, 3410, 0.024, 0.134, 0.002)
      if (idx % 2 === 0) {
        r(0.091 + skew, 356, 207, 0.004, 0.059, 0.146, 0.002, 0.12)
        a(0.09 + skew, 920, 5820, 0.044, 0.23)
      }
      r(0.012, 107, 47, 0.012, 0.185, 0.117, 0.008, 0.18)
    }),
  )
  const valve = bake(0.7, (r, a, w) => {
    friction(w, 0.03, 0.35, 90, 1620, 0.36, 0.45, 0.23)
    a(0.022, 1100, 3460, 0.043, 0.65)
    r(0.023, 284, 134, 0.012, 0.142, 0.25, 0.002, 0.22)
    r(0.138, 193, 91, 0.017, 0.16, 0.19)
    friction(w, 0.2, 0.38, 610, 2500, 0.11, 0.31)
  })
  const calmBreath = bake(3.64, (r, a, w) => {
    friction(w, 0.016, 1.18, 425, 2100, 0.183, 0.41, 0.021)
    friction(w, 0.26, 0.92, 116, 680, 0.21, 0.47, 0.026)
    friction(w, 1.37, 1.79, 152, 1040, 0.24, 0.32, 0.023)
    friction(w, 1.42, 1.01, 440, 1470, 0.19, 0.47, 0.049)
    friction(w, 1.51, 0.67, 35, 165, 0.43, 0.52, 0.084)
    r(1.31, 202, 114, 0.018, 0.105, 0.07, 0.003, 0.18)
    a(1.318, 1700, 4200, 0.113, 0.093)
  })
  // A pressure plate rattles through the bulkhead, with irregular hard
  // return paths from the floor and the opposite wall.
  const contact = bake(
    2.26,
    (r, a, w) => {
      for (const [at, gain] of [
        [0, 1],
        [0.053, 0.28],
        [0.098, 0.23],
        [0.23, 0.49],
        [0.711, 0.81],
        [0.825, 0.12],
      ]) {
        r(at, 162, 97, 0.016, 0.79, 0.45 * gain, 0.004, 0.18)
        r(at, 342, 245, 0.014, 0.47, 0.27 * gain, 0.002, 0.13)
        r(at, 415, 404, 0.035, 0.85, 0.11 * gain, 0.005, 0.09)
        a(at, 94, 1280, 0.133, 0.48 * gain)
      }
      friction(w, 0.351, 0.91, 116, 693, 0.21, 0.42, 0.33)
    },
    0.31,
    0.164,
  )
  // The release and travel time are tied to the 1.5-second emergence cue.
  // Each door receives a slightly different resonant panel and motor load.
  const shutters = [119, 144, 85].map((f, k) =>
    bake(
      2.15,
      (r, a, w) => {
        for (const [at, power] of [
          [0, 0.83],
          [0.072, 0.58],
          [1.375, 1],
          [1.444, 0.41],
        ]) {
          r(at, 370, f, 0.011, 0.288, 0.56 * power, 0.002, 0.24)
          r(at + 0.016, 173, 57, 0.031, 0.49, 0.54 * power, 0.007, 0.16)
          a(at, 450, 3670, 0.136, 0.87 * power)
          r(at + 0.006, 713, f * 3.06, 0.028, 0.29, 0.136 * power)
        }
        a(0.046, 1190, 6940, 1.44, 0.98, 0.058)
        friction(w, 0.051, 0.8, 230, 1060, 0.46, 0.52, 0.06)
        friction(w, 0.09, 1.26, 97, 675, 0.66, 0.31, 0.18)
        friction(w, 0.32, 1.08, 1320, 4980, 0.21, 0.32, 0.25)
        let axle = 0
        for (let j = 0; j < rate * 1.09; j++) {
          const t = j / (rate * 1.09),
            gain = Math.min(1, t * 5, (1 - t) * 6)
          axle +=
            (tau *
              f *
              (0.7 +
                0.4 * gain +
                0.03 * Math.sin(21 * t) +
                0.025 * Math.sin(97 * t))) /
            rate
          const motor =
            Math.sin(axle) * 0.101 +
            0.047 * Math.sin(2.075 * axle) +
            0.019 * Math.sin(5.01 * axle)
          w[Math.floor(0.272 * rate) + j] +=
            gain * motor * (1 + 0.23 * Math.sin(85 * t))
        }
        for (let j = 0; j < 15; j++) {
          const t = 0.272 + j * 0.068 + 0.019 * rand()
          a(t, 480, 2210, 0.067, 0.34)
          r(t, f * 1.73, f, 0.009, 0.133, 0.171)
        }
        if (k === 2) r(0.836, 72, 51, 0.15, 0.834, 0.253, 0.067, 0.32)
      },
      0.165,
      0.117,
    ),
  )
  // Recessed rotating evacuation horn. A slow opening, slight detuning
  // and a long return from the ice separate it from local warning cues.
  const distant = bake(
    5.18,
    (r, a, w) => {
      let phase = 0,
        phaseB = 0
      for (let j = 0; j < rate * 4.2; j++) {
        const t = j / rate
        const speed = clamp01(t / 0.79) * clamp01((4.2 - t) / 1.62)
        const level = (0.5 - 0.49 * Math.cos(3.9 * t)) * speed * speed
        phase += (tau * (109 + 141 * speed + 2.1 * Math.sin(6.4 * t))) / rate
        phaseB += (tau * (122 + 173 * speed + 1.1 * Math.sin(6.7 * t))) / rate
        w[j] +=
          level *
          (0.19 * Math.sin(phase) +
            0.129 * Math.sin(phaseB) +
            0.058 * Math.sin(phase * 2.01))
      }
      friction(w, 0.11, 3.6, 129, 911, 0.13, 0.56)
    },
    0.47,
    0.264,
  )
  function clamp01(x) {
    return Math.min(1, Math.max(0, x))
  }
  const out = ctx.createGain()
  out.gain.value = 0
  // The native graph gently rolls off extremes like an enclosed mic.
  // Offline PCM replay also works with gain and pan nodes alone.
  let tail = out
  if (ctx.createBiquadFilter) {
    for (const [type, freq, q] of [
      ['highpass', 39, 0.62],
      ['lowpass', 6740, 0.71],
    ]) {
      const filter = ctx.createBiquadFilter()
      filter.type = type
      filter.frequency.value = freq
      filter.Q.value = q
      tail.connect(filter)
      tail = filter
    }
  }
  if (ctx.createDynamicsCompressor) {
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -7
    limit.knee.value = 5
    limit.ratio.value = 12
    limit.attack.value = 0.002
    limit.release.value = 0.115
    tail.connect(limit)
    tail = limit
  }
  tail.connect(ctx.destination)
  let active = false,
    bootSide = -1,
    nextBreath = 0,
    nextPulse = 0,
    nextCry = 0,
    nextWarn = 0,
    nextIce = 0,
    nextMix = 0,
    nextHit = 0,
    nextConfirm = 0,
    nextFinal = 0,
    nextBurst = 0,
    reflectionSide = -1
  let stageIndex = 0,
    stageGain = 0,
    stageTime = 0,
    lastClock = -1,
    lastHatch = -10,
    nextDistant = 0,
    nextContact = 0,
    foleyAt = 0,
    effort = 0,
    woundLevel = 0,
    moving = false,
    lastMovement = -1,
    clothIndex = 0,
    warningCount = 0
  const nextFoe = [0, 0, 0],
    side = [0, 0, 0],
    voices = new Set()
  const clamp = (v) => Math.min(1, Math.max(0, +v || 0))
  const species = (k) => (k >= 4 ? k - 4 : k)
  function play(buffer, power, drift = 0.045, pan = 0, pitch = 1) {
    if (!active || !buffer) return
    const src = ctx.createBufferSource(),
      level = ctx.createGain()
    src.buffer = buffer
    src.playbackRate.value = pitch * (1 + (rand() * 2 - 1) * drift)
    level.gain.value = power
    src.connect(level)
    if (pan && ctx.createStereoPanner) {
      const pos = ctx.createStereoPanner()
      pos.pan.value = Math.max(-1, Math.min(1, pan))
      level.connect(pos)
      pos.connect(out)
    } else level.connect(out)
    voices.add(src)
    src.onended = () => voices.delete(src)
    src.start()
  }

  // Asynchronous loops create moving air without a per-frame audio update.
  const beds = []
  function bed(seconds, cycles, pan) {
    const n = seconds * rate,
      sound = ctx.createBuffer(1, n, rate),
      data = sound.getChannelData(0)
    let low = 0,
      high = 0,
      amp = 0
    for (let i = 0; i < n; i++) {
      const noise = rand() * 2 - 1
      low += 0.022 * (noise - low)
      high += 0.126 * (noise - high)
      const theta = (tau * i) / n
      if (i % 128 === 0)
        amp = 0.032 + 0.015 * Math.sin(2 * theta) + 0.011 * Math.cos(5 * theta)
      data[i] =
        ((high - low) * amp +
          0.005 * Math.sin(theta * cycles) +
          0.0024 * Math.sin(theta * (cycles * 2 + 1))) *
        Math.min(1, i / 5000, (n - i) / 5000)
    }
    return { sound, pan }
  }
  // Prime-length drifting hum and two beating resonances ride underneath
  // the wind. All frequencies use complete cycles at the loop boundary.
  function drone(seconds, frequencies, pan, base) {
    const n = seconds * rate,
      sound = ctx.createBuffer(1, n, rate),
      data = sound.getChannelData(0)
    for (let k = 0; k < frequencies.length; k++) {
      const f = frequencies[k],
        gain = 0.093 / (1 + k * 0.64)
      const omega = (tau * Math.round(seconds * f)) / n
      // Use an oscillator recurrence for long clips.
      let last = -Math.sin(omega),
        current = 0
      const coef = 2 * Math.cos(omega)
      for (let i = 0; i < n; i++) {
        data[i] += current * gain
        let next = current * coef - last
        last = current
        current = next
      }
    }
    let amount = 0
    for (let i = 0; i < n; i++) {
      if (!(i % 128))
        amount =
          0.67 +
          0.17 * Math.sin((tau * i * 2) / n) +
          0.16 * Math.sin((tau * i * 3) / n)
      data[i] = Math.tanh(data[i] * 2.6) * amount
    }
    const trim = ctx.createGain()
    trim.gain.value = base
    trim.connect(out)
    return { sound, pan, trim, base }
  }
  const pressure = drone(7, [47.1, 48.5, 95.2, 141.3, 243.8], -0.19, 0.048)
  const wire = drone(11, [113.6, 117.1, 230.5, 351.9, 474.2], 0.26, 0.004)
  const loops = [bed(9, 491, -0.69), bed(13, 1061, 0.69), pressure, wire]
  function setActive(enabled) {
    if (active === !!enabled) return
    active = !!enabled
    out.gain.setTargetAtTime(
      active ? 0.7 : 0,
      ctx.currentTime,
      active ? 0.045 : 0.019,
    )
    if (!active) {
      for (const voice of beds) voice.stop(ctx.currentTime + 0.11)
      for (const voice of voices) voice.stop?.(ctx.currentTime + 0.11)
      voices.clear()
      for (const ambient of [pressure, wire])
        ambient.trim.gain.setTargetAtTime(ambient.base, ctx.currentTime, 0.075)
      beds.length = 0
      return
    }
    nextConfirm = nextFinal = nextBurst = 0
    nextFoe.fill(0)
    side.fill(0)
    nextBreath = nextPulse = nextCry = nextWarn = nextMix = 0
    nextIce = ctx.currentTime + 12
    lastClock = -1
    lastHatch = -10
    stageIndex = 0
    stageGain = 0
    nextBreath = ctx.currentTime + 0.21
    nextContact = ctx.currentTime + 3.82
    nextDistant = 0
    warningCount = 0
    foleyAt = 0
    moving = false
    effort = 0
    woundLevel = 0
    lastMovement = -1
    clothIndex = 0
    for (const { sound, pan, trim } of loops) {
      const src = ctx.createBufferSource()
      src.buffer = sound
      src.loop = true
      if (ctx.createStereoPanner) {
        const pos = ctx.createStereoPanner()
        pos.pan.value = pan
        src.connect(pos)
        pos.connect(trim || out)
      } else src.connect(trim || out)
      src.start(0, rand() * sound.duration)
      beds.push(src)
    }
  }
  return {
    setActive,
    hatch(kind, distance = 10, pan = 0) {
      if (!active) return
      const now = ctx.currentTime,
        k = species(kind)
      if (now - lastHatch < 0.25) return
      const crowd = now - lastHatch < 1.46 ? 0.63 : 1
      lastHatch = now
      play(
        shutters[k],
        (0.63 * crowd) / (1 + 0.07 * Math.max(0, distance)),
        0.012,
        pan,
      )
      nextContact = now + 10
      nextIce = now + 8
    },
    tension(stage, time, velocity = 0) {
      if (!active) return
      const now = ctx.currentTime
      const lvl = Math.min(4, Math.max(0, stage | 0))
      if (lastClock < 0 || time < lastClock || stageIndex !== lvl) {
        const resume = lastClock < 0 && time > 0.4
        stageTime = time
        stageIndex = lvl
        nextDistant = now + (resume ? 4 : 2.45)
        if (!resume && lvl === 0) play(valve, 0.21, 0.017, 0.095)
        if (lvl > 0) nextContact = now + 7.2
      }
      const dt =
        lastClock < 0 ? 0 : Math.min(0.25, Math.max(0, time - lastClock))
      lastClock = time
      stageGain +=
        ([0, 0.2, 0.47, 0.74, 1][lvl] - stageGain) * (1 - Math.exp(-dt * 0.46))
      effort +=
        (clamp(velocity) - effort) *
        (1 - Math.exp(-dt * (velocity > 0.23 ? 0.86 : 0.32)))
      if (moving && velocity < 0.13 && now - lastMovement > 0.51) {
        moving = false
        if (foleyAt < now) play(cloth[2], 0.17, 0.061, 0.12, 0.76)
      }
      if (!moving && velocity > 0.23) {
        moving = true
        lastMovement = now
        play(cloth[3], 0.144, 0.044, -0.16, 0.92)
        foleyAt = now + 0.21
      }
      if (woundLevel <= 0.02 && now >= nextBreath) {
        const pace = 0.87 + 0.33 * effort + 0.15 * stageGain
        play(
          calmBreath,
          0.159 + 0.165 * effort + 0.056 * stageGain,
          0.022,
          -0.055,
          pace,
        )
        nextBreath = now + 3.91 / pace + 0.18 * Math.sin(time * 0.8)
      }
      // A first quiet knock, greater separation between later contacts, then
      // the emergency siren becomes more frequent as the outpost fails.
      if (
        now >= nextContact &&
        now - lastHatch > 2.3 &&
        time - stageTime > 1.82
      ) {
        play(
          contact,
          0.126 + 0.052 * stageGain,
          0.04,
          Math.sin(time * 0.39) * 0.77,
          0.95,
        )
        nextContact = now + 17.4 - 4.2 * stageGain
      }
      if (lvl >= 2 && now >= nextDistant && now - lastHatch > 1.42) {
        const direction = warningCount++ % 2 === 0 ? 0.53 : -0.39
        play(distant, [0, 0, 0.067, 0.098, 0.147][lvl], 0.013, direction)
        nextDistant = now + [0, 0, 18.67, 12.33, 7.4][lvl]
      }
    },
    step(sprint) {
      play(
        pick(steps),
        sprint ? 0.37 : 0.24,
        0.084,
        (bootSide *= -1) * 0.15,
        sprint ? 1.06 : 1,
      )
      if (ctx.currentTime >= foleyAt) {
        play(
          cloth[clothIndex++ % 4],
          sprint ? 0.22 : 0.156,
          0.085,
          bootSide * 0.09,
          sprint ? 1.09 : 0.93,
        )
        foleyAt = ctx.currentTime + 0.148
      }
    },
    shot(mode) {
      if (!active) return
      const power = [0.63, 0.73, 0.73, 0.69, 0.68, 0.72][mode]
      play(bursts[mode], power, mode === 0 ? 0.053 : 0.032)
      reflectionSide *= -1
      play(returns[mode], power * 0.45, 0.028, reflectionSide * 0.69, 0.97)
    },
    confirm(mode, killed = false, pan = 0, distance = 0) {
      if (!active) return
      const now = ctx.currentTime
      // Resolve multi-contact chains once. A kill can upgrade a regular hit.
      if (now < (killed ? nextFinal : nextConfirm)) return
      nextConfirm = now + (killed ? 0.098 : 0.055)
      if (killed) nextFinal = now + 0.109
      const level = (killed ? 0.55 : 0.43) / (1 + 0.21 * clamp(distance / 20))
      play(
        confirmations[killed ? 1 : 0],
        level,
        0.022,
        pan * 0.36,
        mode === 5 ? 0.9 : 1,
      )
    },
    burst(mode, distance = 0, pan = 0) {
      if (!active || ctx.currentTime < nextBurst) return
      nextBurst = ctx.currentTime + 0.141
      play(
        collapse,
        0.69 / (1 + 0.64 * clamp(distance / 19)),
        0.028,
        pan * 0.76,
        mode === 4 ? 1 : 0.83,
      )
    },
    swap(mode) {
      play(swaps[mode], 0.49, 0.03)
    },
    vent() {
      play(cool, 0.46, 0.04)
    },
    impact() {
      if (ctx.currentTime >= nextHit) {
        nextHit = ctx.currentTime + 0.07
        play(hit, 0.24, 0.17)
      }
    },
    wave() {
      play(surge, 0.73, 0.016)
    },
    inspect(mode) {
      play(hand[mode], 0.48, 0.02, 0.17)
    },
    radio(index = 0) {
      if (stageIndex === 0 && lastClock < 1) {
        play(transmission, 0.099, 0.01, -0.11, 0.91)
        return
      }
      play(
        transmission,
        0.51,
        0.014,
        0,
        [0.97, 0.88, 1.06, 0.78][index % 4] || 1,
      )
      play(crack, 0.31, 0.066, index % 2 ? 0.64 : -0.64)
      nextIce = ctx.currentTime + 13
    },
    alert(kind, distance = 10, pan = 0) {
      const k = species(kind)
      if (!active || ctx.currentTime < nextCry) return
      nextCry = ctx.currentTime + (k === 2 ? 1.6 : 0.96)
      play(calls[k], 0.68 / (1 + 0.052 * distance), 0.057, pan)
    },
    attack(kind, distance = 2, pan = 0) {
      if (!active || ctx.currentTime < nextWarn) return
      nextWarn = ctx.currentTime + 0.154
      play(lunges[species(kind)], 0.68 / (1 + 0.143 * distance), 0.065, pan)
    },
    foe(distance, pan, kind) {
      const k = species(kind)
      if (!active || distance > 22 || ctx.currentTime < nextFoe[k]) return
      nextFoe[k] = ctx.currentTime + [0.16, 0.111, 0.23][k]
      const level = [0.56, 0.55, 0.68][k] / (1 + distance * 0.29)
      play(feet[k][side[k]], level, 0.084, pan)
      side[k] ^= 1
    },
    status(hpFraction, dangerFraction) {
      if (!active) return
      const time = ctx.currentTime
      if (time < nextMix) return
      nextMix = time + 0.048
      const wound = clamp((0.57 - clamp(hpFraction)) / 0.49),
        danger = clamp(dangerFraction)
      woundLevel = wound
      pressure.trim.gain.setTargetAtTime(
        pressure.base +
          0.089 * stageGain +
          (0.092 + 0.058 * stageGain) * danger,
        time,
        0.32,
      )
      wire.trim.gain.setTargetAtTime(
        wire.base + 0.049 * stageGain + 0.09 * danger * danger,
        time,
        0.38,
      )
      if (wound > 0.02 && time >= nextBreath) {
        nextBreath = time + 2.45 - wound * 0.61
        play(inhale, 0.052 + wound * 0.58, 0.031, -0.07, 0.92 + 0.23 * wound)
      }
      if ((wound > 0.19 || danger > 0.87) && time >= nextPulse) {
        nextPulse = time + 1.03 - 0.36 * wound - 0.09 * danger
        play(heart, 0.12 * wound + 0.089 * danger, 0.023, -0.08)
      }
      if (time >= nextIce && danger < 0.47) {
        // The ice fractures during lulls, leaving room for threat warnings.
        nextIce = time + 19
        play(crack, 0.123, 0.041, Math.sin(time * 0.26) * 0.8, 0.72)
      }
    },
  }
}
