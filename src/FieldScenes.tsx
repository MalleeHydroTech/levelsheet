import { useId, type ReactNode } from 'react'
import { Grain, Pool, Staff } from './FieldEquipment'

const ink = '#17262c',
  water = '#075473',
  ochre = '#943f14',
  grey = '#45575f'
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
function Text({
  x,
  y,
  children,
  colour = ink,
  size = 13,
  align = 'start',
  bold = false,
}: {
  x: number
  y: number
  children: ReactNode
  colour?: string
  size?: number
  align?: 'middle' | 'start' | 'end'
  bold?: boolean
}) {
  return (
    <text x={x} y={y} fontWeight={bold ? 660 : 505} fontSize={size} fill={colour} textAnchor={align}>
      {children}
    </text>
  )
}
// The artwork is generated in millimetres. Keep the registration point
// tied to the sight, independent of page size and zoom.
type View =
  | 'bu07'
  | 'outlet'
  | 'rock'
  | 'staff'
  | 'gauge'
  | 'tape'
  | 'ear'
  | 'detail'
  | 'post'
  | 'control'
  | 'sill'
  | 'cap'
  | 'benchmark'
  | 'peg'
function Drawing({ name, x, y, w, h }: { name: View; x: number; y: number; w: number; h: number }) {
  return (
    <image
      href={'./art/field-' + name + '.png'}
      x={x}
      y={y}
      width={w}
      height={h}
      preserveAspectRatio={name === 'post' ? 'xMidYMin meet' : 'none'}
    />
  )
}
function Point({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="3.35" fill={ochre} stroke="white" strokeWidth="1.25" />
      <circle r="1" fill="#fff" />
    </g>
  )
}
function Drop({ x, start, end, c = water }: { x: number; start: number; end: number; c?: string }) {
  return (
    <g transform={`translate(${x} 0)`} stroke={c} fill={c} strokeWidth="1.15">
      <path d={`M0 ${start}V${end}`} />
      <path d={`M0 ${start}l-2 5 2 -1 2 1Z M0 ${end}l-2 -5 2 1 2 -1Z`} />
    </g>
  )
}
function Tripod({ x, y, h, reverse = false }: { x: number; y: number; h: number; reverse?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${reverse ? -1 : 1} 1)`}>
      <image
        className="tripod-ink"
        href="./art/mounted.png"
        x={-h / 3}
        y={-h}
        width={(2 * h) / 3}
        height={h}
        preserveAspectRatio="xMidYMid meet"
      />
    </g>
  )
}
function Soil({ y = 133, w = 320 }: { y?: number; w?: number }) {
  // The top line is the ground. Keep the hatch below the feet.
  return (
    <g transform={`translate(0 ${y})`}>
      <path d={`M0 0H${w}`} fill="none" stroke="#606264" strokeWidth=".9" />
      {seq(Math.floor(w / 4.3)).map((i) => (
        <path
          key={i}
          d={`M${(i + 1) * 4.26} 0l-3.2 ${3 + ((i * 32) % 5) * 0.65}`}
          stroke="#84817c"
          strokeWidth=".6"
          opacity={0.4 + (i % 8) * 0.055}
        />
      ))}
    </g>
  )
}

// Enlarge a real contact detail from the same model as the main view.
function Detail({
  mark,
  x,
  y,
  cx,
  cy,
  r = 36,
}: {
  mark: 'cap' | 'detail'
  x: number
  y: number
  cx: number
  cy: number
  r?: number
}) {
  const id = 'detail' + useId().replace(/\W/g, '')
  const focus = mark === 'cap' ? 4.6 : 6.5
  return (
    <>
      <defs>
        <clipPath id={id}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
      </defs>
      <path
        d={`M${x} ${y}L${cx} ${cy}`}
        strokeDasharray={`0 ${focus} 180 0`}
        fill="none"
        stroke={ochre}
        strokeWidth="1.05"
      />
      <circle cx={x} cy={y} r={focus} fill="none" stroke="white" strokeWidth="2.6" />
      <circle cx={x} cy={y} r={focus} fill="none" stroke={ochre} strokeWidth="1.25" />
      <g clipPath={`url(#${id})`}>
        <circle cx={cx} cy={cy} r={r} fill="#fff" />
        <Drawing name={mark} x={cx - r} y={cy - r} w={r * 2} h={r * 2} />
      </g>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={grey} strokeWidth=".9" />
    </>
  )
}

