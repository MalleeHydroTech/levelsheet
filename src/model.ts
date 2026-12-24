export type Datum = 'LGH' | 'AHD' | 'ASS'
export type Policy = {
  rule: 'workbook' | 'fixed' | 'changes'
  fixed: string
  base: string
  rate: string
  per: string
  minimum: string
  months: string
  plateLimit: string
}
export interface Profile {
  organisation: string
  logo: string
  observer: string
  zone: string
  policy: Policy
  sound: boolean
  haptic: boolean
}
export interface Base {
  practice?: boolean
  id: string
  created: string
  modified: string
  date: string
  site: string
  station: string
  observer: string
  instrument: string
  serial: string
  notes: string
  zone: string
  organisation: string
  logo: string
  policy: Policy
  done: boolean
}
export type Point = 'BM' | 'TBM' | 'SSM' | 'PSM' | 'SG' | 'CTR' | 'CTF' | 'WL' | 'TMP' | 'OTH'
export interface Row {
  id: string
  role: 'start' | 'intermediate' | 'change' | 'close'
  type: Point
  name: string
  description: string
  // Generated when an existing measured value changes. Never copy this to a new observation.
  correctionLog?: string
  bs: string
  is: string
  fs: string
  time: string
  // SG. mark = sighted graduation in LGH. adjustment mm positive up
  low: string
  high: string
  mark: string
  stacked: boolean
  step: string
  leftInPlace?: boolean
  adjustment: string
  actionNote: string
  // 'staff' retains the original measured waterline, including an explicit zero.
  // A direct surface sight has no second reading. Gauge and tape use a prior row.
  method: 'surface' | 'staff' | 'gauge' | 'tape'
  ref: string
  water: string
  // CTR offset mm positive means below surveyed contact. direct is the actual tip.
  offsetKind: 'direct' | 'measured' | 'estimated' | 'unknown'
  offset: string
  device: string
  repeat: string
  verified: boolean
}
export interface Survey extends Base {
  kind: 'survey'
  datum: Datum
  registeredOpening?: boolean
  openingCheck?: string
  opening: string
  zero: string
  tieId: string
  tieDatum: 'AHD' | 'LGH'
  tieValue: string
  tieNote: string
  rows: Row[]
  logger: string
  loggerTime: string
  loggerDatum: Datum
}
export interface Shot {
  reading: string
  distance: string
  upper: string
  lower: string
}
export interface PegTest extends Base {
  kind: 'test'
  mode: 'digital' | 'tape' | 'stadia'
  factor: string
  shots: Shot[]
}
export type Job = Survey | PegTest
export type Val = number | null
export type Levels = Record<Datum, Val>
export type Verdict = 'pass' | 'fail' | 'incomplete'
export interface ResultRow {
  // levels is target (water/CTR if applicable), contact is surveyed staff foot
  levels: Levels
  contact: Levels
  hi: Val
  rise: Val
  fall: Val
  error: Val
  repeatDiff: Val
  warnings: string[]
}
export interface SurveyResult {
  rows: ResultRow[]
  datums: Datum[]
  sumBS: number
  sumFS: number
  rise: number
  fall: number
  changes: number
  misclose: Val
  allowance: Val
  verdict: Verdict
  warnings: string[]
}
export interface PegResult {
  distances: Val[]
  delta1: Val
  delta2: Val
  discrepancy: Val
  span: Val
  effective: Val
  normalised: Val
  allowance: Val
  verdict: Verdict
  warnings: string[]
}
