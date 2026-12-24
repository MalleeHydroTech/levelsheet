import { useId, useState, type ReactNode } from 'react'
import {
  ZoomIn,
  ZoomOut,
  FileText,
  Table2,
  FileJson,
  Smartphone,
  WifiOff,
  Archive,
  ArrowRight,
} from 'lucide-react'

import { Icon, Panel } from './controls'
import { Materials } from './FieldEquipment'
import {
  ChangeSight,
  ClosingSight,
  CheckPlate,
  Control,
  Datums,
  Locations,
  Move,
  Orifice,
  Pegs,
  PlateReading,
  WaterSight,
} from './FieldScenes'

// Field diagrams. Each height is local to one worked example. Never use these values
// to reduce an observation. The screen, the offline guide and the A4 handout share the artwork.
const ink = '#20282c',
  grey = '#465458',
  ochre = '#914215',
  water = '#07577c'
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
function Label({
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
  align?: 'start' | 'end' | 'middle'
  bold?: boolean
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 670 : 510} fill={colour} textAnchor={align}>
      {children}
    </text>
  )
}
function Line({
  x,
  y,
  u,
  v = y,
  c = ink,
  dash,
  w = 1,
}: {
  x: number
  y: number
  u: number
  v?: number
  c?: string
  dash?: string
  w?: number
}) {
  return <line x1={x} y1={y} x2={u} y2={v} strokeWidth={w} stroke={c} strokeDasharray={dash} />
}
function Contact({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="4" fill="#fff" stroke={ochre} strokeWidth="1.5" />
      <circle cx={x} cy={y} r="1.75" fill={ochre} />
    </g>
  )
}
export const figures = {
  surface: [
    'Staff at the surface',
    'The staff foot touches the water surface. The sight gives the water level directly.',
  ],
  staff: [
    'Staff on a submerged support',
    'Read the waterline up from the foot without moving the staff. LevelSheet adds this reading to the reduced level of the foot.',
  ],
  gauge: [
    'Reading a staff gauge',
    'The graduation is 15 mm low. LevelSheet subtracts 15 mm from the observed reading.',
  ],
  tape: [
    'Tape-down from a surveyed point',
    'LevelSheet subtracts the vertical drop to the water from the reduced level of the surveyed contact.',
  ],
  datum: [
    'Two datums, one mark',
    'A gauge zero of 72.000mAHD connects local gauge heights to Australian Height Datum.',
  ],
  change: [
    'Change point',
    'Keep the staff on the post cap while you move the level. Take the backsight on the same spot as the foresight.',
  ],
  foresight: [
    'Foresight on the post cap',
    'The first setup gives a foresight of 2.100 m. Keep the staff on the cap while you move the level.',
  ],
  backsight: [
    'Backsight on the post cap',
    'The sight from the new setup reads 1.738 m. The staff has stayed on the same spot on the cap.',
  ],
  return: [
    'Closing foresight on BM1',
    'The closing foresight is 1.062 m on the same brass pin. The closing reduced level is 3.501mGD, 1 mm above the opening level.',
  ],
  start: [
    'Backsight on a benchmark',
    'LevelSheet adds the backsight to the reduced level of BM1 to find the height of instrument.',
  ],
  plate: [
    'Check the gauge plate',
    'The staff rests on the folded corner of the plate at the 2 m graduation. The graduation is 15 mm low.',
  ],
  repeat: [
    'Repeat sight',
    'After moving the level, rest the staff on the same folded ear. Compare the two reduced levels.',
  ],
  ctr: [
    'Cease to record at a BU07 orifice',
    'The levelling staff rests on top of the submerged cap. The outlet is in line with the galvanised pipe. Its centre is an estimated 40 mm below the staff foot in this example.',
  ],
  ctf: [
    'Cease to flow',
    'Both views show the same point. At cease to flow, the upstream water just reaches the lowest part of the rock sill.',
  ],
  close: [
    'Check the misclose',
    'The closing level is 1 mm higher than the opening level. The limit in this example is 4 mm.',
  ],
  pegs: [
    'Two-peg test',
    'Keep the pegs 50 m apart for this example. Read both pegs from the midpoint. Move the level near peg A and read both again.',
  ],
  points: [
    'Identify the point',
    'The gauge plate shows the water level. The centre of the submerged outlet is the cease to record point in this example.',
  ],
  register: [
    'Office register',
    'The station number links a station to a benchmark. An instrument has its own row.',
  ],
  files: ['What to keep', 'Read the PDF, analyse the CSV and restore the JSON.'],
  offline: [
    'Work offline',
    'Open the app with a connection, test it offline and keep a backup outside this browser.',
  ],
} as const
export type Picture = keyof typeof figures
// Callers that print or export need the bare SVG. The app uses the same scene
// in its existing panel, with a larger, locally scrollable view on small screens.
export function InspectArt({ kind, sample = false }: { kind: Picture; sample?: boolean }) {
  const [open, show] = useState(false)
  const [zoomed, zoom] = useState(false)
  const [title, desc] = figures[kind]
  return (
    <>
      <button
        type="button"
        className="inspect-art"
        aria-label={'Enlarge diagram, ' + title}
        aria-description={desc}
        aria-haspopup="dialog"
        onClick={() => {
          zoom(false)
          show(true)
        }}
      >
        <FieldArt kind={kind} sample={sample} />
      </button>
      {open && (
        <Panel wide title={title} close={() => show(false)}>
          <div className="art-inspector">
            <div
              className={'art-window' + (zoomed ? ' enlarged' : '')}
              tabIndex={0}
              role="region"
              aria-label={title}
            >
              <FieldArt kind={kind} sample={sample} />
            </div>
            <div className="art-tools">
              <p>{desc}</p>
              <Icon label={zoomed ? 'Fit diagram' : 'Zoom in'} onClick={() => zoom(!zoomed)}>
                {zoomed ? <ZoomOut /> : <ZoomIn />}
              </Icon>
            </div>
          </div>
        </Panel>
      )}
    </>
  )
}

