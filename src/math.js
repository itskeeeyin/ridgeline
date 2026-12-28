export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
export const mix = (a, b, t) => a + (b - a) * t
export const saturate = (n) => clamp(n, 0, 1)
export const smooth = (a, b, x) => {
  const t = saturate((x - a) / (b - a || 1))
  return t * t * (3 - 2 * t)
}
export const approach = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt))
export const lerpAngle = (a, b, t) => {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const noise2 = (x, z) => {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fz * fz * (3 - 2 * fz)
  const a = hash(ix + iz * 57)
  const b = hash(ix + 1 + iz * 57)
  const c = hash(ix + (iz + 1) * 57)
  const d = hash(ix + 1 + (iz + 1) * 57)
  return mix(mix(a, b, u), mix(c, d, u), v)
}
export const fbm = (x, z, oct = 4) => {
  let s = 0
  let a = 0.5
  let f = 1
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f, z * f)
    a *= 0.5
    f *= 2.03
  }
  return s
}
export const kmh = (mps) => mps * 3.6
export const mps = (kmhValue) => kmhValue / 3.6
