import { createContext, useContext, useId, type ReactNode } from 'react'

// Drawing coordinates are independent of the reduction engine. Equipment details
// use millimetres, with the zero at the physical contact. No external textures.
const series = (n: number) => Array.from({ length: n }, (_, i) => i)
function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const tidy = (x: number) => Math.round(x * 100) / 100
const palette = {
  rail: ['#45535a', '#f2f2ea', '#b9c2c1', '#758188', '#34424a', '#bec9cc', '#f0f0eb', '#59656c'],
  face: ['#a5acaf', '#f2f2ec', '#fffcf3', '#fffcf5', '#e1e3df'],
  water: ['#bfdde5', '#d9e9ec', '#dce9ed', '#e8f0f2', '#eff5f6'],
} as const
const ids = createContext('')
function url(prefix: string, name: string) {
  return `url(#${prefix}-${name})`
}
export function usePaint(name: string) {
  return url(useContext(ids), name)
}
const vertical = ['water']
// Fine, irregular zinc crystals. Use paths rather than a scaled SVG pattern:
// mobile print engines can rasterise the whole page for each repeated texture.
export function Grain({
  x,
  y,
  w,
  h,
  amount = 1,
}: {
  x: number
  y: number
  w: number
  h: number
  amount?: number
}) {
  const r = random(528)
  const n = Math.min(315, Math.ceil((w * h * amount) / 50))
  return (
    <g transform={`translate(${x} ${y})`}>
      {['#192a38', '#fffcec'].map((fill, i) => (
        <path
          key={i}
          fill={fill}
          opacity={i ? 0.32 : 0.16}
          d={series(n)
            .map(() => {
              const px = tidy(r() * (w - 4) + 1.4),
                py = tidy(r() * (h - 4) + 1.4),
                l = tidy(r() * 2.4)
              return `M${px} ${py}l${l} -0.6 0.5 ${tidy(r() * 1.5)} -${l} 0.2Z`
            })
            .join('')}
        />
      ))}
    </g>
  )
}
export function Materials({ prefix, children }: { prefix: string; children: ReactNode }) {
  return (
    <ids.Provider value={prefix}>
      <defs>
        {Object.entries(palette).map(([name, stops]) => {
          const down = vertical.includes(name)
          return (
            <linearGradient
              key={name}
              id={prefix + '-' + name}
              x2={down ? '0%' : '100%'}
              y2={down ? '100%' : '0%'}
            >
              {stops.map((color, i) => (
                <stop key={i} offset={i / (stops.length - 1)} stopColor={color} />
              ))}
            </linearGradient>
          )
        })}

        <linearGradient id={prefix + '-fade'}>
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      {children}
    </ids.Provider>
  )
}

// Keep the face legible on distant staffs by widening it in elevation views only.
// The reading positions are always vertical distances from the sole.
// Draw the E face from the foot up. Each band is 100 mm. Two free bars follow
// the three arms. The marks swap sides at each decimetre, colours at each metre.
const digits = [
  'M1 0H7V30H1Z',
  'M1 5L4 0V30M1 30H7',
  'M1 0H7V15H1V30H7',
  'M1 0H7V30H1M2 15H7',
  'M1 0V15H7M6 0V30',
  'M7 0H1V15H7V30H1',
  'M7 0H1V30H7V15H1',
  'M1 0H7L3 30',
  'M1 0H7V30H1V0M1 15H7',
  'M7 15H1V0H7V30H1',
]
function eBand(n: number) {
  const x = n % 2 ? 24.5 : 8.5
  const ink = Math.floor(n / 10) % 2 ? '#ae261c' : '#121817'
  return (
    <g key={n} transform={`translate(0 ${-100 * (n + 1)})`} fill={ink}>
      <path
        transform={n % 2 ? '' : 'translate(52 0) scale(-1 1)'}
        d="M8 0h36v.85H28V10H18V20H28V30H18V40H28V50H8ZM8 60H18V70H8ZM8 80H18V90H8Z"
      />
      <g
        fill="none"
        stroke={ink}
        strokeWidth="1.9"
        strokeLinecap="square"
        transform={`translate(${x} 60) scale(1 1.07)`}
      >
        <path d={digits[Math.floor(n / 10)]} />
        <path transform="translate(10.5 0)" d={digits[n % 10]} />
      </g>
    </g>
  )
}

