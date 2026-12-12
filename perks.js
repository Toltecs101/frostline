'use strict'
// The three banks are keyed to cores recovered, independent of relay order.
const perkBanks = [
  [
    [
      'aftershock',
      'Aftershock',
      'Kills blast nearby hosts for 2 damage within 4 m.',
      '#ff794b',
    ],
    ['rime', 'Rime', 'Hits slow movement by 50% for 1.5 seconds.', '#70e4ff'],
    [
      'reclaim',
      'Reclaim',
      'Each kill restores 8 extra points of suit integrity.',
      '#7ae6b4',
    ],
  ],
  [
    ['surge', 'Surge', 'All six weapons deal 25% more damage.', '#ffb25b'],
    [
      'alloy',
      'Alloy',
      'Gain 40 max suit integrity and take 15% less damage.',
      '#8baeff',
    ],
    [
      'sink',
      'Heat sink',
      'Build 30% less heat and cool 50% faster.',
      '#65dffa',
    ],
  ],
  [
    [
      'titan',
      'Titan breaker',
      'Deal 60% more damage to heavies and the Bellwether.',
      '#ff765b',
    ],
    [
      'reprieve',
      'Reprieve',
      'Survive one fatal hit with 60 integrity and a free wave.',
      '#ffcb72',
    ],
    [
      'banshee',
      'Banshee',
      'Waves deal double damage and recharge in 5 seconds.',
      '#c7a0ff',
    ],
  ],
].map((bank) =>
  bank.map(([id, name, description, color]) => ({
    id,
    name,
    description,
    color,
  })),
)
function loadPerk(index) {
  if (state !== 'upgrade' || boost.perks.length !== count - 1) return
  const card = perkBanks[count - 1]?.[index]
  if (!card) return
  boost.perks.push(card)
  boost[card.id] = true
  if (card.id === 'surge') boost.power = 1.25
  if (card.id === 'alloy') p.hp = p.max += 40
  if (card.id === 'sink') boost.cool = 1.5
  boost.since = time
  dialog.close()
  dialog.className = ''
  play()
  tone(340, 680, 0.145, 0.064, 'triangle')
  tone(512, 1024, 0.28, 0.034)
  say(
    card.name.toUpperCase() + '  /  ONLINE',
    count === 3 ? 'Return to the landing pad.' : 'Find the next relay.',
    2.6,
  )
}
function onHostDown(e) {
  if (!boost.aftershock) return
  director.echoes.push({
    x: e.x,
    z: e.z,
    age: 0,
    size: 4,
    life: 0.5,
    col: '#ff7442',
    aftershock: true,
  })
}
function detonatePerk(a) {
  a.fired = true
  fx?.burst?.(0, distance(a), sin(bearing(a)))
  for (const v of enemies)
    if (v.hp > 0 && v.depth < 0.32 && hypot(v.x - a.x, v.z - a.z) < a.size)
      damage(v, 2)
}
function injure(n) {
  if (time < (boost.grace || 0)) return
  p.hp -= boost.alloy ? n * 0.85 : n
  if (p.hp <= 0 && boost.reprieve && !boost.spent) {
    boost.spent = true
    boost.grace = time + 1.3
    wave = 0
    shock()
    p.hp = 60
    say('REPRIEVE  /  SPENT', 'Emergency pulse. Suit restored to 60.', 2.8)
  }
}
function perkReadout() {
  return (
    boost.perks
      .map(
        (q) =>
          '<span style="color:' +
          q.color +
          '">' +
          q.name +
          '</span>' +
          (q.id === 'reprieve' && boost.spent ? ' (spent)' : ''),
      )
      .join(' · ') || 'No perks yet'
  )
}
// The same scalable plates are used in both the field guide and live draft.
// Transparent native buttons keep keyboard, screen reader and touch controls.
let bankUI = null
function bankLayout(w, h) {
  const narrow = w / h < 1.12,
    width = narrow ? 410 : 1230,
    height = narrow ? 666 : 635
  const scale = Math.min(w / width, h / height)
  const cards = Array.from({ length: 3 }, (_, i) =>
    narrow ? [19, 143 + i * 136, 372, 124] : [42 + i * 388, 166, 370, 342],
  )
  const controls = narrow
    ? [
        [19, 577, 104, 53],
        [134, 577, 124, 53],
        [269, 577, 122, 53],
      ]
    : [
        [254, 539, 195, 57],
        [463, 539, 286, 57],
        [763, 539, 203, 57],
      ]
  return {
    cards,
    controls,
    narrow,
    width,
    height,
    scale,
    x: (w - width * scale) / 2,
    y: (h - height * scale) / 2,
  }
}
function drawPerks(
  g,
  w,
  h,
  tier,
  select,
  seconds,
  guide = false,
  confirm = 0,
  phone = false,
) {
  const { cards, controls, narrow, width, height, scale, x, y } = bankLayout(
    w,
    h,
  )
  const items = perkBanks[tier],
    half = width / 2
  const txt = (
    name,
    x,
    y,
    sz,
    font = 'mono',
    color = '#eef8fc',
    align = 'center',
  ) => {
    g.fillStyle = color
    g.textAlign = align
    g.font = sz + 'px ' + font
    g.fillText(name, x, y)
  }
  const rule = (x, y, X, Y, color, lw = 1) => {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(X, Y)
    g.strokeStyle = color
    g.lineWidth = lw
    g.stroke()
  }
  const plate = (x, y, w, h, cut) => {
    g.beginPath()
    g.moveTo(x + cut, y)
    g.lineTo(x + w, y)
    g.lineTo(x + w, y + h - cut)
    g.lineTo(x + w - cut, y + h)
    g.lineTo(x, y + h)
    g.lineTo(x, y + cut)
    g.closePath()
  }
  const wrapText = (str, x, y, maxW, size, step) => {
    g.font = size + 'px bar'
    const lines = []
    let line = ''
    for (const word of str.split(' ')) {
      const next = line ? line + ' ' + word : word
      if (line && g.measureText(next).width > maxW) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
    for (let i = 0; i < lines.length; i++)
      txt(
        lines[i],
        x,
        y + i * step,
        size,
        'bar',
        '#c1d0dd',
        narrow ? 'left' : 'center',
      )
  }
  g.save()
  g.textBaseline = 'middle'
  g.fillStyle = guide ? '#030910da' : '#010610a8'
  g.fillRect(0, 0, w, h)
  g.translate(x, y)
  g.scale(scale, scale)
  const a = narrow ? 33 : 50,
    center = narrow ? 58 : 68
  txt(
    (guide ? 'FIELD MANUAL    /    ROUND 0' : 'ROUND 0') +
      (tier + 1) +
      (guide ? '' : '  COMPLETE     +600'),
    half,
    a,
    narrow ? 12 : 18,
    'mono',
    '#ff8b61',
  )
  if (!narrow) {
    for (let j of [-1, 1])
      rule(half + 183 * j, a, half + 320 * j, a, '#ff795c88', 1.5)
  }
  txt(
    guide
      ? 'PERK INDEX'
      : confirm > 0
        ? items[select].name.toUpperCase() + ' ONLINE'
        : 'CHOOSE A PERK',
    half,
    narrow ? 72 : 103,
    narrow ? 46 : 69,
    'bar',
  )
  if (narrow)
    txt(
      guide
        ? 'Unlock one after each core.'
        : 'Suit restored. Keep your pick for this run.',
      half,
      113,
      12,
      'mono',
      '#b3c4d1',
    )
  for (let i = 0; i < 3; i++) {
    const [x0, y0, bw, bh] = cards[i],
      picked = i === select && !guide,
      item = items[i],
      col = item.color
    const a = Math.max(0, Math.min(1, (seconds - i * 0.048) * 5.2)),
      rise = (1 - a) ** 2 * 28
    g.save()
    g.globalAlpha =
      a * (confirm > 0 && !picked ? Math.max(0.3, 1 - confirm) : 1)
    g.translate(x0, y0 + rise - (picked && !narrow ? 5 : 0))
    plate(0, 0, bw, bh, narrow ? 12 : 20)
    g.fillStyle = picked ? '#111e2bf9' : '#081320ed'
    g.fill()
    g.lineWidth = picked ? 2.7 : 1.4
    g.strokeStyle = picked ? col : '#94abc465'
    g.stroke()
    g.save()
    g.clip()
    let cx = narrow ? 59 : bw / 2,
      cy = narrow ? bh / 2 : 126,
      rad = narrow ? 50 : 99
    const halo = g.createRadialGradient(cx, cy, 2, cx, cy, rad * 1.7)
    halo.addColorStop(0, col + (picked ? '56' : '3a'))
    halo.addColorStop(1, col + '00')
    g.fillStyle = halo
    g.fillRect(0, 0, bw, bh)
    for (let k = 0; k <= bw; k += 22) rule(k, 0, k, bh, '#d1eff509')
    for (let k = 0; k <= bh; k += 22) rule(0, k, bw, k, '#d1eff509')
    for (let k = 0; k < 60; k++) {
      const ang = (k * Math.PI) / 30,
        dx = Math.cos(ang),
        dy = Math.sin(ang),
        r = rad * (k % 5 === 0 ? 0.913 : 0.965)
      rule(
        cx + dx * r,
        cy + dy * r,
        cx + dx * rad,
        cy + dy * rad,
        col + (k % 5 === 0 ? 'a3' : '52'),
        k % 5 === 0 ? 1.75 : 1,
      )
    }
    if (picked) {
      g.strokeStyle = col
      g.lineWidth = 2
      for (let j = 0; j < 2; j++) {
        g.beginPath()
        g.arc(
          cx,
          cy,
          rad * 1.045,
          seconds * 0.8 + j * Math.PI,
          seconds * 0.8 + j * Math.PI + 0.69,
        )
        g.stroke()
      }
      if (confirm) {
        g.globalAlpha *= confirm * 0.72
        g.fillStyle = col
        g.fillRect(0, 0, bw, bh)
        g.globalAlpha = a
      }
    }
    perkInsignia(g, item.id, cx, cy, rad * (picked ? 1.53 : 1.43), col)
    g.restore()
    if (narrow) {
      txt(
        item.name.toUpperCase(),
        124,
        33,
        28,
        'bar',
        picked ? col : '#fff',
        'left',
      )
      wrapText(item.description, 124, 66, 227, 17.5, 21)
      if (!guide && !phone) txt('0' + (i + 1), bw - 23, 20, 11, 'mono', col)
    } else {
      txt('0' + (i + 1), 26, 28, 18, 'mono', col, 'left')
      for (let j = 0; j <= tier; j++)
        rule(bw - 22 - j * 9, 21, bw - 28 - j * 9, 34, col, 4)
      txt(item.name.toUpperCase(), cx, 245, 43, 'bar', picked ? col : '#fff')
      wrapText(item.description, cx, 286, bw - 42, 23, 26)
    }
    rule(bw * 0.34, bh, bw * 0.66, bh, col, picked ? 5 : 2.5)
    g.restore()
  }
  if (guide) {
    for (let [i, box] of controls.entries()) {
      const [bx, by, bw, bh] = box
      plate(bx, by, bw, bh, 7)
      g.fillStyle = i === 1 ? '#e4593f' : '#152634'
      g.fill()
      txt(['PREV', 'BACK', 'NEXT'][i], bx + bw / 2, by + bh / 2, 22, 'bar')
    }
  } else if (!narrow) {
    txt(
      'Suit restored. Keep your pick for this run.',
      half,
      550,
      21,
      'mono',
      '#cbdbe5',
    )
    txt(
      phone ? 'TAP TO EQUIP' : '1 – 3   /   SELECT PERK',
      half,
      589,
      16,
      'mono',
      '#95afbe',
    )
  } else {
    txt(
      phone ? 'TAP A PERK TO EQUIP' : '1 – 3   /   SELECT PERK',
      half,
      588,
      13,
      'mono',
      '#bad0dc',
    )
    txt(
      tier === 2
        ? 'NEXT    /    EXTRACTION'
        : 'NEXT    /    ROUND 0' + (tier + 2),
      half,
      622,
      13,
      'mono',
      '#ff8b61',
    )
  }
  g.restore()
}
function openBank(tier, guide = false) {
  if (dialog.open) dialog.close()
  dialog.innerHTML = ''
  dialog.className = 'perks'
  const canvas = document.createElement('canvas')
  canvas.setAttribute?.('aria-hidden', 'true')
  const ui = (bankUI = {
    canvas,
    tier,
    guide,
    select: 0,
    start: performance.now(),
    last: -100,
    buttons: [],
  })
  const names = guide
    ? ['Previous round', 'Back to manual', 'Next round']
    : perkBanks[tier].map((q, i) => i + 1 + ' ' + q.name + '. ' + q.description)
  for (let [i, name] of names.entries()) {
    const b = document.createElement('button')
    b.textContent = name
    b.onpointerenter = b.onfocus = () => {
      ui.select = i
      ui.last = -100
    }
    b.onclick = () => {
      if (ui !== bankUI) return
      if (!guide) return loadPerk(i)
      if (i === 1) {
        dialog.close()
        $('guide').onclick()
      } else openBank((tier + (i === 0 ? 2 : 1)) % 3, true)
    }
    ui.buttons.push(b)
    dialog.append(b)
  }
  if (typeof window !== 'undefined') {
    dialog.append(canvas)
    dialog.setAttribute('aria-label', guide ? 'Perk index' : 'Choose a perk')
    if (guide) {
      const sr = document.createElement('span')
      sr.textContent = perkBanks[tier]
        .map((q) => q.name + '. ' + q.description)
        .join(' ')
      dialog.append(sr)
    }
    refreshBank(performance.now())
  }
  dialog.showModal()
}
function refreshBank(now) {
  const ui = bankUI
  if (!ui) return
  const { tier, select, guide, canvas, buttons } = ui
  const elapsed = stabilized ? 1 : Math.max(0, (now - ui.start) / 1000)
  if (
    canvas.width !== W ||
    canvas.height !== H ||
    ui.w !== innerWidth ||
    ui.h !== innerHeight
  ) {
    canvas.width = W
    canvas.height = H
    ui.w = innerWidth
    ui.h = innerHeight
    const b = bankLayout(innerWidth, innerHeight)
    for (let [i, btn] of buttons.entries()) {
      const [x, y, w, h] = (guide ? b.controls : b.cards)[i]
      Object.assign(btn.style, {
        left: b.x + b.scale * x + 'px',
        top: b.y + b.scale * y + 'px',
        width: b.scale * w + 'px',
        height: b.scale * h + 'px',
      })
    }
  } else if (
    now - ui.last < 33 ||
    ((guide || stabilized) && elapsed > 0.48 && ui.last > ui.start + 380)
  )
    return
  ui.last = now
  const g = canvas.getContext('2d')
  g.clearRect(0, 0, W, H)
  drawPerks(g, W, H, tier, select, elapsed, guide, 0, touch)
}
function drawLoadout(g, x, y, scale) {
  for (const [i, q] of boost.perks.entries()) {
    const s = scale * 23
    g.save()
    if (q.id === 'reprieve' && boost.spent) g.globalAlpha = 0.29
    perkInsignia(g, q.id, x + s * (0.5 + 1.35 * i), y + s * 0.44, s, q.color)
    g.restore()
  }
}
