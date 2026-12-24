import { z } from 'zod'
import { datumLabel, gaugeName, plateAction } from './presentation'
import { savedRegister } from './registerBackup'
import { officeDate } from './dates'
import type { Register } from './register'
import type { Job, Profile, Row, Policy, Val, Datum, Point } from './model'
import { decimal, reduceSurvey, reduceTest, usesReference } from './engine'
export const defaults: Policy = {
  rule: 'workbook',
  fixed: '4',
  base: '1',
  rate: '1',
  per: '20',
  minimum: '40',
  months: '1',
  plateLimit: '6',
}
export const zones: Record<string, number> = { AEST: 600, ACST: 570, AWST: 480, UTC: 0, NZST: 720 }
export const uid = () => crypto.randomUUID()
export function nextTest(date: string, months: string) {
  const [y, m, d] = date.split('-').map(Number)
  const next = m - 1 + Number(months)
  return Date.UTC(y, next, Math.min(d, new Date(Date.UTC(y, next + 1, 0)).getUTCDate()))
}
export const clock = (zone: string, at = Date.now()) => new Date(at + zones[zone] * 60000).toISOString()
export const hhmm = (zone: string) => clock(zone).slice(11, 16)
export const when = (date: string) => {
  const v = new Date(date + 'T12:00:00')
  return isNaN(v.getTime()) ? 'Undated' : officeDate(date)
}
export const name = (job: Job) =>
  job.kind === 'survey'
    ? [job.station, job.site].filter(Boolean).join(' ') || 'Level run'
    : job.instrument || job.serial || 'Two-peg test'
export const fmt = (n: Val | undefined, d?: number) =>
  n == null || !Number.isFinite(n)
    ? ''
    : n.toFixed(d ?? (Math.abs(n * 1000 - Math.round(n * 1000)) > 0.000001 ? 4 : 3))
export const mm = (n: Val, signed = true) =>
  n == null ? '' : (signed && n > 0 ? '+' : '') + Number(n.toFixed(3)) + ' mm'
