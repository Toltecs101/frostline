import * as T from './three.module.min.js'
import { makeEnemy } from './enemy.js'
import { makeView } from './view.js'
import { makeWorld } from './world.js'
import assert from 'node:assert/strict'
let cam = new T.PerspectiveCamera(64, 16 / 9, 0.01, 10),
  update = makeView(cam),
  checked = new Set()
function validate(node) {
  node.updateMatrixWorld(true)
  node.traverseVisible((o) => {
    assert(o.matrixWorld.elements.every(Number.isFinite))
    if (!o.geometry || checked.has(o.geometry)) return
    for (let attr of Object.values(o.geometry.attributes))
      assert(attr.array.every(Number.isFinite), 'Nonfinite vertex data')
    checked.add(o.geometry)
  })
}
for (let k = 0; k < 6; k++) {
  let e = makeEnemy(k % 3)
  for (let i = 0; i <= 60; i++) {
    let t = i / 60
    e.animate({
      phase: t * 2 * Math.PI,
      attack: i > 45 ? Math.sin(t * Math.PI) : 0,
      time: t,
      attackProgress: i > 40 ? (i - 40) / 20 : 0,
      climb: Math.min(1, i / 30),
      depth: 1.2 * Math.pow(Math.max(0, 1 - i / 22.2), 1.48),
      emerge: Math.max(0, 1 - i / 30),
      idle: Math.max(0, 1 - i / 20),
      hit: i === 34 ? 0.95 : 0,
      death: i > 55 ? (i - 55) / 5 : 0,
    })
    validate(e.root)
    update({
      dt: 1 / 30,
      mode: k,
      time: t,
      velocity: 0.5,
      inspect: t,
      bob: 6 * t,
    })
    validate(cam)
  }
  assert(cam.getObjectByName('emitter'))
}
let world = new T.Scene()
let cores = [0, 1, 2, 3].map((id) => ({
  x: id * 3,
  z: id,
  t: 0,
  duration: 10,
  id,
}))
let terrain = makeWorld(
  world,
  [
    { x: -17, z: 22, h: 7, s: 0 },
    { x: 15, z: 25, h: 11, s: 1 },
    { x: 9, z: 30, h: 3, s: 2 },
  ],
  cores,
)
for (let k = 0; k <= 3; k++) {
  terrain(1, k, { x: 0, z: 0 }, cores)
  validate(world)
}
console.log('Verified animation matrices and', checked.size, 'geometries')
