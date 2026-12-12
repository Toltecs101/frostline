import * as T from './three.module.min.js'
export function rig(scene, front = false) {
  const hemi = new T.HemisphereLight(0xabcdef, 0x506690, front ? 0.88 : 0.41)
  const sun = new T.DirectionalLight(
    front ? 0xaad6ff : 0x80ccff,
    front ? 2.9 : 1.87,
  )
  sun.position.set(-22, 19, -14)
  const edge = new T.DirectionalLight(
    front ? 0xff6b5d : 0xff2d21,
    front ? 2 : 1.71,
  )
  edge.position.set(5, 2, -3)
  const key = new T.DirectionalLight(0xbad8ff, front ? 0.89 : 0.27)
  key.position.set(-1, 3, 4)
  scene.add(hemi, sun, edge, key)
  return sun
}
export function reflection() {
  const W = 256,
    H = 128,
    data = new Uint16Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let i = 4 * (y * W + x),
        u = x / W,
        v = y / H,
        a = u * 2 * Math.PI
      let line = Math.exp(-Math.pow((v - 0.515) * 17, 2)),
        ice = (0.15 + 0.44 * line) * (0.6 + 0.4 * Math.cos(a * 6)),
        warm = Math.abs(u - 0.16) < 0.052 && v > 0.495 && v < 0.72 ? 4.2 : 0,
        high =
          (Math.abs(u - 0.64) < 0.087 && v > 0.51 && v < 0.81 ? 3 : 0) +
          (Math.abs(v - 0.78) < 0.06 ? 1.7 : 0)
      ;[
        ice * 0.54 + warm + high * 0.52,
        ice * 0.86 + warm * 0.66 + high * 0.81,
        ice * 1.2 + warm * 0.36 + high,
        1,
      ].forEach((f, j) => (data[i + j] = T.DataUtils.toHalfFloat(f)))
    }
  let tex = new T.DataTexture(data, W, H, T.RGBAFormat, T.HalfFloatType)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