export function Orifice() {
  return (
    <>
      <Pool y={35} w={357} end={246} fade={195} />
      <Drawing name="bu07" x={-3.8} y={-1.05} w={198} h={247.5} />
      <path d="M0 35H122M174 35H208" fill="none" stroke={water} strokeWidth="1.2" />
      <rect x={121} width={54} y="35" height={91} fill="#1d6c89" opacity=".1" />
      <path d="M121 35Q123 33 129 35L168 35Q173 33 175 35" fill="none" stroke="#7ad6e7" strokeWidth="1.35" />
      <path stroke={water} fill="none" d="M206 35l10 -12h12" />
      <Text x={233} y={27} colour={water}>
        Water surface
      </Text>
      <g transform="translate(0 30)">
        <path d="M149 96H210L223 74H231" stroke={ochre} strokeWidth="1.25" fill="none" />
        <Point x={148} y={96} />
        <Text x={236} y={60} size={13} colour={ochre} bold>
          Top of cap
        </Text>
        <Text x={236} y={79} size={16} bold>
          0.643mLGH
        </Text>
        <path d="M188 129H211L224 157H231" stroke={water} strokeWidth="1.25" fill="none" />
        <Drop x={204} start={96} end={129} />
        <Text x={219} y={108} bold size={17}>
          40 mm
        </Text>
        <Text x={219} y={123} size={12} colour={grey}>
          Estimated drop
        </Text>
        <Text x={236} y={156} colour={water} bold>
          Outlet centre
        </Text>
        <Text x={236} y={175} size={16} bold>
          0.603mLGH
        </Text>
        <Text x={236} y={193} size={12} colour={grey}>
          Estimated CTR
        </Text>
        <path d="M149 163V178" stroke="#18323d" />
        <Text x={149} y={195} align="middle" bold>
          BU07
        </Text>
      </g>
    </>
  )
}

export function Locations() {
  return (
    <>
      <Pool y={61} end={188} w={320} fade={0} />
      <Drawing name="outlet" x={-8.52} y={77.92} w={270} h={114.48} />
      <Drawing name="gauge" x={17.8125} y={-1.05} w={44.375} h={191.7} />
      <path d="M0 61H22M58 61H320" stroke={water} />
      <rect x={21.7} y="61" width="37" height="127" fill="#38788d" opacity=".16" />
      <path d="M59 38H76L86 21H94M197 61l10 -16h10" stroke={grey} fill="none" />
      <Text x={100} y={24} bold>
        Staff gauge
      </Text>
      <Text x={222} y={48} colour={water} bold>
        Water level
      </Text>
      <path d="M253.5 127.6H266L275 153" stroke={ink} strokeWidth="1.1" fill="none" />
      <Text x={307} y={170} align="end" bold>
        Outlet (CTR)
      </Text>
    </>
  )
}

