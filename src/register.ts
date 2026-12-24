import { parse } from 'csv-parse/browser/esm/sync'
import { decimal } from './engine'
import { officeDate, registerDate } from './dates'
import type { Datum, Survey, Job } from './model'

export const markTypes = {
  BM: 'Benchmark',
  TBM: 'Temporary benchmark',
  SSM: 'State survey mark',
  PSM: 'Permanent survey mark',
}
export type Mark = {
  type: keyof typeof markTypes
  name: string
  description: string
  primary: boolean
  blocked: boolean
  levels: Record<Datum, string>
  other: string
  otherName: string
  local?: boolean
}
export type Station = { number: string; name: string; zero: string; marks: Mark[]; local?: boolean }
export type Instrument = {
  make: string
  model: string
  serial: string
  method: string
  calibration: string
  test: string
  local?: boolean
}
export type Register = {
  source?: { file: string; importedAt: string }
  stations: Station[]
  instruments: Instrument[]
  choices?: [string, string][]
}
export const emptyRegister: Register = { stations: [], instruments: [] }
export const key = (s: string) => s.trim().toUpperCase()
export const equipmentName = (i: Instrument) => [i.make, i.model].filter(Boolean).join(' ')
export const knownDatum = (m: Mark): Datum | undefined =>
  (['LGH', 'AHD', 'ASS'] as const).find((d) => m.levels[d] !== '')
export const usable = (m: Mark) => !m.blocked && !!knownDatum(m)
export const totalMarks = (r: Register) => r.stations.reduce((n, s) => n + s.marks.length, 0)
export const blockedCount = (r: Register) =>
  r.stations.reduce((n, s) => n + s.marks.filter((m) => m.blocked).length, 0)
// Check a working copy without rewriting its measurements or historical declaration.
export function openingWarning(j: Survey, reg: Register): string {
  if (j.practice || !j.station.trim() || !j.rows[0]) return ''
  const r = j.rows[0]
  const station = reg.stations.find((s) => key(s.number) === key(j.station))
  const mark = station?.marks.find((m) => key(m.name) === key(r.name))
  if (mark?.blocked) return r.name + ' has been withdrawn. Do not use this mark.'
  if (!station || !mark)
    return j.registeredOpening || (j.registeredOpening === undefined && r.verified && reg.stations.length > 0)
      ? 'The opening mark is missing from this register. Check the latest office register.'
      : ''
  if (mark.type !== r.type || (station.name && j.site && key(station.name) !== key(j.site)))
    return 'The station or mark type differs from the register. Check the opening mark.'
  const level = mark.levels[j.datum]
  if (level && decimal(level) !== decimal(j.opening))
    return 'The opening RL differs from the register. Check the mark and datum.'
  if (!level && j.registeredOpening !== false)
    return 'The register has no RL for this mark on the selected datum.'
  if (station.zero && j.zero && decimal(station.zero) !== decimal(j.zero))
    return 'Gauge zero differs from the register. Check the datum connection.'
  return ''
}