export const metre = (n: Val, d: Datum) => (n == null ? '' : fmt(n) + 'm' + datumLabel(d))
export const points: Record<Point, string> = {
  SG: 'Staff gauge',
  BM: 'Benchmark',
  TBM: 'Temporary benchmark',
  SSM: 'State survey mark',
  PSM: 'Permanent survey mark',
  CTR: 'Cease to record',
  CTF: 'Cease to flow',
  WL: 'Water level',
  TMP: 'Temporary point',
  OTH: 'Other',
}
export const datums = { LGH: 'GD · Gauge datum', AHD: 'Australian Height Datum', ASS: 'Assumed datum' }
export function profile(): Profile {
  const offset = Intl.DateTimeFormat().resolvedOptions().timeZone
  return {
    zone: /Perth/.test(offset)
      ? 'AWST'
      : /Adelaide|Darwin|Broken_Hill/.test(offset)
        ? 'ACST'
        : /Auckland/.test(offset)
          ? 'NZST'
          : 'AEST',
    organisation: '',
    logo: '',
    policy: { ...defaults },
    observer: '',
    haptic: true,
    sound: true,
  }
}
export function row(fields: Partial<Row> = {}): Row {
  return {
    id: uid(),
    role: 'intermediate',
    type: 'SG',
    name: '',
    description: '',
    bs: '',
    is: '',
    fs: '',
    low: '',
    high: '',
    step: '1',
    mark: '',
    stacked: false,
    adjustment: '',
    actionNote: '',
    time: '',
    method: 'staff',
    ref: '',
    water: '',
    offset: '',
    offsetKind: 'unknown',
    device: '',
    repeat: '',
    verified: false,
    ...fields,
  }
}
export const shot = () => ({ reading: '', distance: '', upper: '', lower: '' })
export function newJob(p: Profile, kind: Job['kind']): Job {
  const now = new Date().toISOString()
  const base = {
    id: uid(),
    created: now,
    modified: now,
    date: clock(p.zone).slice(0, 10),
    site: '',
    station: '',
    notes: '',
    instrument: '',
    serial: '',
    observer: p.observer,
    organisation: p.organisation,
    policy: { ...p.policy },
    zone: p.zone,
    logo: p.logo,
    done: false,
  }
  return kind === 'survey'
    ? {
        ...base,
        kind,
        opening: '',
        datum: 'LGH',
        zero: '',
        tieId: '',
        tieDatum: 'LGH',
        tieValue: '',
        tieNote: '',
        logger: '',
        loggerTime: '',
        loggerDatum: 'LGH',
        rows: [row({ role: 'start', type: 'BM' })],
      }
    : { ...base, kind, mode: 'digital', factor: '100', shots: Array.from({ length: 4 }, shot) }
}
export const result = (j: Job) => (j.kind === 'test' ? reduceTest(j) : reduceSurvey(j))
export function example(kind: Job['kind']): Job {
  const j = newJob(profile(), kind)
  Object.assign(j, {
    practice: true,
    zone: 'AEST',
    observer: 'A. Lee',
    instrument: 'Sokkia SDL50',
    serial: 'DEMO-001',
    date: '2026-11-18',
    done: true,
    notes: 'Practice record. All observations are fictional.',
  })
  if (j.kind === 'test') {
    j.shots = ['1.432', '1.194', '1.289', '1.052'].map((reading, i) => ({
      ...shot(),
      reading,
      distance: ['25', '25', '5', '45'][i],
    }))
    return j
  }
  const a = row({
    name: 'BM1',
    type: 'BM',
    role: 'start',
    bs: '1.425',
    verified: true,
    description: 'Top of brass pin on the concrete apron, 2 m upstream of the hut.',
  })
  const b = row({
    name: '',
    is: '2.940',
    low: '1',
    high: '2',
    mark: '2',
    description: 'Left bank.',
  })
  Object.assign(j, {
    station: '123456',
    site: 'Wattleglass Creek at Lantern Bend',
    opening: '3.500',
    zero: '72.000',
    logger: '1.632',
    loggerTime: '10:42',
    rows: [
      a,
      {
        ...b,
        adjustment: '15',
        actionNote: 'Plate adjusted after closure. Check sight from setup 2 read 2.563 m.',
      },
      row({
        role: 'change',
        type: 'TMP',
        name: 'Post cap',
        description: 'Near edge of the steel cap above the 1-2 m SG.',
        fs: '2.100',
        bs: '1.738',
      }),
      row({ ...b, id: uid(), is: '2.577', repeat: b.id, description: 'Same folded ear before adjustment.' }),
      row({
        type: 'WL',
        name: 'Water surface',
        is: '3.012',
        water: '0.080',
        time: '10:42',
        description: 'Staff foot on bedrock beside the gauge.',
      }),
      row({
        type: 'CTR',
        name: 'Bubbler',
        device: 'BU07 cap',
        is: '3.920',
        offset: '40',
        offsetKind: 'estimated',
        description: 'Top of the outer rim at the left bank orifice.',
      }),
      row({ ...a, id: uid(), role: 'close', bs: '', fs: '1.062' }),
    ],
  })
  return j
}
export function rowName(r: Row) {
  return (
    r.name.trim() ||
    gaugeName(r) ||
    (r.type === 'SG' && r.mark !== ''
      ? r.mark + ' m graduation'
      : r.type === 'CTR' && r.device
        ? r.device
        : points[r.type])
  )
}
export type State = { jobs: Job[]; prefs: Profile; revision: number; register?: Register }
export const blank = (): State => ({ jobs: [], prefs: profile(), revision: 0 })
let idb: Promise<IDBDatabase> | undefined
function database() {
  return (idb ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('levelsheet-v1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('books')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  }))
}
export async function readBook(): Promise<State> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const r = db.transaction('books').objectStore('books').get('state')
    r.onsuccess = () => resolve(r.result ?? blank())
    r.onerror = () => reject(r.error)
  })
}
export async function writeBook(next: State) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite'),
      store = tx.objectStore('books'),
      get = store.get('state')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(new Error('Save failed'))
    tx.onerror = () => reject(tx.error)
    get.onsuccess = () => {
      if ((get.result?.revision ?? 0) !== next.revision - 1) {
        tx.abort()
        return
      }
      store.put(next, 'state')
    }
  })
}
export function download(filename: string, data: BlobPart, mime: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], { type: mime }))
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function baseName(j: Job) {
  return ['LevelSheet', j.kind === 'survey' ? 'level-run' : 'two-peg', j.station || name(j), j.date]
    .join('-')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .slice(0, 130)
}
const maxBytes = 32 * 1024 * 1024
const maxJobs = 3000
const maxRows = 12000
// Settings saves a canvas PNG no larger than 540 by 220. Check its header before
// passing imported pictures to the browser or the offline report generator.
function safeLogo(value: string) {
  if (!value) return true
  if (value.length > 900000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false
  const data = value.slice(22)
  if (data.length % 4 || data.length < 44) return false
  const header = atob(data.slice(0, 40))
  if (!header.startsWith('\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR')) return false
  const dimensions = new DataView(Uint8Array.from(header, (c) => c.charCodeAt(0)).buffer)
  const width = dimensions.getUint32(16),
    height = dimensions.getUint32(20)
  return width > 0 && width <= 540 && height > 0 && height <= 220
}
const str = z.string().max(6000),
  logo = z.string().refine(safeLogo),
  id = z
    .string()
    .min(1)
    .max(160)
    .regex(/^[a-z0-9_.:-]+$/i),
  clockTime = z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  nonNegative = z
    .string()
    .max(14)
    .refine((v) => (decimal(v) ?? -1) >= 0 && Number(v) < 1e6),
  positive = nonNegative.refine((v) => Number(v) > 0),
  zone = z.enum(['AEST', 'ACST', 'AWST', 'UTC', 'NZST']),
  datum = z.enum(['ASS', 'AHD', 'LGH'])
const policy = z.object({
  rule: z.enum(['workbook', 'fixed', 'changes']),
  fixed: nonNegative,
  base: nonNegative,
  rate: nonNegative,
  per: positive,
  minimum: positive,
  months: positive.refine((v) => Number.isInteger(Number(v))),
  plateLimit: nonNegative,
})
const prefs = z.object({
  organisation: str,
  logo,
  observer: str,
  zone,
  policy,
  sound: z.boolean(),
  haptic: z.boolean(),
})
const base = z.object({
  practice: z.boolean().optional(),
  id,
  recoveredFrom: id.optional(),
  recoveredDone: z.boolean().optional(),
  created: str,
  modified: str,
  date: z.iso.date(),
  site: str,
  station: str,
  observer: str,
  instrument: str,
  serial: str,
  notes: str,
  zone,
  organisation: str,
  logo,
  policy,
  done: z.boolean(),
})
const reading = z.object({
  id,
  role: z.enum(['start', 'change', 'intermediate', 'close']),
  type: z.enum(['BM', 'TBM', 'SSM', 'PSM', 'SG', 'CTR', 'CTF', 'WL', 'TMP', 'OTH']),
  name: str,
  description: str,
  correctionLog: str.optional(),
  bs: str,
  is: str,
  fs: str,
  time: clockTime,
  low: str,
  high: str,
  mark: str,
  step: str,
  stacked: z.boolean(),
  leftInPlace: z.boolean().optional(),
  adjustment: str,
  actionNote: str,
  method: z.enum(['surface', 'staff', 'gauge', 'tape']),
  ref: str,
  water: str,
  offsetKind: z.enum(['direct', 'measured', 'estimated', 'unknown']),
  offset: str,
  device: str,
  repeat: str,
  verified: z.boolean(),
})
const survey = base.extend({
  kind: z.literal('survey'),
  datum,
  registeredOpening: z.boolean().optional(),
  openingCheck: str.optional(),
  opening: str,
  zero: str,
  tieId: str,
  tieValue: str,
  tieDatum: z.enum(['AHD', 'LGH']),
  tieNote: str,
  rows: z.array(reading).min(1).max(maxRows),
  logger: str,
  loggerTime: clockTime,
  loggerDatum: datum,
})
const test = base.extend({
  kind: z.literal('test'),
  mode: z.enum(['digital', 'tape', 'stadia']),
  factor: str,
  shots: z.array(z.object({ reading: str, distance: str, upper: str, lower: str })).length(4),
})
const jobSchema = z.discriminatedUnion('kind', [survey, test])
const envelope = z.object({
  format: z.literal('LevelSheet'),
  version: z.union([z.literal(1), z.literal(2)]),
  register: savedRegister.optional(),
  jobs: z.array(z.unknown()).max(maxJobs),
  prefs: prefs.optional(),
})
export class BackupError extends Error {}

function checkJob(j: Job) {
  const invalid = () => {
    throw new BackupError('Check the record structure, readings and references.')
  }
  if (j.kind === 'test') {
    // An interrupted four-sight test can contain a partial reading.
    if (j.done && (!j.serial.trim() || !j.instrument.trim() || reduceTest(j).verdict === 'incomplete'))
      invalid()
    return
  }
  if (j.rows[0].role !== 'start' || j.done !== (j.rows.at(-1)?.role === 'close')) invalid()
  const s = reduceSurvey(j)
  if (j.done && s.verdict === 'incomplete') invalid()
  const seen = new Set<string>()
  j.rows.forEach((r, i) => {
    if (seen.has(r.id) || (r.repeat && !seen.has(r.repeat)) || (r.ref && !seen.has(r.ref))) invalid()
    if ((i && r.role === 'start') || (r.role === 'close' && i !== j.rows.length - 1)) invalid()
    if (r.leftInPlace && (r.type !== 'SG' || r.adjustment !== '')) invalid()
    const derived = usesReference(r)
    if (r.type === 'WL' && !derived && r.ref) invalid()
    if (r.type === 'WL' && (!r.time || s.rows[i].levels[j.datum] === null)) invalid()
    if (!derived && s.rows[i].contact[j.datum] === null) invalid()
    const pending = r.role === 'change' && !r.bs && i === j.rows.length - 1
    if (!derived && !pending && s.rows[i].hi === null) invalid()
    seen.add(r.id)
  })
}

// Split large books at job boundaries. Every part is a complete version 2
// backup, including its settings. Never claim that an unreadable copy is safe.
export function backup(jobs: Job[], settings?: Profile, limit = maxBytes, register?: Register) {
  const exportedAt = new Date().toISOString()
  const header =
    JSON.stringify({
      format: 'LevelSheet',
      version: 2,
      register:
        register && (register.stations.length || register.instruments.length)
          ? savedRegister.parse(register)
          : undefined,
      exportedAt,
      prefs: settings && prefs.parse(settings),
    }).slice(0, -1) + ',"jobs":['
  const fileBase = settings ? 'LevelSheet-backup-' + exportedAt.slice(0, 10) : baseName(jobs[0])
  const parts: Blob[] = []
  const overhead = new Blob([header, ']}']).size
  let bytes = overhead,
    count = 0,
    bits: BlobPart[] = [header]
  const flush = () => {
    parts.push(new Blob([...bits, ']}'], { type: 'application/json' }))
    bytes = overhead
    count = 0
    bits = [header]
  }
  if (overhead > limit) throw new BackupError('The settings exceed the backup limit.')
  for (const job of jobs) {
    const saved = jobSchema.safeParse(job)
    if (!saved.success)
      throw new BackupError('Check ' + name(job) + ' before making a backup. Keep this tab open.')
    checkJob(saved.data)
    const item = new Blob([JSON.stringify(saved.data)])
    if (item.size + overhead > limit)
      throw new BackupError('A record exceeds 32 MB. Keep this tab open and export its CSV and PDF.')
    if (count >= maxJobs || bytes + item.size + Number(count > 0) > limit) flush()
    if (count) bits.push(',')
    bits.push(item)
    bytes += item.size + Number(count > 0)
    count++
  }
  flush()
  return parts.map(
    (part, i) =>
      new File([part], fileBase + (parts.length > 1 ? '-' + (i + 1) + '-of-' + parts.length : '') + '.json', {
        type: part.type,
      }),
  )
}

export async function restore(file: File) {
  if (file.size > maxBytes) throw new BackupError('Choose a LevelSheet JSON file up to 32 MB.')
  const raw = JSON.parse(await file.text())
  if (raw?.format === 'LevelSheet' && typeof raw.version === 'number' && raw.version > 2)
    throw new BackupError(
      'This backup uses a newer format. Open it in the version of LevelSheet that made it or a later version.',
    )
  // Reject oversized collections before asking the schema to produce errors for each item.
  if (!Array.isArray(raw?.jobs) || raw.jobs.length > maxJobs)
    throw new BackupError('Check the number of records and readings in the file.')
  if (raw?.version === 1 && raw.register !== undefined)
    throw new BackupError('Check the register and backup version.')
  const body = envelope.parse(raw)
  const jobs = body.jobs.map((value) => {
    const j = value as Job
    if (j?.kind === 'survey') {
      if (!Array.isArray(j.rows) || j.rows.length > maxRows)
        throw new BackupError('Check the number of readings in the survey.')
      // Bound error allocation when a large import has many malformed rows.
      if (j.rows.length > 500) for (const row of j.rows) reading.parse(row)
    } else if (j?.kind === 'test' && j.shots?.length !== 4)
      throw new BackupError('A two-peg test needs four sight entries.')
    const job = jobSchema.parse(value)
    checkJob(job)
    return job
  })
  return { ...body, jobs }
}

type ImportJob = z.infer<typeof jobSchema>
export const isRecovery = (j: Job) => Boolean((j as ImportJob).recoveredFrom)

// Normalise keys in both the device and incoming copies. A second import of
// the same changed record must not make a third copy.
export function planImport(existing: Job[], incoming: ImportJob[]) {
  const records: ImportJob[] = []
  let copies = 0,
    skipped = 0
  if (!incoming.length) return { records, copies, skipped }
  const ids = new Set(existing.map((j) => j.id))
  const requested = new Set(incoming.map((j) => j.id))
  const signatures = new Set<string>()
  function remember(job: ImportJob) {
    if (requested.has(job.id)) signatures.add(JSON.stringify(job))
    const { recoveredFrom, recoveredDone, ...rest } = job
    if (recoveredFrom && requested.has(recoveredFrom)) {
      signatures.add(JSON.stringify({ ...rest, id: recoveredFrom, done: recoveredDone ?? job.done }))
    }
  }
  for (const job of existing) {
    if (requested.has(job.id) || isRecovery(job)) {
      const parsed = jobSchema.safeParse(job)
      if (parsed.success) remember(parsed.data)
    }
  }
  for (const job of incoming) {
    const signature = JSON.stringify(job)
    if (signatures.has(signature)) {
      skipped++
      continue
    }
    signatures.add(signature)
    if (ids.has(job.id)) {
      copies++
      records.push({
        ...job,
        id: uid(),
        recoveredFrom: job.id,
        recoveredDone: job.done,
        done: job.kind === 'survey' && job.done,
      })
    } else {
      ids.add(job.id)
      records.push(job)
      remember(job)
    }
  }
  return { records, copies, skipped }
}
export function csv(j: Job) {
  const lines: unknown[][] = [
    ['LevelSheet', j.kind, when(j.date), j.zone, j.practice ? 'Practice' : ''],
    ['Station', j.station, j.site],
    ['Observer', j.observer, j.organisation],
    ['Instrument', j.instrument, j.serial],
    ['Notes', j.notes],
    ['Survey policy', JSON.stringify(j.policy)],
  ]
  if (j.kind === 'survey') {
    const s = reduceSurvey(j)
    lines.push(
      ...(j.openingCheck ? [['Register check', j.openingCheck]] : []),
      ['Reference', j.datum, j.opening, 'Gauge zero mAHD', j.zero],
      ['Tie', j.tieId, j.tieDatum, j.tieValue, j.tieNote],
      ['Logger', j.logger, j.loggerDatum, j.loggerTime],
      ['Closure', s.verdict, 'Misclose mm', s.misclose, 'Limit mm', s.allowance],
      [
        'ID',
        'Role',
        'BS m',
        'IS m',
        'FS m',
        'Rise m',
        'Fall m',
        'RL mLGH',
        'RL mAHD',
        'RL mASS',
        'Type',
        'Name',
        'Description',
        'Time',
        'Verified mark',
        'Mark mLGH',
        'Low m',
        'High m',
        'Stacked',
        'Step m',
        'Error mm',
        'Moved mm',
        'Action',
        'Device',
        'Offset method',
        'Offset below mm',
        'Water method',
        'Water reading m',
        'Reference ID',
        'Repeat ID',
        'Contact RL m',
        'Contact datum',
        'Reading corrections',
        'Plate action',
      ],
    )
    j.rows.forEach((r, i) => {
      const a = s.rows[i]
      lines.push([
        r.id,
        r.role,
        r.bs,
        r.is,
        r.fs,
        a.rise,
        a.fall,
        a.levels.LGH,
        a.levels.AHD,
        a.levels.ASS,
        r.type,
        rowName(r),
        r.description,
        r.time,
        r.verified,
        r.mark,
        r.low,
        r.high,
        r.stacked,
        r.step,
        a.error,
        r.adjustment,
        r.actionNote,
        r.device,
        r.type === 'CTR' ? r.offsetKind : '',
        r.offset,
        r.type === 'WL' ? r.method : '',
        r.water,
        r.ref,
        r.repeat,
        a.contact[j.datum],
        j.datum,
        r.correctionLog ?? '',
        plateAction(r),
      ])
    })
  } else {
    const t = reduceTest(j)
    lines.push(
      ['Test', t.verdict, 'Difference mm', t.discrepancy, 'Error mm', t.normalised, 'Per m', j.policy.per],
      ['Method', j.mode, 'Stadia factor', j.factor],
      ['Setup', 'Peg', 'Reading m', 'Distance m', 'Upper m', 'Lower m'],
    )
    j.shots.forEach((s, i) =>
      lines.push([Math.floor(i / 2) + 1, i % 2 ? 'B' : 'A', s.reading, t.distances[i], s.upper, s.lower]),
    )
  }
  const cell = (x: unknown) => {
    let v = String(x ?? '')
    if (/^\s*[=+@-]/.test(v) && !/^[-+]?\d+(?:\.\d+)?$/.test(v)) v = "'" + v
    return '"' + v.replaceAll('"', '""') + '"'
  }
  download(
    baseName(j) + '.csv',
    '\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  )
}