// The sight is a separate telescope detail. Never stretch the lower end of
// a staff to accommodate a sight several metres above the waterline.
function Eyepiece({ reading }: { reading: number }) {
  const clip = 'lens' + useId().replace(/\W/g, '')
  return (
    <g transform="translate(190 35)">
      <defs>
        <clipPath id={clip}>
          <circle r="30" />
        </clipPath>
      </defs>
      <circle r="32" fill="#26343b" />
      <circle r="30.8" fill="#b9b5a7" />
      <g clipPath={`url(#${clip})`}>
        <rect x="-31" y="-31" width={62} height={62} fill="#e0e0cd" />
        <Staff x={0} top={-32} foot={32} scale={0.5} from={reading - 64} flat />
        <path d="M-31 0H31M0 -31V31M-7 -20H7M-7 20H7" stroke="#131a1c" strokeWidth=".7" fill="none" />
      </g>
    </g>
  )
}
export function WaterSight({ wet, sample }: { wet: boolean; sample: boolean }) {
  const depth = wet ? (sample ? 80 : 125) : 0
  const reading = wet ? (sample ? 3012 : 2000) : 1875
  const foot = wet ? 145 : 111,
    scale = 0.58,
    line = foot - depth * scale
  const witness = wet ? line + 11 : line - 10
  return (
    <>
      <Pool y={line} end={166} w={155} fade={14} />
      <Drawing name="rock" x={64 - 113 * scale} y={foot - 2 * scale} w={226 * scale} h={104 * scale} />
      <Drawing name="staff" x={64 - 34 * scale} y={foot - 260 * scale} w={68 * scale} h={260 * scale} />
      {wet && <rect x={45.5} y={line} width={37} height={foot - line} fill="#2d819f" opacity=".135" />}
      <path
        d={`M0 ${line}H46M82 ${line}H143L155 ${witness}H164`}
        stroke={water}
        strokeWidth="1.3"
        fill="none"
      />
      <path d={`M44 ${line}Q46 ${line - 2} 50 ${line}H81`} stroke="#117599" strokeWidth=".85" fill="none" />
      {wet && (
        <>
          <path d={`M82 ${foot}H137`} stroke={grey} strokeWidth="1" />
          <Drop x={126} start={line} end={foot} />
        </>
      )}
      <Eyepiece reading={reading} />
      <Text x={230} y={30} colour={ochre} bold>
        Level sight
      </Text>
      <Text x={230} y={51} size={17} bold>
        {(reading / 1000).toFixed(3)} m
      </Text>
      <Text x={169} y={witness + 3} colour={water} bold>
        {wet ? 'Water above foot' : 'Water at foot'}
      </Text>
      <Text x={169} y={witness + 25} size={17} bold>
        {wet ? (depth / 1000).toFixed(3) + ' m' : 'No offset'}
      </Text>
      {wet && (
        <Text x={169} y={156} size={12} colour={grey}>
          {sample ? 'Foot 1.551mLGH' : 'Staff foot on rock'}
        </Text>
      )}
    </>
  )
}
export function PlateReading({ tape }: { tape: boolean }) {
  const scale = 0.328,
    top = 36,
    line = top + 309 * scale
  const side = tape ? 105 : 75.3
  return (
    <>
      <Pool y={line} w={160} end={166} />
      {tape ? (
        <Drawing name="tape" x={side - 322 * scale} y={top - 20 * scale} w={340 * scale} h={340 * scale} />
      ) : (
        <Drawing name="gauge" x={58 - 62.5 * scale} y={top - 110 * scale} w={125 * scale} h={540 * scale} />
      )}
      <path d={`M${side} ${top}H157`} stroke={ochre} strokeWidth="1.1" />
      {tape ? (
        <Drop x={132} start={top} end={line} />
      ) : (
        <rect x="39" y={line} width="38" height={166 - line} fill="#247492" opacity=".16" />
      )}
      <path d={`M0 ${line}H158`} stroke={water} strokeWidth="1.1" fill="none" />
      <Point x={side} y={top} />
      <Text x={166} y={23} colour={ochre} bold>
        {tape ? 'Surveyed contact' : '2.000 m graduation'}
      </Text>
      <Text x={166} y={44} bold size={16}>
        1.985mLGH
      </Text>
      <Text x={166} y={85} size={13} colour={grey}>
        {tape ? 'Measure vertically' : 'Plate 15 mm low'}
      </Text>
      <Text x={166} y={125} colour={water} bold>
        {tape ? 'Tape drop' : 'Gauge reading'}
      </Text>
      <Text x={166} y={146} size={17} bold>
        {tape ? '0.309 m' : '1.691 m'}
      </Text>
    </>
  )
}
export function CheckPlate({ repeat }: { repeat: boolean }) {
  return (
    <>
      <Drawing name="ear" x={5} y={0} w={83} h={166} />
      <Detail mark="detail" x={57} y={67.7} cx={109} cy={107} />
      <Text x={109} y={159} size={12} align="middle" bold>
        Folded ear
      </Text>
      {repeat ? (
        <>
          <Text x={157} y={25} bold colour={ochre}>
            2 m graduation
          </Text>
          <Text x={157} y={55} colour={grey}>
            Before the move
          </Text>
          <Text x={157} y={74} size={16} bold>
            1.985mLGH
          </Text>
          <Text x={157} y={99} colour={grey}>
            After the move
          </Text>
          <Text x={157} y={118} size={16} bold>
            1.986mLGH
          </Text>
          <Text x={157} y={149} size={16} colour={water} bold>
            Difference +1 mm
          </Text>
        </>
      ) : (
        <>
          <Text x={157} y={21} colour={grey}>
            Target
          </Text>
          <Text x={157} y={40} size={16} bold>
            2.000mLGH
          </Text>
          <Text x={157} y={69} colour={ochre} bold>
            2 m graduation
          </Text>
          <Text x={157} y={89} size={16} bold>
            1.985mLGH
          </Text>
          <Text x={157} y={123} size={19} bold colour={water}>
            15 mm low
          </Text>
          <Text x={157} y={148} size={12} colour={grey}>
            Check closure first.
          </Text>
        </>
      )}
    </>
  )
}