export function primaryMark(s: Station, r: Register) {
  const choice = r.choices?.find(([id]) => id === key(s.number))
  return (
    (choice && s.marks.find((m) => key(m.name) === choice[1] && usable(m))) ||
    s.marks.find((m) => m.primary && usable(m))
  )
}
export function defaultMark(s: Station, r: Register) {
  const candidates = s.marks.filter(usable)
  return primaryMark(s, r) || (candidates.length === 1 ? candidates[0] : undefined)
}
export function nominate(reg: Register, station: Station, mark: Mark): Register {
  if (!usable(mark)) throw Error('Select a usable reference mark.')
  const id = key(station.number)
  return { ...reg, choices: [...(reg.choices ?? []).filter(([n]) => n !== id), [id, key(mark.name)]] }
}
export function stationIndex(r: Register) {
  const stations = new Map(r.stations.map((s) => [key(s.number), s]))
  const list = r.stations.map((s) => ({ s, id: key(s.number), title: key(s.name) }))
  return {
    stations,
    search(value: string, limit = 6) {
      const q = key(value),
        words = q.split(/\s+/)
      return list
        .filter(({ id, title }) => words.every((w) => id.includes(w) || title.includes(w)))
        .sort(
          (a, b) =>
            Number(b.id.startsWith(q)) - Number(a.id.startsWith(q)) ||
            Number(b.title.startsWith(q)) - Number(a.title.startsWith(q)) ||
            a.id.localeCompare(b.id),
        )
        .slice(0, limit)
        .map((t) => t.s)
    },
  }
}
export function applyMark(j: Survey, s: Station, m?: Mark): Survey {
  if (m?.blocked) throw Error('Do not use this mark.')
  const datum = m && knownDatum(m)
  return {
    ...j,
    registeredOpening: !!m,
    station: s.number,
    site: s.name,
    zero: s.zero,
    datum: datum || 'LGH',
    opening: m && datum ? m.levels[datum] : '',
    tieId: '',
    tieValue: '',
    tieNote: '',
    rows: j.rows.map((a, i) =>
      i && a.role !== 'close'
        ? a
        : {
            ...a,
            type: m?.type ?? 'BM',
            name: m?.name ?? '',
            description: m?.description ?? '',
            verified: false,
          },
    ),
  }
}
export const fields = [
  'station_number',
  'station_name',
  'gauge_zero_mAHD',
  'mark_type',
  'mark_name',
  'primary',
  'status',
  'description',
  'rl_lgh_m',
  'rl_ahd_m',
  'rl_assumed_m',
  'rl_other',
  'datum_other_name',
  'make',
  'model',
  'serial_number',
  'reading_method',
  'last_calibration_date',
  'last_two_peg_date',
] as const
const csvLimit = 3 * 1024 * 1024
export class RegisterError extends Error {}
const bad = (message: string): never => {
  throw new RegisterError(message)
}
const recordLimit = 10000
export async function fromFile(file: File) {
  if (file.size > csvLimit) bad('Choose a register up to 3 MB.')
  return {
    ...parseRegister(await file.text()),
    source: { file: file.name.slice(-255), importedAt: new Date().toISOString() },
  }
}
export function parseRegister(text: string): Register {
  if (text.length > csvLimit || text.includes('\uFFFD') || text.includes('\0'))
    bad('Save the register as a UTF-8 CSV file up to 3 MB.')
  let rows: string[][]
  try {
    rows = parse(text, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 16000,
      to: recordLimit + 2,
    }) as string[][]
  } catch {
    throw new RegisterError('Check the CSV column count, quotation marks and length of each row.')
  }
  if (!rows.length || rows.length > recordLimit + 1) bad('Use a header row and up to 10,000 records.')
  const columns = rows.shift()!.map((h) => h.trim().toLowerCase())
  const indices = fields.map((h) => columns.indexOf(h.toLowerCase()))
  if (columns.length !== fields.length || indices.some((i) => i === -1))
    bad('Use the headings in Register > Download example CSV.')
  const stations = new Map<string, Station>(),
    instruments = new Map<string, Instrument>(),
    markNames = new Set<string>(),
    primaries = new Set<string>()
  for (const [i, row] of rows.entries()) {
    const fail = (reason: string) => bad('Row ' + (i + 2) + '. ' + reason)
    if (row.every((c) => !c.trim())) continue
    const cells = indices.map((ix, n) => {
      const v = row[ix].trim()
      if (
        v.length > (n === 7 ? 6000 : 200) ||
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v) ||
        (n !== 7 && /[\r\n\t]/.test(v))
      )
        fail('Check ' + fields[n] + '.')
      return v
    })
    const [
      number,
      name,
      zero,
      t,
      mark,
      primary,
      status,
      description,
      LGH,
      AHD,
      ASS,
      other,
      otherName,
      make,
      model,
      serial,
      method,
      calibration,
      test,
    ] = cells
    if (serial) {
      if (cells.slice(0, 13).some(Boolean) || !make)
        fail('Enter the instrument on a separate row with its make and serial number.')
      if (instruments.has(key(serial))) fail('The serial number occurs twice.')
      if (!['', 'digital', 'manual_automatic'].includes(method.toLowerCase()))
        fail('Use digital or manual_automatic for reading_method.')
      const checkedDate = (v: string, column: string) =>
        registerDate(v) ?? fail('Check ' + column + '. Use DD/MM/YYYY, for example 23/04/2026.')
      instruments.set(key(serial), {
        make,
        model,
        serial,
        method: method.toLowerCase(),
        calibration: checkedDate(calibration, 'last_calibration_date'),
        test: checkedDate(test, 'last_two_peg_date'),
      })
      continue
    }
    if (cells.slice(13).some(Boolean)) fail('Give each instrument a serial number and its own row.')
    if (!number) fail('Enter a station number.')
    const id = key(number)
    for (const val of [zero, LGH, AHD, ASS, other])
      if (val && (val.length > 14 || decimal(val) === null || Math.abs(Number(val)) >= 1e6))
        fail('Enter levels in metres with up to four decimal places.')
    const s: Station = stations.get(id) ?? { number, name, zero, marks: [] }
    if (name && s.name && key(s.name) !== key(name)) fail('The station has two names.')
    if (zero && s.zero && Number(s.zero) !== Number(zero)) fail('The station has two gauge zero values.')
    s.name ||= name
    s.zero ||= zero
    stations.set(id, s)
    if (!mark) {
      if (cells.slice(3, 13).some(Boolean)) fail('Enter a mark name.')
      continue
    }
    const markId = JSON.stringify([id, key(mark)])
    if (markNames.has(markId)) fail('This mark already occurs at the station.')
    markNames.add(markId)
    const type = key(t || 'BM') as Mark['type']
    if (!Object.hasOwn(markTypes, type)) fail('Use BM, TBM, SSM or PSM for the mark type.')
    if (!['', 'YES', 'NO', 'TRUE', 'FALSE', '1', '0'].includes(key(primary)))
      fail('Use yes or leave primary blank.')
    const condition = key(status).replace(/[\s-]+/g, '_')
    if (!['', 'UNVERIFIED', 'DO_NOT_USE', 'UNRELIABLE'].includes(condition))
      fail('Use unverified or do_not_use for the mark status.')
    if (other && !otherName) fail('Name the other datum.')
    const m: Mark = {
      type,
      name: mark,
      description,
      primary: ['YES', 'TRUE', '1'].includes(key(primary)),
      blocked:
        ['DO_NOT_USE', 'UNRELIABLE'].includes(condition) ||
        /\b(do\s+not\s+use|unreliable)\b/i.test(description),
      levels: { LGH, AHD, ASS },
      other,
      otherName,
    }
    if (m.primary) {
      if (primaries.has(id) || !usable(m)) fail('Nominate one usable primary mark with an RL per station.')
      primaries.add(id)
    }
    s.marks.push(m)
  }
  if (!stations.size && !instruments.size) bad('The file contains no stations or instruments.')
  for (const s of stations.values())
    for (const m of s.marks) {
      const { LGH, AHD } = m.levels
      if (LGH && AHD && s.zero && Math.abs(Number(AHD) - Number(LGH) - Number(s.zero)) > 0.00005)
        bad('Check gauge zero and the two RLs for ' + s.number + ' ' + m.name + '.')
    }
  return { stations: [...stations.values()], instruments: [...instruments.values()] }
}