export function Staff({
  x,
  foot,
  top,
  scale,
  from = 0,
  flat = false,
}: {
  x: number
  foot: number
  top: number
  scale: number
  from?: number
  flat?: boolean
}) {
  const clip = 'staff' + useId().replace(/\W/g, '')
  const rail = usePaint('rail'),
    face = usePaint('face'),
    side = flat ? 0 : 10
  const height = (foot - top) / scale,
    lo = Math.floor(from / 100)
  return (
    <g
      transform={`translate(${x} ${foot}) scale(${scale < 0.08 ? 0.091 : scale} ${scale})`}
      data-equipment="levelling-staff"
      data-base-mm={from}
    >
      <defs>
        <clipPath id={clip}>
          <rect x="-35" y={-height} width="75" height={height} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <g transform={`translate(${-26 - side / 2} ${from})`}>
          <rect x="0" width="52" height={height + 8} y={-height - from - 4} fill={face} stroke="#35454c" />
          {[0, 47].map((x) => (
            <rect key={x} x={x} y={-height - from - 4} width="5" height={height + 8} fill={rail} />
          ))}
          {!flat && (
            <>
              <rect
                x="52"
                width="10"
                y={-height - from - 4}
                height={height + 8}
                fill="#879397"
                stroke="#435059"
              />
              <rect x="55" width="4.5" y={-height - from - 4} height={height + 8} fill="#38454a" />
              <path d={`M61 0V${-height - from - 4}`} stroke="#d6dedd" strokeWidth="1.25" />
            </>
          )}
          {series(Math.ceil((from + height) / 100) - lo).map((i) => eBand(i + lo))}
          {from === 0 && (
            <g>
              <rect
                x="-1"
                y="-6.3"
                width={54 + side}
                height="6.3"
                fill={rail}
                stroke="#24333a"
                strokeWidth=".8"
              />
              <path d={`M-1 -5.2H${53 + side}M-1 -1.3H${53 + side}`} stroke="#fff" strokeWidth=".6" />
              {[5, 46].map((x) => (
                <circle key={x} cx={x} cy="-3.2" r="1.35" fill="#364247" />
              ))}
            </g>
          )}
        </g>
      </g>
    </g>
  )
}

// Short flecks follow the water surface. The straight datum line stays clear
// of any measuring face. There is no displacement of graduations under water.
function glints(seed: number, w: number, h: number) {
  const r = random(seed)
  return series(Math.floor(w * 0.43))
    .map(() => {
      const x = tidy(w * r()),
        y = tidy(h * r() ** 2),
        l = tidy(1 + 17 * r() ** 2)
      return `M${x} ${y}l${l} -.32 -${tidy(l * 0.85)} ${tidy(0.58 + r() * 0.7)}z`
    })
    .join('')
}
export function Pool({
  y,
  w = 162,
  end = 180,
  fade = 22,
}: {
  y: number
  w?: number
  end?: number
  fade?: number
}) {
  const wash = usePaint('water'),
    overlay = usePaint('fade')
  const h = end - y // Only the part below the observed waterline is tinted.
  return (
    <g transform={`translate(0 ${y})`}>
      <rect y="0" width={w} height={h} fill={wash} />
      <path d={glints(789, w - 15, h)} fill="#fff" opacity=".78" />
      <path d={glints(133, w - 15, h)} fill="#39758b" opacity=".27" />
      <path d={`M0 0H${w}`} stroke="#125975" strokeWidth="1.25" />
      <path d={`M0 1.25H${w}`} stroke="#edffff" strokeWidth="1.15" />
      {fade > 0 && <rect x={w - fade} width={fade + 0.5} y="-1" height={h + 1.5} fill={overlay} />}
    </g>
  )
}
