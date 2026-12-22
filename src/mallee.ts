// Mallee cliffs. Original LevelSheet study 3. The seeded marks keep the same
// river, red gums and cliffs every time the field book opens.
export function mallee(c: CanvasRenderingContext2D) {
  const surface = c.canvas,
    width = surface.width,
    height = surface.height
  let seed = 73933
  const R = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const r = (a = 1, b?: number) => (b === undefined ? R() * a : a + (b - a) * R())
  const pick = (a: string[]) => a[Math.floor(r(a.length))],
    PI = Math.PI,
    cos = Math.cos,
    sin = Math.sin
  const clamp = (t: number) => Math.min(1, Math.max(0, t)),
    mix = (a: number, b: number, t: number) => a + (b - a) * t
  const smooth = (a: number, b: number, x: number) => {
    let t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  const ink = '#133751',
    gold = '#e46e30',
    paper = '#ffffff'
  // Keep the first study's skyline fixed even if the instrument moves.
  const H = 135.299781580172,
    sunX = 947,
    sunY = H - 23,
    sunR = 70
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function line(x: number, y: number, x1: number, y1: number, w: number, a = 1, col = ink) {
    c.strokeStyle = col
    c.lineWidth = w
    c.globalAlpha = clamp(a)
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x1, y1)
    c.stroke()
  }
  function dot(
    x: number,
    y: number,
    w: number,
    h: number,
    a: number,
    col: string | CanvasGradient = ink,
    theta = 0,
  ) {
    c.fillStyle = col
    c.globalAlpha = clamp(a)
    c.beginPath()
    c.ellipse(x, y, Math.abs(w), Math.abs(h), theta, 0, 2 * PI)
    c.fill()
  }
  function poly(arr: number[], col: string, a = 1) {
    c.fillStyle = col
    c.globalAlpha = clamp(a)
    c.beginPath()
    for (let j = 0; j < arr.length; j += 2) c.lineTo(arr[j], arr[j + 1])
    c.closePath()
    c.fill()
  }
  function grad(x: number, y: number, x1: number, y1: number, stops: [number, string][]) {
    let g = c.createLinearGradient(x, y, x1, y1)
    stops.forEach(([t, col]) => g.addColorStop(t, col))
    return g
  }
  function pencil(x: number, y: number, X: number, Y: number, w: number, a: number, col = ink) {
    let count = Math.max(2, Math.ceil(Math.hypot(X - x, Y - y) / 11))
    for (let i = 0; i < 3; i++) {
      let ox = x + r(-0.42, 0.42) * w,
        oy = y + r(-0.42, 0.42) * w
      for (let j = 1; j <= count; j++) {
        const xx = mix(x, X, j / count) + r(-0.46, 0.46) * w,
          yy = mix(y, Y, j / count) + r(-0.46, 0.46) * w
        line(ox, oy, xx, yy, w * r(0.34, 0.67), a * r(0.45, 0.8), col)
        ox = xx
        oy = yy
      }
    }
  }
  function sky() {
    let glow = c.createRadialGradient(sunX, sunY, 25, sunX, sunY, 338)
    glow.addColorStop(0, '#ffc980')
    glow.addColorStop(1, '#ffffff00')
    c.globalAlpha = 0.74
    c.fillStyle = glow
    c.fillRect(0, 0, width, 340)
    for (let i = 0; i < 130; i++) {
      let x = r(55, 1320),
        y = r(10, 166)
      line(x, y, x + r(25, 180), y - r(1.5), r(0.3, 2.4), r(0.03, 0.15), '#be6132')
    }
    dot(
      sunX,
      sunY,
      sunR,
      sunR,
      1,
      grad(0, sunY - sunR, 0, sunY + sunR, [
        [0, '#ec6327'],
        [1, '#ffbf67'],
      ]),
    )
    for (let i = 0; i < 1050; i++) {
      const t = r(2 * PI),
        d = Math.sqrt(R()) * sunR,
        x = sunX + cos(t) * d,
        y = sunY + sin(t) * d
      line(x, y, x + r(4), y - 0.5, r(0.5, 2), r(0.18), R() > 0.38 ? 'white' : ink)
    }
    for (let i = 0; i < 35; i++) {
      const x = sunX + r(-220, 50),
        y = sunY + r(-25, 70)
      line(x, y, x + r(25, 180), y + r(-2, 0), r(0.5, 4), r(0.06, 0.48), paper)
    }
  }
  // Clustered leaves around a torn outline. Small trees lose fine branches in the haze.
  function tuft(x: number, y: number, rad: number, a: number, col: string, thick = 1) {
    let h = rad * r(0.35, 0.79),
      tilt = r(-0.48, 0.48)
    if (rad < 1.8) return dot(x, y, rad, h, a * 0.46, col, tilt)
    for (let j = 0; j < 9; j++) {
      const t = (j * PI * 2) / 9,
        dx = cos(t) * rad * r(0.2, 0.87),
        dy = sin(t) * h * r(0.24, 0.84)
      dot(
        x + dx,
        y + dy + tilt * dx,
        rad * r(0.23, 0.56),
        h * r(0.3, 0.71),
        a * 0.34 * thick,
        col,
        tilt + r(-0.4, 0.4),
      )
    }
    const n = Math.min(220, Math.ceil(rad * 4.7) * thick)
    for (let j = 0; j < n; j++) {
      const t = r(2 * PI),
        d = Math.sqrt(r(1.35)),
        dx = cos(t) * rad * d,
        dy = sin(t) * h * d + dx * tilt
      const xx = x + dx,
        yy = y + dy,
        l = r(0.08, 0.36) * rad + 1
      const dir = r(-0.64, 0.64) + (dx / rad) * 0.25
      line(xx, yy, xx + dir * l, yy + l, r(0.43, 1.12) + rad * 0.012, r(0.19, 0.8) * a, col)
      if (j % 6 === 0) line(xx + 1, yy + 1, xx + dir * l, yy + l * 0.87, 0.88, a * 0.39, paper)
    }
  }
  // Receding river red gums, with a split trunk and fine hanging foliage.
  function gum(x: number, y: number, h: number, a: number, col = ink, lean = 0, deciduous = false) {
    const detail = h > 90,
      level = h > 177 ? 4 : h > 80 ? 3 : h > 30 ? 2 : 1,
      span = h * r(0.81, 1.1)
    const leaves: number[][] = []
    function b(x: number, y: number, n: number, t: number, d: number, sw: number) {
      const t2 = t + r(-0.34, 0.34),
        X = x + n * (sin(t) + sin(t2)) * 0.5,
        Y = y - n * (cos(t) + cos(t2)) * 0.5
      const mx = mix(x, X, 0.46) + r(-0.09, 0.09) * n,
        my = mix(y, Y, 0.45) + r(-0.035, 0.035) * n
      const w = Math.max(0.4, sw)
      line(x, y, mx, my, w, a * 0.9, col)
      line(mx, my, X, Y, w * 0.73, a * 0.88, col)
      if (detail && w > 1.2) {
        const s = cos(t) * w * 0.19,
          k = sin(t) * w * 0.19
        line(x + s, y + k, mx + s, my + k, w * 0.46, a * 0.74, paper)
        line(mx + s, my + k, X + s * 0.65, Y + k * 0.65, w * 0.24, a * 0.79, paper)
        for (let i = 0; i < 4; i++) {
          const f = r(-0.49, 0.49)
          line(x + f * w, y, mx + f * w, my, r(0.47, 1.16), a * r(0.33, 0.92), col)
        }
      }
      if (d > 0) {
        let f = r(0.35, 0.89)
        b(X, Y, n * r(0.51, 0.78), t2 * 0.79 - f, d - 1, sw * 0.5)
        b(X, Y, n * r(0.58, 0.89), t2 * 0.69 + r(0.37, 0.86), d - 1, sw * 0.55)
        if (d >= 2 || R() > 0.62) b(mx, my, n * r(0.57, 0.87), t + r(-0.6, 0.6), d - 1, sw * 0.4)
      } else if (!deciduous && R() > 0.105) leaves.push([X, Y, h * r(0.029, 0.121), r(0.52, 1)])
    }
    b(x, y, span * (level > 2 ? 0.402 : 0.546), lean, level, h * 0.045)
    leaves.forEach(([u, v, s, z]) => tuft(u, v, s, z * a, col))
  }
  const far = H + 63
  function ranges() {
    for (let q = 0; q < 3; q++) {
      const p = [],
        base = far - 26 + q * 12
      let ht = 0
      for (let x = -20; x <= 1380; x += 3) {
        const side = smooth(24, 500, Math.abs(x - sunX))
        ht = ht * 0.75 + r(-3, 3)
        let y = base - (0.48 + 0.5 * sin(x * 0.011 + q * 3.2)) * side * (27 + q * 20) - ht - 8 * side
        p.push(x, y)
        if (q > 0 && R() < 0.65) tuft(x, y, r(3, 11), 0.1 + q * 0.055, ink)
      }
      poly([...p, 1380, far + 5, -20, far + 5], ['#e6a274', '#b58674', '#4e6475'][q], 0.6)
    }
    for (let x = -30; x < 1390; x += r(4, 16)) {
      let side = smooth(40, 430, Math.abs(x - sunX))
      gum(x, far + r(-4, 3), r(6, 24) * (side + 1), 0.38 + side * 0.18)
    }
  }
  function reflect(y: number, max: number, alpha = 1) {
    const snapshot = document.createElement('canvas')
    snapshot.width = width
    snapshot.height = height
    snapshot.getContext('2d')!.drawImage(surface, 0, 0)
    for (let q = 1; q < max; q += 1.4) {
      const t = q / max,
        scale = 1 + t * 0.012
      c.globalAlpha = clamp(alpha * (1 - t ** 1.56) * r(0.48, 0.97))
      c.drawImage(
        snapshot,
        0,
        Math.max(0, y - q * 1.01),
        width,
        1.7,
        r(-1, 1) * (3 + t * 17) - width * (scale - 1) * 0.5,
        y + q,
        width * scale,
        1.65,
      )
    }
  }
  function ripple(x: number, y: number, n: number, a: number, col = ink) {
    const s = (y - H) / 550
    line(x, y, x + n, y + r(-0.88, 0.88) * s, Math.max(0.4, r(0.5, 2.7) * Math.abs(s)), a, col)
  }
  function water() {
    c.fillStyle = grad(0, far, 0, 700, [
      [0, '#f6d198'],
      [0.34, '#aac6cd'],
      [0.72, '#82a5ba'],
      [1, '#efeee4'],
    ])
    c.globalAlpha = 1
    c.fillRect(0, far, width, 641)
    reflect(far, far - 2, 0.7)
    for (let j = 0; j < 4000; j++) {
      const y = far + Math.pow(R(), 1.61) * 587,
        p = (y - far) / 560,
        x = r(-70, width)
      ripple(x, y, r(8, 39) * (p + 0.57), r(0.029, 0.32), R() > 0.59 ? paper : ink)
    }
    // A broken vertical path of light in the water under the sun.
    for (let j = 0; j < 1650; j++) {
      const t = R() ** 1.85,
        y = far + 5 + t * 495
      const x = sunX + (R() + R() + R() - 1.5) * (61 + t * 156)
      const len = r(3, 33) * (t + 0.67)
      line(
        x - len * 0.5,
        y,
        x + len * 0.5,
        y + r(-0.66, 0.66),
        r(0.5, 3.1),
        r(0.26, 0.89) * (1 - t * 0.94),
        pick([gold, gold, paper, '#ffbc43', '#fff1c5']),
      )
    }
  }
  function shore(points: number[][], tone: number, colour = ink, texture = true) {
    const edge: number[] = []
    for (let j = 0; j < points.length - 1; j++) {
      const [x, y] = points[j],
        [X, Y] = points[j + 1],
        n = Math.ceil(Math.hypot(X - x, Y - y) / 3)
      for (let k = 0; k < n; k++) {
        let v = k / n,
          b = mix(y, Y, v) + r(-2.35, 2.35)
        edge.push(mix(x, X, v), b)
      }
    }
    const top: number[] = []
    for (let i = 0; i < edge.length; i += 2) {
      let x = edge[i],
        y = edge[i + 1],
        t = clamp((y - H) / 500)
      const depth = r(2, 9) + t * (16 + sin(x / 32) * 5)
      top.unshift(x, y - depth)
      if (texture) {
        const h = r(0.3, 14) * (t + 0.2)
        for (let j = 0; j < 4; j++)
          line(
            x + r(-3, 4),
            y - depth,
            x + r(-h, h),
            y - depth - r(2, h * 1.5),
            r(0.36, 1.2),
            r(0.19, 0.9) * tone,
            colour,
          )
      }
      for (let j = 0; j < 12; j++) {
        const v = R() ** 2
        const xx = x + v * r(-22, 22)
        ripple(xx, y + v * (20 + 53 * t), r(3, 36), tone * r(0.065, 0.58) * (1 - v), j % 4 ? colour : paper)
      }
    }
    poly(edge.concat(top), colour, tone * 0.6)
    for (let i = 2; i < edge.length; i += 2) {
      let x = edge[i],
        y = edge[i + 1]
      pencil(x, y, x + r(3, 30), y + r(-2, 1), r(0.6, 2), r(0.36, 0.94) * tone, colour)
    }
  }
  function feather(x: number, y: number, h: number, a: number, dir = 0) {
    for (let i = 0; i < 47; i++) {
      const t = r(-1.2, 1.2) + dir,
        l = h * r(0.31, 1.19) * (1 - Math.abs(t) * 0.22)
      const dx = sin(t) * l,
        dy = -cos(t * 0.68) * l
      const tx = x + r(-h * 0.19, h * 0.19),
        ty = y + r(-h * 0.06, h * 0.08)
      c.beginPath()
      c.moveTo(tx, ty)
      c.quadraticCurveTo(tx + dx * 0.22, ty + dy * 0.8, tx + dx, ty + dy)
      c.lineWidth = r(0.5, 2.4)
      c.globalAlpha = a * r(0.27, 1)
      c.strokeStyle = ink
      c.stroke()
      if (R() < 0.19) line(tx + dx, ty + dy, tx + dx * 1.19, ty + dy * 1.12, r(1.53, 3.9), a * 0.55, ink)
    }
  }
  function landMass(profile: number[][], bottom: number, opacity: number, hue = ink) {
    const bank = profile.flat().concat([profile[profile.length - 1][0], bottom, profile[0][0], bottom])
    poly(bank, paper, 1)
    poly(bank, hue, opacity)
    for (let j = 1; j < profile.length; j++) {
      const [x, y] = profile[j - 1],
        [X, Y] = profile[j]
      for (let i = 0; i < Math.abs(X - x) * 1.53; i++) {
        const t = R(),
          u = mix(x, X, t),
          v = mix(y, Y, t)
        const dy = r(1, (bottom - v) * 0.85)
        line(u, v + dy, u + r(3, 44), v + dy + r(-6, 1), r(0.36, 1.35), r(0.055, 0.27), hue)
      }
    }
  }
  function wedge(x: number, y: number, edge = 0, tone = 0.6, col = ink) {
    const left = x > edge,
      len = Math.abs(x - edge),
      z = left ? 1 : -1
    const path = Array.from({ length: 60 }, (_, i) => [
      mix(edge, x, i / 59),
      y - (1 - i / 59) * len * 0.09 + 3 * sin(i * 0.22),
    ])
    const top = path.map(([u, v], i) => [u, v - (1 - i / 59) * len * 0.09 - 6])
    poly(top.flat().concat([...path].reverse().flat()), paper)
    poly(top.flat().concat([...path].reverse().flat()), col, tone * 0.29)
    for (let j = 1; j < 62; j++) {
      const f = R() ** 1.3,
        u = mix(edge, x, f),
        v = y - (1 - f) * len * 0.13
      tuft(u, v - len * 0.025, r(0.018, 0.071) * len * (1.21 - f), tone, col)
    }
    shore(path, tone, col)
    for (let i = 0; i < 520; i++) {
      const f = R(),
        u = mix(edge, x, f),
        v = y - (1 - f) * len * 0.087
      let h = r(18, 94) * (1.05 - f)
      ripple(u + z * r(-5, 5), v + r(h), r(2, 20), tone * r(0.03, 0.39), col)
    }
  }
  function birds(x: number, y: number, scale = 1, col = ink) {
    for (const [u, v, k] of [
      [0, 0, 1],
      [34, -14, 0.83],
      [66, -9, 0.55],
    ]) {
      const w = k * scale * 11,
        h = w * r(0.4, 0.75)
      c.strokeStyle = col
      c.lineWidth = k * scale * 1.94
      c.globalAlpha = 0.73
      c.beginPath()
      c.moveTo(x + u - w, y + v - h)
      c.quadraticCurveTo(x + u - 0.41 * w, y + v - h, x + u, y + v)
      c.quadraticCurveTo(x + u + 0.38 * w, y + v - h * 0.96, x + u + w * 0.88, y + v - h * 0.71)
      c.stroke()
    }
  }

  function cliffs() {
    wedge(783, 238, -60, 0.59, '#244963')
    wedge(1087, 202, 1374, 0.45, '#755348')
    // Layered ochre cliffs. Each face breaks into a scree slope at the toe.
    const upper = [
      [1015, 211],
      [1050, 190],
      [1065, 189],
      [1090, 155],
      [1117, 158],
      [1146, 136],
      [1183, 136],
      [1198, 119],
      [1227, 116],
      [1241, 110],
      [1272, 104],
      [1282, 99],
      [1322, 90],
      [1340, 83],
      [1390, 72],
    ]
    const lower = upper.map(([x, y]) => [x, 211 + (x - 1015) * 0.51 + sin(x * 0.033) * 8])
    poly([...upper.flat(), ...[...lower].reverse().flat()], '#d5773d')
    for (let j = 0; j < upper.length - 1; j++) {
      const [x, y] = upper[j],
        [X, Y] = upper[j + 1],
        b = lower[j][1],
        B = lower[j + 1][1]
      for (let i = 0; i < X - x; i += r(1, 6)) {
        let v = i / (X - x),
          u = x + i,
          a = mix(y, Y, v),
          base = mix(b, B, v)
        const shift = r(-21, 5),
          g = base - (base - a) * r(0.14, 0.38)
        poly(
          [
            u,
            a,
            u + r(2, 15),
            a - 2,
            u + shift + 3,
            g,
            u + shift - 11,
            base,
            u - 18 + shift,
            base,
            u + shift - 2,
            g,
          ],
          pick(['#a64724', '#ffbb62', '#b9482c', '#f8a05c', '#f0a260', '#803d2b']),
          r(0.42, 1),
        )
        for (let j = 0; j < 7; j++) {
          const f = R()
          line(
            u + shift * f,
            mix(a, g, f),
            u + shift * f + r(-2, 2),
            mix(a, g, f) + r(6, 22),
            r(0.5, 2),
            r(0.29, 0.86),
            pick(['#a94629', '#ffe19c']),
          )
        }
      }
      for (let k = 0; k < 6; k++)
        tuft(mix(x, X, k / 6), mix(y, Y, k / 6) - r(1, 4), r(3, 12), 0.88, '#393e44')
    }
    for (const [x, y] of lower) {
      for (let j = 0; j < 12; j++) tuft(x + r(-26, 26), y + r(-13, 4), r(3, 19), 0.7, '#204152')
      for (let j = 0; j < 270; j++) {
        const h = (x - 1009) * 0.49,
          t = R(),
          z = x + r(-26, 29)
        ripple(
          z,
          y + t * h + 12,
          r(2, 23),
          r(0.13, 0.87) * (1 - t),
          pick(['#9d4930', '#ffb66c', '#ed8e49', '#d4632c']),
        )
      }
    }
    shore(lower, 0.79)
    wedge(446, 394, -40, 0.95, '#254459')
    for (let i = 0; i < 22; i++) {
      let x = r(0, 381)
      gum(x, 353 + x * 0.085, r(33, 125), 0.74, '#1b384a')
    }
    gum(127, 367, 319, 0.91, '#132f46', 0.22)
    gum(232, 367, 191, 0.66, '#1f414f', -0.03)
    for (let i = 0; i < 2200; i++) {
      let x = r(-31, 380),
        h = r(1, 177)
      ripple(x, 391 + h, r(1, 56), r(0.16, 0.86) * (1 - h / 190), '#204565')
    }
    const front = [
      [896, 734],
      [966, 655],
      [1012, 626],
      [1069, 573],
      [1137, 556],
      [1254, 496],
      [1390, 459],
    ]
    landMass(front, 809, 0.69)
    shore(front, 0.93)
    for (let i = 1; i < front.length; i++) {
      const [x, y] = front[i - 1],
        [X, Y] = front[i]
      for (let j = 0; j < 5; j++) {
        const t = r(1)
        feather(mix(x, X, t), mix(y, Y, t) + 12, r(16, 53), 0.81)
      }
    }
    birds(1090, 65, 1)
  }
  sky()
  ranges()
  water()
  cliffs()
  // Graphite and paper grain. Dissolve the edges before the instrument goes on.
  c.globalAlpha = 1
  const px = c.getImageData(0, 0, width, height),
    d = px.data
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const grain = (R() + R() + R() - 1.5) * (0.14 * (255 - d[idx + 1]) + 6)
      for (let k = 0; k < 3; k++) d[idx + k] += grain
      let k = smooth(0, 55, y) * (1 - smooth(535 + 63 * sin(x / 130 + 1), 767 + 16 * cos(x / 75), y))
      d[idx + 3] *= k
    }
  c.putImageData(px, 0, 0)
}
