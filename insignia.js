// Perk marks share a 100-unit die. Holes use even-odd fill so the transparent
// areas leave the underlying bodycam image (or selection panel) untouched.
function perkInsignia(c, id, x, y, size, color = '#77e9ff') {
  const fine = size >= 42,
    rad = Math.PI / 180
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  c.lineCap = 'butt'
  c.lineJoin = 'bevel'
  const edge = '#f1ffffd9',
    facet = '#03152769',
    dark = '#03111ba6',
    lit = '#f7ffff66'
  let metal = color
  if (fine) {
    metal = c.createLinearGradient(-12, -47, 9, 48)
    metal.addColorStop(0, '#ebffff')
    metal.addColorStop(0.24, color)
    metal.addColorStop(0.55, color)
    metal.addColorStop(0.57, color + 'd8')
    metal.addColorStop(0.86, color)
    metal.addColorStop(1, color + 'bf')
  }
  const path = (points) => {
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2)
      c.lineTo(points[i], points[i + 1])
  }
  const cut = (plate, fill = metal, ...holes) => {
    c.beginPath()
    path(plate)
    c.closePath()
    for (const h of holes) {
      path(h)
      c.closePath()
    }
    c.fillStyle = fill
    c.fill('evenodd')
  }
  const etch = (stroke, ink = edge, width = 1) => {
    c.beginPath()
    path(stroke)
    c.strokeStyle = ink
    c.lineWidth = width
    c.stroke()
  }
  const around = (n, draw) => {
    c.save()
    for (let i = 0; i < n; i++) {
      draw(i)
      c.rotate((2 * Math.PI) / n)
    }
    c.restore()
  }
  const mirror = (draw) => {
    c.save()
    draw()
    c.scale(-1, 1)
    draw()
    c.restore()
  }
  const hex = (r) => [
    r,
    0,
    r * 0.5,
    r * 0.866,
    -r * 0.5,
    r * 0.866,
    -r,
    0,
    -r * 0.5,
    -r * 0.866,
    r * 0.5,
    -r * 0.866,
  ]
  const arc = (x, y, r, a, b, w, fill = metal) => {
    c.beginPath()
    c.arc(x, y, r, a * rad, b * rad)
    c.lineWidth = w
    c.strokeStyle = fill
    c.stroke()
  }

  switch (id) {
    case 'aftershock': {
      // Split pressure waves and a white-hot fracture front.
      around(2, () => {
        arc(0, 0, 27, -75, -67, 4)
        arc(0, 0, 27, -23, -16, 4)
        arc(0, 0, 28, 34, 48, 4)
        arc(0, 0, 40, -25, -8, 7)
        arc(0, 0, 40, 12, 42, 7)
        cut([4, -18, 31, -39, 24, -24, 36, -27, 12, -9])
        cut([-10, -13, -24, -33, -11, -23])
        if (fine) {
          arc(0, 0, 46.5, -20, -7, 1.15)
          arc(0, 0, 46.5, 14, 39, 1.15)
          cut([13, -12, 27, -32, 21, -21, 27, -22], facet)
          cut([36, -26, 44, -23, 40, -32], color)
          cut([25, 7, 30, 9, 22, 10], color)
          etch([4, -18, 30, -38])
        }
      })
      cut([
        0, -50, 6, -12, 17, -15, 13, -7, 50, 0, 13, 5, 22, 21, 6, 13, 0, 50, -6,
        12, -17, 15, -13, 7, -50, 0, -13, -5, -22, -21, -6, -13,
      ])
      if (fine) {
        cut([0, -44, 0, 0, -5, -10], lit)
        cut([8, 1, 42, 0, 11, 4], facet)
        cut([0, 0, 6, 12, 0, 44], facet)
        cut([0, -20, 3, -4, 24, 0, 3, 4, 0, 20, -3, 4, -24, 0, -3, -4], edge)
      }
      break
    }
    case 'rime': {
      around(6, () => {
        cut([
          0, -49, 7, -37, 4, -25, 14, -32, 12, -22, 4, -16, 4, -10, 0, -7, -4,
          -10, -4, -16, -12, -22, -14, -32, -4, -25, -7, -37,
        ])
        if (fine) {
          cut([0, -48, 7, -37, 4, -25, 0, -11], facet)
          cut([0, -47, 0, -19, -5, -36], lit)
          cut([4, -16, 12, -22, 14, -32, 6, -19], facet)
          etch([-12, -29, -10, -23, -3, -18], lit, 1.3)
          cut([9, -36, 11, -42, 15, -39], color)
        }
      })
      cut(hex(14), metal, hex(6))
      if (fine) cut(hex(2.3), edge)
      break
    }
    case 'reclaim': {
      // A pair of ratcheting return arrows, with a suit-repair glyph.
      around(2, () => {
        cut([
          -42, 6, -42, -22, -4, -44, 25, -27, 25, -35, 42, -12, 14, -13, 19,
          -18, -4, -31, -31, -15, -31, 6,
        ])
        if (fine) {
          cut([-42, -22, -4, -44, -4, -38, -36, -18], lit)
          cut([-42, 6, -36, 1, -36, -18, -42, -22], facet)
          cut([25, -27, 25, -35, 42, -12], lit)
          etch([-40, -20, -4, -41, 21, -26], edge)
          etch([-27, -4, -27, -13, -17, -19], color, 1.2)
          etch([-38, 0, -33, 0], dark, 1.5)
        }
      })
      cut([
        -7, -21, 7, -21, 7, -7, 21, -7, 21, 7, 7, 7, 7, 21, -7, 21, -7, 7, -21,
        7, -21, -7, -7, -7,
      ])
      if (fine) {
        etch([-19, -5, -5, -5, -5, -19, 6, -19], edge, 1.7)
        etch([-19, 5, -5, 5, -5, 19, 5, 19, 5, 5, 19, 5, 19, -5], facet, 2)
      }
      break
    }
    case 'surge': {
      around(2, () => {
        cut([-17, -35, -30, -27, -45, 0, -30, 26, -24, 26, -24, 18, -35, 0])
        cut([-17, -20, -26, -5, -19, -11, -12, -23])
        if (fine) {
          etch([-31, -31, -48, 0, -35, 23], color, 1.4)
          cut([-45, 0, -35, 0, -30, 9, -40, 9], facet)
          etch([-39, -5, -34, -5], dark, 1.7)
          cut([-25, -35, -20, -42, -13, -42, -16, -39], color)
        }
      })
      cut([2, -48, 29, -48, 9, -11, 27, -11, -21, 49, -9, 10, -27, 10])
      if (fine) {
        cut([2, -48, 29, -48, 18, -42, 6, -42, -18, 4, -27, 10], lit)
        cut([-9, 10, -2, 4, -16, 39], facet)
        cut([-21, 49, 17, -5, 27, -11], facet)
        etch([-25, 9, 3, -46, 26, -46], edge)
        etch([5, -39, 12, -39], dark, 1.7)
        etch([2, -34, 9, -34], dark, 1.7)
      }
      break
    }
    case 'alloy': {
      // A folded breastplate over two articulated skirt plates.
      cut([-44, -34, 0, -46, 44, -34, 39, -11, 0, 12, -39, -11])
      if (fine) {
        cut([0, -46, 44, -34, 39, -11, 0, 12], facet)
        cut([-44, -34, 0, -46, 0, -39, -35, -29, -39, -11], lit)
        cut([0, -36, 27, -28, 23, -15, 0, 0, -23, -15, -27, -28], dark)
        cut([0, -31, 21, -25, 19, -18, 0, -6, -19, -18, -21, -25])
        cut([0, -31, 0, -6, -19, -18, -21, -25], lit)
        etch([-42, -33, 0, -44, 41, -33], edge)
        mirror(() => {
          etch([31, -26, 29, -17], dark, 2.8)
          etch([35, -25, 33, -16], dark, 2.8)
        })
      } else cut([-28, -29, 0, -37, 28, -29, 24, -23, 0, -29, -24, -23], dark)
      for (let i = 0; i < 2; i++) {
        c.save()
        c.translate(0, i * 19)
        const w = 39 - i * 6
        cut([-w, -5, 0, 18, w, -5, w - 4, 10, 0, 31, -w + 4, 10])
        if (fine) {
          cut([0, 18, w, -5, w - 4, 10, 0, 31], facet)
          etch([-w + 2, -2, 0, 20, w - 2, -2], edge, 1.4)
          etch([-w + 6, 8, 0, 28, w - 6, 8], facet, 1.5)
        }
        c.restore()
      }
      break
    }
    case 'sink': {
      around(6, () => {
        // Turbo vanes with a faceted inlet and scribed leading edge.
        cut([
          -3, -15, -22, -18, -30, -30, -25, -40, -10, -44, 8, -40, 3, -31, 1,
          -19,
        ])
        if (fine) {
          cut([-3, -15, -22, -18, -30, -30, -17, -23, 1, -19], facet)
          cut([-30, -30, -25, -40, -10, -44, 8, -40, -8, -38, -25, -34], lit)
          etch([-25, -31, -14, -28, -3, -27], dark, 2)
          etch([-22, -34, -10, -31, -3, -31], facet, 1.6)
          etch([-25, -39, -10, -43, 8, -40], edge)
        }
      })
      cut(hex(13), metal, hex(5.5))
      if (fine) {
        cut(hex(2.6), edge)
        etch([-11, 0, -5, -9, 5, -9, 11, 0], lit, 1.7)
      }
      break
    }
    case 'banshee': {
      // A broken faceplate in profile, screaming into two pressure fronts.
      cut(
        [
          -46, -11, -36, -29, -17, -40, 1, -34, 15, -19, 8, -10, 16, -1, 4, 6,
          0, 12, -12, 0, -17, 5, -12, 17, 4, 22, 10, 33, 0, 39, -21, 30, -31,
          13, -41, 10,
        ],
        metal,
        [-15, -12, 8, -22, 0, -10, -10, -6],
        [-1, -5, 5, -6, 8, -2, 1, 0],
      )
      cut([-45, 12, -35, 16, -27, 35])
      arc(-7, 0, 38, -35, 35, 7)
      arc(-7, 0, 52, -41, 41, 8)
      if (fine) {
        cut(
          [-45, -11, -36, -29, -17, -40, 1, -34, -19, -31, -29, -23, -33, -11],
          lit,
        )
        cut(
          [
            -45, -11, -33, -11, -26, 0, -15, -1, -25, 6, -32, 4, -23, 20, -31,
            13, -41, 10,
          ],
          facet,
        )
        etch([-42, -12, -34, -26, -16, -37, 0, -32], edge, 1.5)
        etch([-5, 4, -6, 1, -4, 4], dark, 1.7)
        etch([-13, 21, 0, 26, 4, 33], dark, 2)
        arc(-7, 0, 45, -21, 21, 1.5)
        cut([-21, -4, -23, 0, -29, -2, -30, -9], dark)
        etch([-25, 10, -19, 23, -13, 27], edge)
      }
      break
    }
    case 'reprieve': {
      c.translate(0, -4)
      cut([
        -44, -6, -44, -22, -31, -36, -14, -36, 0, -26, 14, -36, 31, -36, 44,
        -22, 44, -6, 34, -6, 34, -17, 26, -26, 16, -26, 0, -14, -16, -26, -26,
        -26, -34, -17, -34, -6,
      ])
      cut([-36, 12, -22, 12, 0, 32, 22, 12, 36, 12, 0, 46])
      cut([
        -49, 0, -22, 0, -13, -16, -4, 5, 6, -8, 13, 0, 49, 0, 46, 7, 10, 7, 6,
        3, -6, 20, -14, 0, -17, 7, -46, 7,
      ])
      if (fine) {
        cut(
          [
            -44, -22, -31, -36, -14, -36, 0, -26, 14, -36, 31, -36, 44, -22, 27,
            -31, 16, -31, 0, -20, -16, -31, -28, -31,
          ],
          lit,
        )
        cut([36, 12, 0, 46, 0, 32, 22, 12], facet)
        etch([-47, 1, -21, 1, -13, -13, -4, 8, 6, -6, 12, 1, 47, 1], edge, 1.8)
        etch([-27, 14, 0, 39, 27, 14], lit, 1.4)
      }
      break
    }
    case 'titan': {
      // Split occipital plates, hollow sockets and a sheared jaw.
      cut(
        [
          -44, -19, -35, -35, -14, -44, 3, -43, -9, -19, 0, -14, -13, 8, -5, 13,
          -11, 24, -5, 29, -10, 44, -19, 41, -23, 24, -36, 21, -40, 10, -36, 0,
        ],
        metal,
        [-34, -10, -13, -2, -18, 10, -29, 8, -34, 2],
      )
      cut(
        [
          11, -38, 29, -34, 42, -19, 38, 0, 42, 11, 35, 20, 21, 23, 18, 39, 0,
          45, 4, 28, -3, 23, 5, 10, -3, 6, 11, -17, 2, -21,
        ],
        metal,
        [12, -2, 34, -10, 33, 4, 27, 8, 17, 9],
        [10, 4, 14, 16, 7, 16],
      )
      cut([6, -45, 22, -47, 29, -40])
      cut([34, -38, 47, -34, 47, -23])
      cut([-47, 5, -44, 19, -49, 14])
      if (fine) {
        mirror(() => {
          cut([27, -33, 36, -22, 35, -18, 23, -20, 11, -10, 12, -18], facet)
          cut([38, 10, 35, 20, 21, 23, 18, 33, 17, 21, 26, 18, 30, 12], facet)
          etch([16, 28, 14, 41], dark, 2.1)
          etch([10, 29, 8, 44], dark, 2.1)
          etch([14, -4, 34, -12], edge, 2)
        })
        cut(
          [-44, -19, -35, -35, -14, -44, 3, -43, -23, -33, -37, -18, -36, 0],
          lit,
        )
        cut([11, -38, 29, -34, 42, -19, 22, -30, 8, -31], lit)
        etch([-42, -19, -34, -33, -14, -42, -2, -42], edge)
        etch([4, -22, 13, -18, -1, 5, 7, 9, -1, 23], edge, 1.45)
      }
      break
    }
  }
  c.restore()
}
