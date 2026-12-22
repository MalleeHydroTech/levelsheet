// Each sound is a short mono signal. Keep a single source for audition, playback and WAV export.
export function createBank() {
  const rate = 48000,
    tau = 2 * Math.PI
  const roles = [
    ['General tap', 'Tap', 'Pointer', 1.1, 0.81, false],
    ['Go back', 'Back', 'ArrowLeft', 0.86, 0.87, false],
    ['Start run', 'Start', 'Play', 1, 1.07, true],
    ['Book reading', 'Reading', 'BookOpenCheck', 0.98, 0.75, true],
    ['Save foresight', 'Foresight', 'ArrowUpRight', 0.94, 0.95, true],
    ['Save backsight', 'Backsight', 'ArrowDownLeft', 1.18, 0.95, true],
    ['Close loop', 'Close loop', 'CircleCheck', 1, 1.32, true],
    ['PDF report', 'PDF', 'FileDown', 1.04, 1, false],
  ]
  const voices = ['Felt', 'Walnut', 'Paper', 'Shutter', 'Glass', 'Ripple', 'Pulse', 'Original', 'Silent']
  // SB1 21412253. The field app and board share the approved mix and listening level.
  const suggested = [1, 0, 3, 0, 1, 1, 4, 2]
  const defaultVolume = 78
  const gain = (volume = defaultVolume) => (volume / 100) ** 1.38
  const route = [0, 2, 3, 3, 4, 5, 3, 6, 7, 1]
  const cache = new Map()
  const samples = (seconds) => Math.round(rate * seconds)
  function current(primary) {
    // LevelSheet 0.2.2 src/sounds.ts at 48 kHz.
    const out = new Float32Array(Math.ceil(rate * (primary ? 0.049 : 0.034)))
    for (let i = 0; i < out.length; ++i) {
      const t = i / rate,
        a = tau * (primary ? 585 : 780) * t
      const body = Math.sin(a) * Math.exp(-t * (primary ? 145 : 198))
      const strike = (Math.sin(2.37 * a) + 0.5 * Math.sin(3.81 * a)) * Math.exp(-510 * t)
      out[i] = Math.min(1, t / 0.00065) * (0.105 * body + 0.046 * strike)
    }
    return out
  }
  function make(role, voice) {
    const [, , , pitch, pace, primary] = roles[role]
    if (voice === 8) return new Float32Array()
    if (voice === 7) return current(primary)
    const source = new Float32Array(samples(0.7))
    let seed = 880033 + voice * 381 + role
    const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648 - 1
    // Damped modes with a controllable pitch bend. All frequencies are in Hz.
    function tone(at, hz, decay, gain, attack = 0.001, bend = 0, settle = 0.009) {
      const start = samples(at),
        end = Math.min(source.length - start, samples(7 * decay + attack))
      for (let i = 0; i < end; i++) {
        const t = i / rate
        const a = tau * hz * (t + bend * settle * (1 - Math.exp(-t / settle)))
        const env = (1 - Math.exp(-t / attack)) * Math.exp(-t / decay)
        source[i + start] += gain * env * Math.sin(a)
      }
    }
    // Excite two poles with seeded noise to model rubbing, padding and small moving parts.
    function grain(at, seconds, hz, width, gain, rise = 0.08, fall = 6) {
      const start = samples(at),
        n = samples(seconds)
      const a = Math.exp((-Math.PI * width) / rate),
        b = 2 * a * Math.cos((tau * hz) / rate)
      let p = 0,
        q = 0
      for (let i = 0; i < n; i++) {
        const y = noise() + b * p - a * a * q,
          x = i / n
        const env = (1 - Math.exp(-x / rise)) * Math.exp(-x * fall) * (1 - x * x)
        source[start + i] += gain * (y - q) * Math.sqrt(1 - a) * env
        q = p
        p = y
      }
    }
    function hit(offset, f, amp, stretch = 1) {
      const g = amp,
        s = stretch * pace,
        p = pitch * f
      switch (voice) {
        case 0: // Padded key. Soft attack over a small hollow body.
          grain(offset, 0.039 * s, 1070 * p, 1020, 0.25 * g, 0.032)
          grain(offset, 0.055 * s, 438 * p, 335, 0.51 * g, 0.041)
          tone(offset + 0.001, 360 * p, 0.0096 * s, 0.69 * g, 0.0014, 0.21)
          tone(offset + 0.001, 657 * p, 0.0052 * s, 0.26 * g, 0.001, 0.1)
          grain(offset + 0.011 * s, 0.019 * s, 1825 * p, 1220, 0.07 * g)
          break
        case 1: // Dry end grain. The upper mode dies well before the lower one.
          tone(offset, 618 * p, 0.0095 * s, 0.61 * g, 0.00055, 0.07, 0.002)
          tone(offset, 1439 * p, 0.0052 * s, 0.47 * g, 0.00045, 0.026)
          tone(offset, 2385 * p, 0.0029 * s, 0.26 * g, 0.0004)
          tone(offset, 414 * p, 0.007 * s, 0.29 * g, 0.00048)
          grain(offset, 0.019 * s, 1230 * p, 980, 0.65 * g, 0.019)
          grain(offset + 0.005 * s, 0.012 * s, 484 * p, 240, 0.12 * g)
          break
        case 2: // Fine paper sliding under a fingertip with a short folded edge.
          grain(offset, 0.145 * s, 1550 * p, 1080, 0.43 * g, 0.23, 3.25)
          grain(offset + 0.007 * s, 0.123 * s, 3700 * p, 2110, 0.088 * g, 0.32, 3.1)
          grain(offset + 0.013 * s, 0.113 * s, 788 * p, 670, 0.47 * g, 0.25, 3.2)
          grain(offset + 0.056 * s, 0.041 * s, 1230 * p, 720, 0.17 * g, 0.05)
          tone(offset + 0.057 * s, 520 * p, 0.009 * s, 0.15 * g, 0.0018, 0.1)
          break
        case 3: // Release and return of a camera mechanism.
          for (const [dt, base, level] of [
            [0, 1360, 1],
            [0.006, 2477, 0.46],
            [0.024, 788, 0.84],
            [0.032, 1164, 0.26],
          ]) {
            grain(offset + dt * s, 0.029 * s, base * p, 1130, level * g, 0.018)
            tone(offset + dt * s, base * 0.625 * p, 0.0044 * s, 0.69 * g * level, 0.00048, 0.16, 0.0027)
          }
          grain(offset + 0.008 * s, 0.064 * s, 668 * p, 470, 0.39 * g, 0.12)
          tone(offset + 0.024 * s, 372 * p, 0.009 * s, 0.75 * g, 0.0008)
          break
        case 4: // Lightly touched glass. The high partials damp before the body.
          tone(offset, 990 * p, 0.032 * s, 0.53 * g, 0.0016)
          tone(offset, 993 * p, 0.023 * s, 0.19 * g, 0.0015)
          tone(offset, 2283 * p, 0.012 * s, 0.18 * g, 0.0009, -0.006)
          tone(offset, 3668 * p, 0.006 * s, 0.067 * g, 0.0007)
          grain(offset, 0.019 * s, 3270, 1200, 0.08 * g, 0.014)
          break
        case 5: // One rounded droplet. Glide up to a stable resonant frequency.
          tone(offset, 1050 * p, 0.021 * s, 0.58 * g, 0.0018, -0.61, 0.012 * s)
          tone(offset, 1923 * p, 0.0079 * s, 0.18 * g, 0.0014, -0.5, 0.008 * s)
          grain(offset, 0.04 * s, 2200 * p, 2100, 0.12 * g, 0.14)
          tone(offset + 0.003, 422 * p, 0.009 * s, 0.28 * g, 0.002, -0.18)
          break
        case 6: // Soft electronic key. Pitch settles down into the lower partial.
          tone(offset, 392 * p, 0.019 * s, 0.78 * g, 0.0022, 0.52, 0.0062 * s)
          tone(offset, 784 * p, 0.013 * s, 0.31 * g, 0.002, 0.49, 0.0062 * s)
          tone(offset, 1176 * p, 0.004 * s, 0.08 * g, 0.0015, 0.21)
          break
      }
    }
    const gap = [0.038, 0.041, 0.066, 0.065, 0.072, 0.069, 0.065][voice]
    switch (role) {
      case 1:
        hit(0, 1.18, 0.55, 0.62)
        hit(gap * 0.67, 0.91, 0.83, 0.85)
        break
      case 2:
        hit(0, 0.75, 0.55, 0.78)
        hit(gap, 1, 1)
        break
      case 4:
        hit(0, 1, 0.96)
        hit(gap * 0.79, 0.76, 0.44, 0.64)
        break
      case 5:
        hit(0, 0.76, 0.45, 0.59)
        hit(gap * 0.79, 1, 0.95)
        break
      case 6:
        hit(0, 0.8, 0.79, 0.8)
        hit(gap * 1.47, 1.2, 0.98, 1.16)
        break
      case 7:
        hit(0, 1, 0.68, 0.78)
        hit(gap * 1.1, 1.12, 0.76, 1.13)
        break
      default:
        hit(0, 1, 1)
    }
    let peak = 0,
      energy = 0,
      last = 0
    for (let i = 0; i < source.length; i++) {
      const a = Math.abs(source[i])
      peak = Math.max(peak, a)
      energy += a * a
      if (a > 0.00055) last = i
    }
    const out = source.slice(0, last + 36)
    // Match the energy of short gestures, cap transients and soften bright timbres.
    const target =
      [0.93, 0.78, 0.76, 0.93, 0.73, 0.86, 1.02][voice] *
      [0.89, 0.83, 1.13, 0.93, 0.99, 0.99, 1.24, 1.01][role]
    const factor = Math.min(0.34 / peak, (target * 1.43) / Math.sqrt(energy))
    for (let i = 0; i < out.length; i++) out[i] *= factor * Math.min(1, (out.length - 1 - i) / 45)
    return out
  }
  function get(role, voice) {
    const key = role * 10 + voice
    if (!cache.has(key)) cache.set(key, make(role, voice))
    return cache.get(key)
  }
  function wave(signal) {
    const bytes = new ArrayBuffer(44 + signal.length * 2),
      dv = new DataView(bytes)
    function text(i, t) {
      for (let j = 0; j < t.length; j++) dv.setUint8(i + j, t.charCodeAt(j))
    }
    text(0, 'RIFF')
    dv.setUint32(4, 36 + signal.length * 2, true)
    text(8, 'WAVEfmt ')
    dv.setUint32(16, 16, true)
    dv.setUint16(20, 1, true)
    dv.setUint16(22, 1, true)
    dv.setUint32(24, rate, true)
    dv.setUint32(28, 2 * rate, true)
    dv.setUint16(32, 2, true)
    dv.setUint16(34, 16, true)
    text(36, 'data')
    dv.setUint32(40, signal.length * 2, true)
    for (let i = 0; i < signal.length; i++)
      dv.setInt16(44 + i * 2, Math.round(Math.min(1, Math.max(-1, signal[i])) * 32767), true)
    return bytes
  }
  function mix(picks, order = route, seconds = 0.72) {
    const span = samples(seconds)
    const buf = new Float32Array(span * order.length)
    order.forEach((role, i) => buf.set(get(role, picks[role]), i * span))
    return buf
  }
  return { roles, voices, suggested, defaultVolume, gain, route, get, rate, mix, wave }
}