// A new office snapshot is not evidence that a withdrawn mark is usable.
// Key on both identifiers. Do not transfer levels across a change of datum.
export const markKey = (station: string, name: string) => JSON.stringify([key(station), key(name)])
export type RegisterReview = {
  register: Register
  conflicts: Map<string, { station: string; previous: Mark; proposed: Mark }>
}
export function reviewRegister(old: Register, incoming: Register): RegisterReview {
  const conflicts: RegisterReview['conflicts'] = new Map()
  const stations = new Map(incoming.stations.map((s) => [key(s.number), { ...s, marks: [...s.marks] }]))
  const instruments = new Map(incoming.instruments.map((i) => [key(i.serial), i]))
  for (const s of old.stations) {
    const fresh = stations.get(key(s.number)),
      locals = s.marks.filter((m) => m.local)
    if (!fresh) {
      if (s.local || locals.length) stations.set(key(s.number), { ...s, local: true, marks: locals })
      continue
    }
    if (!locals.length) continue
    if (s.local && key(s.name) !== key(fresh.name))
      bad('The office and local names differ for station ' + s.number + '. Check both entries.')
    if (!s.zero !== !fresh.zero || Number(s.zero) !== Number(fresh.zero))
      bad('Gauge zero differs for a local mark at ' + s.number + '. Check the office file.')
    for (const m of locals) {
      const same = fresh.marks.find((v) => key(m.name) === key(v.name))
      if (!same) fresh.marks.push(m)
      else if (
        !same.blocked &&
        (m.type !== same.type ||
          m.description !== same.description ||
          (['LGH', 'AHD', 'ASS'] as const).some(
            (d) => m.levels[d] && Number(m.levels[d]) !== Number(same.levels[d] || NaN),
          ))
      )
        bad(
          'A local mark differs at ' +
            s.number +
            ' (' +
            m.name +
            '). Export the register and reconcile the two entries.',
        )
    }
  }
  for (const s of old.stations) {
    const withdrawn = s.marks.filter((m) => m.blocked)
    if (!withdrawn.length) continue
    const id = key(s.number)
    const fresh = stations.get(id) ?? { number: s.number, name: s.name, zero: '', marks: [] as Mark[] }
    const byName = new Map(fresh.marks.map((m, i) => [key(m.name), i]))
    for (const previous of withdrawn) {
      const index = byName.get(key(previous.name))
      if (index === undefined) {
        // Retain the prohibition even if an entire station disappears from the CSV.
        fresh.marks.push({
          ...previous,
          primary: false,
          levels: { LGH: '', AHD: '', ASS: '' },
          other: '',
          otherName: '',
        })
        continue
      }
      const proposed = fresh.marks[index]
      if (proposed.blocked) continue
      if (usable(proposed))
        conflicts.set(markKey(s.number, previous.name), { station: fresh.number, previous, proposed })
      fresh.marks[index] = {
        ...proposed,
        primary: false,
        blocked: true,
        description: previous.description || proposed.description,
      }
    }
    stations.set(id, fresh)
  }
  for (const i of old.instruments.filter((i) => i.local)) {
    const same = instruments.get(key(i.serial))
    if (!same) instruments.set(key(i.serial), i)
    else if (key(equipmentName(i)) !== key(equipmentName(same)))
      bad('The make or model differs for local instrument ' + i.serial + '. Check both entries.')
  }
  const choices = (old.choices ?? []).filter(([id, name]) => {
    const s = stations.get(id)
    return s && !s.marks.some((m) => m.primary) && s.marks.some((m) => key(m.name) === name && usable(m))
  })
  const register = checkCapacity({
    ...(incoming.source && { source: incoming.source }),
    stations: [...stations.values()],
    instruments: [...instruments.values()],
    choices,
  })
  return { register, conflicts }
}
export function replacement(old: Register, incoming: Register) {
  return reviewRegister(old, incoming).register
}
export function confirmRegister(review: RegisterReview, approved: ReadonlySet<string>): Register {
  if (!approved.size) return review.register
  const stations = review.register.stations.map((s) => ({
    ...s,
    marks: s.marks.map((m) => {
      const id = markKey(s.number, m.name)
      return (approved.has(id) && review.conflicts.get(id)?.proposed) || m
    }),
  }))
  const primary = new Set(stations.filter((s) => s.marks.some((m) => m.primary)).map((s) => key(s.number)))
  const choices = review.register.choices?.filter(([id]) => !primary.has(id))
  return checkCapacity({ ...review.register, stations, choices })
}
export function remember(reg: Register, j: Job, mark: boolean, gear: boolean, primary: boolean) {
  let next = reg
  if (j.kind === 'survey') {
    const row = j.rows[0]
    let station = reg.stations.find((s) => key(s.number) === key(j.station))
    let m = station?.marks.find((m) => key(m.name) === key(row.name))
    if (mark && !m) {
      if (!j.station.trim() || !j.site.trim() || !row.name.trim())
        bad('Enter the station number, name and mark to save them.')
      if (
        station &&
        (key(station.name) !== key(j.site) ||
          !station.zero !== !j.zero ||
          Number(station.zero) !== Number(j.zero))
      )
        bad('Check the registered station name and gauge zero.')
      if (/\b(do\s+not\s+use|unreliable)\b/i.test(row.description))
        bad('Check whether this mark is suitable for use.')
      m = {
        name: row.name.trim(),
        description: row.description.trim(),
        type: row.type as Mark['type'],
        primary: false,
        blocked: false,
        levels: { LGH: '', AHD: '', ASS: '', [j.datum]: j.opening.trim() },
        other: '',
        otherName: '',
        local: true,
      }
      const updated: Station = station
        ? { ...station, marks: [...station.marks, m] }
        : { number: j.station.trim(), name: j.site.trim(), zero: j.zero, local: true, marks: [m] }
      next = { ...next, stations: [...reg.stations.filter((s) => s !== station), updated] }
      station = updated
    }
    if (primary && station && m) next = nominate(next, station, m)
  }
  if (gear) {
    if (!j.serial.trim() || !j.instrument.trim()) bad('Enter the instrument make, model and serial number.')
    if (reg.instruments.some((i) => key(i.serial) === key(j.serial)))
      bad('This serial number is already in the register.')
    const [make, ...rest] = j.instrument.trim().split(/\s+/)
    next = {
      ...next,
      instruments: [
        ...reg.instruments,
        {
          make,
          model: rest.join(' '),
          serial: j.serial.trim(),
          method:
            j.kind === 'test'
              ? j.mode === 'stadia'
                ? 'manual_automatic'
                : j.mode === 'digital'
                  ? 'digital'
                  : ''
              : '',
          calibration: '',
          test: '',
          local: true,
        },
      ],
    }
  }
  return next === reg ? reg : checkCapacity(next)
}
function checkCapacity(r: Register) {
  if (
    r.instruments.length + r.stations.reduce((n, s) => n + Math.max(1, s.marks.length), 0) > recordLimit ||
    new Blob([registerCSV(r)]).size > csvLimit
  )
    bad('The combined register exceeds 10,000 entries or 3 MB. Use a smaller office file.')
  return r
}
export function registerCSV(reg: Register) {
  const rows: (readonly string[])[] = [fields]
  for (const s of reg.stations) {
    const primary = primaryMark(s, reg)
    const head = [s.number, s.name, s.zero]
    if (!s.marks.length) rows.push([...head, ...Array(16).fill('')])
    for (const m of s.marks)
      rows.push([
        ...head,
        m.type,
        m.name,
        m === primary ? 'yes' : '',
        m.blocked ? 'do_not_use' : 'unverified',
        m.description,
        m.levels.LGH,
        m.levels.AHD,
        m.levels.ASS,
        m.other,
        m.otherName,
        ...Array(6).fill(''),
      ])
  }
  for (const i of reg.instruments)
    rows.push([
      ...Array(13).fill(''),
      i.make,
      i.model,
      i.serial,
      i.method,
      officeDate(i.calibration),
      officeDate(i.test),
    ])
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((value) => {
            let v = String(value)
            if (/^\s*[=+@-]/.test(v) && decimal(v) === null) v = "'" + v
            return '"' + v.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n') +
    '\r\n'
  )
}
export const template: Register = {
  stations: [
    {
      number: '123456',
      name: 'Wattleglass Creek at Lantern Bend',
      zero: '72.000',
      marks: [
        {
          type: 'BM',
          name: 'BM1',
          primary: true,
          blocked: false,
          description: 'Top of brass pin on the concrete apron, 2 m upstream of the hut.',
          levels: { LGH: '3.500', AHD: '75.500', ASS: '' },
          other: '',
          otherName: '',
        },
        {
          type: 'TBM',
          name: 'TBM2',
          primary: false,
          blocked: true,
          description: 'Bolt on the left bank landing. The landing has moved.',
          levels: { LGH: '2.180', AHD: '74.180', ASS: '' },
          other: '',
          otherName: '',
        },
        {
          type: 'SSM',
          name: 'SSM EX3',
          primary: false,
          blocked: false,
          description: 'Centre of the survey plug beside the access gate.',
          levels: { LGH: '', AHD: '76.235', ASS: '' },
          other: '',
          otherName: '',
        },
        {
          type: 'PSM',
          name: 'PSM EX4',
          primary: false,
          blocked: false,
          description: 'Survey pin at the upstream end of the old mill wall.',
          levels: { LGH: '', AHD: '', ASS: '' },
          other: '12.630',
          otherName: 'Mill survey datum',
        },
      ],
    },
    {
      number: '123457',
      name: 'Wattleglass Creek at Paperbark Ford',
      zero: '',
      marks: [
        {
          type: 'TBM',
          name: 'TBM1',
          primary: true,
          blocked: false,
          description: 'Top of the pin in bedrock on the right bank. Assigned RL for this survey.',
          levels: { LGH: '', AHD: '', ASS: '100.000' },
          other: '',
          otherName: '',
        },
      ],
    },
  ],
  instruments: [
    {
      make: 'Sokkia',
      model: 'SDL50',
      serial: 'DEMO-001',
      method: 'digital',
      calibration: '2026-06-18',
      test: '2026-12-03',
    },
    {
      make: 'Leica',
      model: 'NA720',
      serial: 'DEMO-002',
      method: 'manual_automatic',
      calibration: '2026-07-09',
      test: '2026-12-14',
    },
  ],
}