function Pin({ x, y }: { x: number; y: number }) {
  return <Drawing name="benchmark" x={x - 36.48} y={y - 1.52} w={72.96} h={19} />
}
export function Move({ first }: { first: boolean }) {
  if (first)
    return (
      <>
        <Soil />
        <Pin x={257} y={115.52} />
        <Staff x={257} top={1} foot={115.52} scale={(115.52 - 35.625) / 1425} />
        <Tripod x={49} y={134} h={105} />
        <path d="M58 35.625H254" fill="none" strokeWidth="1.25" stroke={ochre} strokeDasharray="4 2" />
        <Drop x={230} start={35.625} end={115.52} />
        <path d="M226 115.52H252" stroke={grey} />
        <Text x={153} y={24} align="middle" colour={ochre} bold>
          Line of sight
        </Text>
        <Text x={148} y={68} align="middle">
          Backsight
        </Text>
        <Text x={148} y={89} size={17} bold align="middle">
          1.425 m
        </Text>
        <Text x={304} y={160} align="end" bold>
          BM1 3.500mLGH
        </Text>
      </>
    )
  // Keep the staff and post at one scale. The 1 m plate leaves 100 mm
  // of bare post at each end. The example readings are independent.
  const s = 0.08,
    capY = 56,
    postHeight = 1200 * s,
    postWidth = 140 * s
  return (
    <>
      <Soil y={capY + postHeight} w={72} />
      <Drawing name="post" x={35 - postWidth / 2} y={capY} w={postWidth} h={postHeight} />
      <Staff x={35} foot={capY} scale={s} top={0} />
      <Detail mark="cap" x={35} y={capY} cx={103} cy={69} r={40} />
      <Text x={103} y={128} size={12} align="middle" bold>
        Post cap
      </Text>
      <Text x={157} y={20} colour={ochre} bold>
        1. Foresight
      </Text>
      <Text x={157} y={40} size={17} bold>
        2.100 m
      </Text>
      <Text x={157} y={67} colour={grey}>
        Keep the staff still.
      </Text>
      <Text x={157} y={85} colour={grey}>
        Move the level.
      </Text>
      <Text x={157} y={119} colour={water} bold>
        2. Backsight
      </Text>
      <Text x={157} y={139} size={17} bold>
        1.738 m
      </Text>
    </>
  )
}

