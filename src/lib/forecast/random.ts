/**
 * Seedable random number generation for the forecast engine.
 *
 * Every simulation accepts a seed so results are reproducible: the same
 * inputs and seed always produce the same forecast. That is what makes
 * forecasts testable, auditable and comparable across what-if scenarios
 * (scenarios share a seed, so differences come from the change, not noise).
 */

export type Rng = () => number

/** mulberry32: small, fast, good-enough PRNG for simulation. Returns [0, 1). */
export function createRng(seed: number = Date.now()): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Derive a stable 32-bit seed from a string (e.g. a project id + input hash). */
export function seedFromString(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Pick a uniformly random element. */
export function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)]
}

/** Standard normal sample (Box–Muller). Used only inside gamma sampling. */
export function sampleStandardNormal(rng: Rng): number {
  let u = 0
  while (u === 0) u = rng()
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** Gamma(shape, 1) sample using Marsaglia–Tsang. */
export function sampleGamma(shape: number, rng: Rng): number {
  if (shape <= 0) throw new Error(`Gamma shape must be > 0, got ${shape}`)
  if (shape < 1) {
    // Boost: Gamma(a) = Gamma(a + 1) * U^(1/a)
    const u = rng() || Number.MIN_VALUE
    return sampleGamma(shape + 1, rng) * Math.pow(u, 1 / shape)
  }
  const d = shape - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x: number
    let v: number
    do {
      x = sampleStandardNormal(rng)
      v = 1 + c * x
    } while (v <= 0)
    v = v * v * v
    const u = rng()
    if (u < 1 - 0.0331 * x * x * x * x) return d * v
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}

/** Beta(alpha, beta) sample via two gamma draws. */
export function sampleBeta(alpha: number, beta: number, rng: Rng): number {
  const x = sampleGamma(alpha, rng)
  const y = sampleGamma(beta, rng)
  return x / (x + y)
}