function PictureBody({ kind: k, sample = false }: { kind: Picture; sample?: boolean }) {
  switch (k) {
    case 'staff':
    case 'surface':
      return <WaterSight wet={k === 'staff'} sample={sample} />
    case 'tape':
    case 'gauge':
      return <PlateReading tape={k === 'tape'} />
    case 'foresight':
    case 'backsight':
      return <ChangeSight back={k === 'backsight'} />
    case 'return':
      return <ClosingSight />
    case 'change':
    case 'start':
      return <Move first={k === 'start'} />
    case 'plate':
    case 'repeat':
      return <CheckPlate repeat={k === 'repeat'} />
    case 'datum':
      return <Datums />
    case 'ctr':
      return <Orifice />
    case 'points':
      return <Locations />
    case 'pegs':
      return <Pegs />
    case 'ctf':
      return <Control />
  }
  if (k === 'close')
    return (
      <>
        <rect x={31} y={40} width={258} height={64} rx={3} fill="#e4eff1" />
        <path d="M31 40V76M289 40V76" stroke={water} strokeWidth="1.25" />
        <path d="M160 40V76" stroke={water} strokeDasharray="3 3" />
        <path d="M160 68H192.25" stroke={ochre} strokeWidth="4" />
        <Line x={31} y={68} u={289} w={1.6} />
        {seq(9).map((i) => (
          <g key={i}>
            <Line x={31 + 32.25 * i} y={64} v={74} u={31 + 32.25 * i} />
            {i % 2 === 0 && (
              <Label x={31 + 32.25 * i} y={95} align="middle" size={12}>
                {i > 4 ? '+' : ''}
                {i - 4}
              </Label>
            )}
          </g>
        ))}
        <Line x={192.25} y={25} u={192.25} v={68} c={ochre} w={2} />
        <Contact x={192.25} y={68} />
        <Label x={192} y={19} size={16} align="middle" bold colour={ochre}>
          +1 mm
        </Label>
        <Label x={160} y={129} align="middle" bold>
          3.501 m − 3.500 m = +0.001 m
        </Label>
        <Label x={160} y={147} size={12} align="middle" colour={grey}>
          Limit in this run ±4 mm
        </Label>
      </>
    )
  if (k === 'register')
    return (
      <>
        <rect x="3" width="314" y="3" height="41" rx="4" fill="#e4eff1" />
        <Label x={12} y={19} bold>
          Station 123456
        </Label>
        <Label x={12} y={38} size={12}>
          Wattleglass Creek at Lantern Bend
        </Label>
        <path d="M19 44v49h16 M19 61h16" fill="none" strokeWidth="1.35" stroke={grey} />
        <Label x={40} y={66} bold>
          BM1
        </Label>
        <Label x={99} y={66}>
          3.500mGD
        </Label>
        <Label x={40} y={97} bold>
          TBM2
        </Label>
        <Label x={99} y={97}>
          Do not use
        </Label>
        <Label x={230} y={66} colour={water} size={12}>
          Primary
        </Label>
        <Label x={230} y={97} colour={ochre} size={12}>
          Withdrawn
        </Label>
        <Line x={12} u={308} y={111} c="#bdb9ad" />
        <Label x={12} y={136} bold>
          Instrument
        </Label>
        <Label x={112} y={136}>
          SDL50
        </Label>
        <Label x={304} y={136} align="end">
          DEMO-001
        </Label>
      </>
    )
  const file = k === 'files',
    icons = file ? [FileText, Table2, FileJson] : [Smartphone, WifiOff, Archive]
  return (
    <>
      {icons.map((Icon, i) => (
        <g key={i} transform={'translate(' + (53 + 107 * i) + ' 0)'}>
          <rect x="-24" y="10" width="48" height="48" rx="10" fill={i === 2 ? '#f6e9d8' : '#e4eff1'} />
          <Icon x={-15} y={19} width={30} height={30} stroke={i === 2 ? ochre : water} strokeWidth={1.45} />
          {!file && i < 2 && <ArrowRight x={44} y={27} width="18" height="18" stroke={grey} />}
          <Label x={0} y={77} align="middle" bold>
            {(file ? ['PDF', 'CSV', 'JSON'] : ['Open online', 'Test offline', 'Back up'])[i]}
          </Label>
          <Label x={0} y={97} align="middle" size={12} colour={grey}>
            {(file ? ['Read', 'Analyse', 'Restore'] : ['Wait for ready', 'Reopen app', 'Save JSON'])[i]}
          </Label>
        </g>
      ))}
    </>
  )
}
export function FieldArt({ kind, sample = false }: { kind: Picture; sample?: boolean }) {
  const id = 'ls-' + kind + '-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [title, desc] = figures[kind]
  const short = kind === 'files' || kind === 'offline'
  const heights: Partial<Record<Picture, number>> = {
    points: 188,
    pegs: 203,
    datum: 178,
    ctf: 245,
    close: 158,
    register: 158,
  }
  const frame = kind === 'ctr' ? '360 246' : '320 ' + (short ? 116 : (heights[kind] ?? 166))
  const body = <PictureBody kind={kind} sample={sample} />
  return (
    <svg
      className="field-art"
      data-picture={kind}
      viewBox={'0 0 ' + frame}
      role="img"
      aria-labelledby={id + '-title ' + id + '-desc'}
    >
      <title id={id + '-title'}>{title}</title>
      <desc id={id + '-desc'}>{desc}</desc>
      {short || kind === 'register' || kind === 'close' ? body : <Materials prefix={id}>{body}</Materials>}
    </svg>
  )
}