// Keep the staff centred as the instrument moves. The view ends at
// the cap. The magnifier shows the contact, not the plate lower down.
export function ChangeSight({ back }: { back: boolean }) {
  const reading = back ? 1738 : 2100
  const axis = back ? water : ochre
  const scale = 0.066,
    cap = 160,
    line = cap - reading * scale
  const instrument = back ? 272 : 48,
    inset = back ? 74 : 246
  const base = line + (95 * (134 - 35.625)) / 105
  return (
    <>
      <g transform={back ? 'translate(226 0)' : undefined}>
        <Soil y={base - 1} w={94} />
      </g>
      <Tripod x={instrument} y={base} h={95} reverse={back} />
      <Staff x={160} foot={cap} top={0} scale={scale} />
      <Drawing name="post" x={160 - 70 * scale} y={cap} w={140 * scale} h={1200 * scale} />
      <path
        d={`M${back ? 262 : 58} ${line}H${back ? 163 : 157}`}
        strokeDasharray="4 2"
        fill="none"
        strokeWidth="1.15"
        stroke={axis}
      />
      <Drop x={back ? 180 : 140} start={line} end={cap} c={axis} />
      <Detail mark="cap" x={160} y={cap} cx={inset} cy={92} r={39} />
      <Text x={inset} y={17} colour={axis} align="middle" bold>
        {back ? 'Backsight' : 'Foresight'}
      </Text>
      <Text x={inset} y={39} size={18} bold align="middle">
        {(reading / 1000).toFixed(3)} m
      </Text>
      <Text x={inset} y={152} size={12} bold align="middle">
        {back ? 'Same spot' : 'Post cap'}
      </Text>
      <Text x={instrument} y={back ? 23 : 136} size={12} align="middle" colour={grey}>
        {back ? 'New setup' : 'First setup'}
      </Text>
    </>
  )
}

export function ClosingSight() {
  const foot = 117,
    line = 47,
    height = 93
  const base = line + (height * (134 - 35.625)) / 105
  return (
    <>
      <Soil y={foot + 17.48} />
      <Pin x={49} y={foot} />
      <Staff x={49} top={1} foot={foot} scale={(foot - line) / 1062} />
      <Tripod x={270} y={base} h={height} reverse />
      <path d="M52 47H261" stroke={ochre} strokeWidth="1.2" strokeDasharray="4 2" />
      <Drop x={74} start={line} end={foot} />
      <path d="M54 117H78" stroke={grey} />
      <Text x={155} y={18} align="middle" colour={ochre} bold>
        Closing foresight
      </Text>
      <Text x={155} y={38} align="middle" size={17} bold>
        1.062 m
      </Text>
      <Text x={91} y={74} colour={grey}>
        Opening RL
      </Text>
      <Text x={91} y={92} size={15} bold>
        3.500mLGH
      </Text>
      <Text x={91} y={117} colour={water} bold>
        1 mm high
      </Text>
      <Text x={12} y={160} bold>
        BM1
      </Text>
      <Text x={306} y={160} align="end" bold>
        Closing RL 3.501mLGH
      </Text>
    </>
  )
}

// One contact, viewed across the channel and along the flow path.
// Use the same x origin in each section. In the second view only, show
// where the upstream pool meets the crest as flow stops.
export function Control() {
  return (
    <>
      <Text x={5} y={16} bold>
        Across the sill
      </Text>
      <Text x={310} y={16} bold colour={ochre} align="end">
        Low point
      </Text>
      <Drawing name="sill" x={0} y={28} w={320} h={68} />
      <path d="M155 76L215 25H310" stroke={ochre} fill="none" strokeWidth="1.1" />
      <Point x={155} y={76} />
      <Text x={5} y={124} bold>
        Along the channel
      </Text>
      <Text x={310} y={124} bold colour={ochre} align="end">
        Cease to flow
      </Text>
      <Pool y={151} w={155} end={212} fade={0} />
      <Drawing name="control" x={0} y={149} w={320} h={68} />
      <path d="M0 151H155" stroke={water} strokeWidth="1.2" />
      <path d="M155 151L199 133H310" fill="none" stroke={ochre} strokeWidth="1.1" />
      <Point x={155} y={151} />
      <Text x={8} y={171} colour={water} bold size={12}>
        Water level
      </Text>
      <Text x={6} y={235} colour={grey} size={12}>
        Upstream
      </Text>
      <Text x={314} y={235} colour={grey} size={12} align="end">
        Downstream
      </Text>
    </>
  )
}
export function Datums() {
  // Distinct objects: the benchmark is on the bank, separate from the gauge.
  return (
    <>
      <path d="M0 57.48H64L69 98 79 145 84 167H0Z" fill="#d4d1cb" />
      <Grain x={0} y={61} w={54} h={105} />
      <Pin x={32} y={40} />
      <Pool y={98} w={105} end={167} fade={15} />
      <path d="M0 57.48H64L69 98 79 145 84 167H0Z" fill="#999891" opacity=".35" />
      <Point x={32} y={40} />
      <Text x={8} y={22} bold>
        BM1
      </Text>
      <Text x={150} y={22} align="middle" bold>
        Local gauge
      </Text>
      <Text x={266} y={22} align="middle" bold>
        AHD
      </Text>
      <Text x={98} y={91} size={12} colour={water}>
        Water at 10:42 AEST
      </Text>
      <Text x={98} y={140} size={12} colour={grey}>
        Gauge zero
      </Text>
      {['3.500', '1.631', '0.000'].map((v, i) => {
        const y = [40, 98, 148.6][i],
          c = [ink, water, grey][i]
        return (
          <g key={v}>
            <path d={`M${i ? 69 : 36} ${y}H310`} stroke={c} strokeDasharray="3 2" strokeWidth=".95" />
            <Text x={150} y={y + 18} colour={c} align="middle" bold size={15}>
              {v} m
            </Text>
            <Text x={266} y={y + 18} colour={c} align="middle" bold size={15}>
              {(Number(v) + 72).toFixed(3)} m
            </Text>
          </g>
        )
      })}
    </>
  )
}
export function Pegs() {
  return (
    <>
      {[0, 1].map((i) => {
        const x = i ? 44 : 160
        return (
          <g key={i} transform={`translate(0 ${i * 103})`}>
            <Soil y={85} />
            {[15, 305].map((u) => (
              <g key={u}>
                <Drawing name="peg" x={u - 3.35} y={78.65} w={6.7} h={6.35} />
                <Staff x={u} top={5} foot={79} scale={0.047} />
              </g>
            ))}
            <path d="M18 33H302" stroke={i ? water : ochre} strokeWidth="1.15" strokeDasharray="4 2" />
            <Tripod x={x} h={56} y={86} reverse={!!i} />
            <Text x={26} y={21} bold>
              A
            </Text>
            <Text x={293} y={21} bold align="end">
              B
            </Text>
            <Text x={160} y={20} align="middle" bold>
              {i ? '2. Near peg A' : '1. Midway between pegs'}
            </Text>
            <Text
              x={i ? 27 : 86}
              y={i ? 46 : 60}
              size={i ? 10.8 : 14}
              colour={i ? water : ochre}
              bold
              align="middle"
            >
              {i ? '5 m' : '25 m'}
            </Text>
            <Text x={i ? 178 : 234} y={60} size={14} colour={i ? water : ochre} bold align="middle">
              {i ? '45 m' : '25 m'}
            </Text>
          </g>
        )
      })}
    </>
  )
}
