import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backup, example, newJob, profile, restore } from '../src/data'
import type { PegTest, Survey } from '../src/model'
import {
  applyMark,
  blockedCount,
  confirmRegister,
  markKey,
  reviewRegister,
  defaultMark,
  emptyRegister,
  fromFile,
  knownDatum,
  nominate,
  parseRegister,
  primaryMark,
  registerCSV,
  RegisterError,
  remember,
  replacement,
  stationIndex,
  template,
  totalMarks,
  usable,
} from '../src/register'

// A synthetic office file independent of the app's CSV writer.
const headings = (
  'station_number,station_name,gauge_zero_mAHD,mark_type,mark_name,primary,status,description,' +
  'rl_lgh_m,rl_ahd_m,rl_assumed_m,rl_other,datum_other_name,make,model,serial_number,' +
  'reading_method,last_calibration_date,last_two_peg_date'
).split(',')
type Entry = Record<string, string>
const station = { station_number: '0008', station_name: 'Five Mile Creek' }
const mark = { ...station, mark_name: 'Pin 1', mark_type: 'BM', rl_lgh_m: '0.0000' }
const instrument = {
  serial_number: '0007',
  make: 'Example',
  model: 'D12',
  reading_method: 'digital',
  last_calibration_date: '2024-02-29',
  last_two_peg_date: '2026-01-03',
}
const csv = (rows: Entry[], order = headings) =>
  '\uFEFF' +
  [
    order.join(','),
    ...rows.map((row) => order.map((h) => '"' + (row[h] ?? '').replaceAll('"', '""') + '"').join(',')),
  ].join('\r\n') +
  '\r\n'
const office = (...rows: Entry[]) => parseRegister(csv(rows))
function fieldJob() {
  const j = newJob(profile(), 'survey') as Survey
  j.station = station.station_number
  j.site = station.station_name
  j.opening = '2.0100'
  j.instrument = 'Field Auto 5'
  j.serial = 'F1'
  j.rows[0].name = 'Field pin'
  j.rows[0].description = 'Pin in the weir apron.'
  return j
}

test('the register example uses every column, all four mark types and both reading methods', () => {
  const text = registerCSV(template)
  const loaded = parseRegister(text)
  assert.deepEqual(loaded, template)
  assert.match(text, /"18\/06\/2026","03\/12\/2026"/)
  assert.ok(loaded.stations.every((s) => /^[1-9]\d{5}$/.test(s.number)))
  assert.equal(loaded.stations[0].number, '123456')
  assert.deepEqual(
    new Set(loaded.stations.flatMap((s) => s.marks.map((m) => m.type))),
    new Set(['BM', 'TBM', 'SSM', 'PSM']),
  )
  assert.deepEqual(
    loaded.instruments.map((i) => i.method),
    ['digital', 'manual_automatic'],
  )
  const [, ...lines] = text.trim().split('\r\n')
  for (const [i, field] of headings.entries())
    assert(
      lines.some((line) => line.slice(1, -1).split('","')[i]?.length),
      field,
    )
  assert.equal(knownDatum(loaded.stations[1].marks[0]), 'ASS')
  assert.equal(loaded.stations[1].zero, '')
  assert.equal(usable(loaded.stations[0].marks[3]), false)
  assert.equal(blockedCount(loaded), 1)
})

test('dates stay day first in CSV and ISO in JSON, including leap days and older files', async () => {
  const reg = office({ ...instrument, last_calibration_date: '29/02/2024', last_two_peg_date: '3/1/2026' })
  assert.deepEqual(reg, office(instrument))
  assert.match(registerCSV(reg), /"29\/02\/2024","03\/01\/2026"/)
  const file = backup([], profile(), undefined, reg)[0]
  assert.deepEqual((await restore(file)).register, reg)
  for (const date of ['02/29/2024', '29/02/2023', '31/11/2026', '13/03/26', '1/13/2025', '2026-09-31']) {
    assert.throws(
      () => office({ ...instrument, last_two_peg_date: date }),
      /Row 2.*last_two_peg_date.*DD\/MM\/YYYY/,
    )
  }
})

test('one office CSV preserves zeroes, quoted remarks, precision, serial numbers and dates', async () => {
  const description = 'Top of "A", left bank.\r\nBelow the bridge.'
  const rows = [{ ...mark, description, gauge_zero_mAHD: '0', rl_ahd_m: '0.000' }, instrument]
  const text = csv(rows, headings.slice().reverse())
  const register = await fromFile(new File([text], 'office.csv'))
  const [s] = register.stations
  assert.equal(s.number, '0008')
  assert.equal(s.zero, '0')
  assert.equal(s.marks[0].description, description)
  assert.deepEqual(s.marks[0].levels, { LGH: '0.0000', AHD: '0.000', ASS: '' })
  assert.deepEqual(register.instruments, [
    {
      serial: '0007',
      make: 'Example',
      model: 'D12',
      method: 'digital',
      calibration: '2024-02-29',
      test: '2026-01-03',
    },
  ])
  const { source, ...contents } = register
  assert.equal(source.file, 'office.csv')
  assert.ok(Date.parse(source.importedAt))
  assert.deepEqual(parseRegister(registerCSV(register)), contents)
})

test('field search uses station number, name and mixed terms, preserving leading zeroes', () => {
  const index = stationIndex(
    office(
      station,
      { station_number: '800', station_name: 'Five Mile Lake' },
      { station_number: '8', station_name: 'Eight Mile Creek' },
    ),
  )
  assert.equal(index.stations.get('0008')?.name, 'Five Mile Creek')
  assert.deepEqual(
    index.search('  00   cReEk ').map((s) => s.number),
    ['0008'],
  )
  assert.deepEqual(
    index.search('five mile').map((s) => s.number),
    ['0008', '800'],
  )
  assert.equal(index.search('8', 1)[0].number, '8')
  assert.deepEqual(index.search('unknown'), [])
})

test('blocked marks stay visible but cannot open a survey or become a primary mark', () => {
  const rows = [
    { ...mark, status: 'do_not_use' },
    { ...mark, mark_name: 'Pin 2', description: 'Do not use. Loose pin.' },
    { ...mark, mark_name: 'Pin 3', description: 'UNRELIABLE' },
    { ...mark, mark_name: 'Pin 4', status: 'unverified' },
  ]
  const r = office(...rows)
  const [s] = r.stations
  assert.equal(totalMarks(r), 4)
  assert.equal(blockedCount(r), 3)
  assert.equal(defaultMark(s, r)?.name, 'Pin 4')
  assert.equal(primaryMark(s, r), undefined)
  for (const m of s.marks.slice(0, 3)) {
    assert.equal(usable(m), false)
    assert.throws(() => nominate(r, s, m))
    assert.throws(() => applyMark(fieldJob(), s, m))
  }
  assert.deepEqual(parseRegister(registerCSV(r)), r)
})

test('selecting a mark resets verification and old ties without altering recorded sights', () => {
  const j = example('survey') as Survey
  Object.assign(j, { tieId: 'old', tieValue: '7.000', tieNote: 'previous tie' })
  const before = structuredClone(j)
  const [s] = office({
    ...station,
    mark_type: 'TBM',
    mark_name: 'Pin 2',
    rl_ahd_m: '-0.0123',
    description: 'Nut on post.',
  }).stations
  const applied = applyMark(j, s, s.marks[0])
  assert.deepEqual(j, before)
  assert.equal(applied.station, station.station_number)
  assert.equal(applied.site, station.station_name)
  assert.equal(applied.datum, 'AHD')
  assert.equal(applied.opening, '-0.0123')
  assert.deepEqual([applied.zero, applied.tieId, applied.tieValue, applied.tieNote], ['', '', '', ''])
  for (const index of [0, j.rows.length - 1]) {
    assert.deepEqual(applied.rows[index], {
      ...j.rows[index],
      type: 'TBM',
      name: 'Pin 2',
      description: 'Nut on post.',
      verified: false,
    })
  }
  assert.deepEqual(applied.rows.slice(1, -1), before.rows.slice(1, -1))
  const blank = applyMark(applied, s)
  assert.equal(blank.opening, '')
  assert.equal(blank.rows[0].name, '')
})

test('gauge zero alone cannot tie an assumed level or a named local datum to AHD', () => {
  const r = office(
    { ...station, mark_name: 'A', rl_assumed_m: '100.0000', gauge_zero_mAHD: '75.100' },
    { ...station, mark_name: 'B', rl_other: '8.0050', datum_other_name: 'TEST' },
    { ...station, mark_name: 'C' },
  )
  const [s] = r.stations
  const [assumed, other, unknown] = s.marks
  assert.equal(defaultMark(s, r), assumed)
  assert.equal(knownDatum(assumed), 'ASS')
  assert.equal(applyMark(fieldJob(), s, assumed).datum, 'ASS')
  for (const m of [other, unknown]) {
    assert.equal(knownDatum(m), undefined)
    assert.equal(usable(m), false)
    assert.throws(() => nominate(r, s, m))
  }
  assert.deepEqual(parseRegister(registerCSV(r)), r)
})

test('an office refresh replaces stale office entries and honours a new primary or withdrawal', () => {
  const next = { ...mark, mark_name: 'Pin 2', rl_lgh_m: '1.2345' }
  const first = office(mark, next, { station_number: 'S2' }, instrument)
  const [s] = first.stations
  assert.equal(defaultMark(s, first), undefined)
  const chosen = nominate(first, s, s.marks[1])
  const before = structuredClone(chosen)
  const fresh = replacement(chosen, office(mark, { ...next, rl_lgh_m: '1.2330' }))
  assert.equal(fresh.stations.length, 1)
  assert.equal(fresh.instruments.length, 0)
  assert.equal(defaultMark(fresh.stations[0], fresh)?.levels.LGH, '1.2330')
  for (const incoming of [
    office({ ...mark, primary: 'yes' }, next),
    office(mark, { ...next, status: 'do_not_use' }),
  ]) {
    const updated = replacement(chosen, incoming)
    assert.deepEqual(updated.choices, [])
    assert.equal(defaultMark(updated.stations[0], updated)?.name, mark.mark_name)
    assert.deepEqual(replacement(updated, incoming), updated)
  }
  assert.deepEqual(chosen, before)
})

test('local setup entries survive later office files, including a station absent from the file', () => {
  const j = fieldJob()
  const local = remember(emptyRegister, j, true, true, true)
  const snap = structuredClone(local)
  for (const imported of [office(mark, instrument), office(instrument)]) {
    const r = replacement(local, imported)
    assert.equal(r.stations.length, 1)
    assert.equal(primaryMark(r.stations[0], r)?.name, j.rows[0].name)
    assert.equal(totalMarks(r), totalMarks(imported) + 1)
    assert.equal(r.instruments.find((i) => i.serial === 'F1')?.model, 'Auto 5')
    const reopened = parseRegister(registerCSV(r))
    assert.equal(primaryMark(reopened.stations[0], reopened)?.levels.LGH, '2.0100')
    assert.deepEqual(replacement(r, imported), r)
  }
  assert.deepEqual(local, snap)
  assert.equal(totalMarks(emptyRegister), 0)
})

test('local conflicts fail without replacing either source, while a withdrawal blocks the mark', () => {
  const j = fieldJob()
  j.zero = '10.000'
  const local = remember(emptyRegister, j, true, true, true)
  const snap = structuredClone(local)
  const same = {
    ...mark,
    gauge_zero_mAHD: j.zero,
    mark_name: 'Field pin',
    description: j.rows[0].description,
    rl_lgh_m: '2.010',
  }
  const updated = replacement(local, office(same))
  assert.equal(totalMarks(updated), 1)
  assert.equal(primaryMark(updated.stations[0], updated)?.name, same.mark_name)
  for (const conflicting of [
    { ...same, rl_lgh_m: '2.0101' },
    { ...same, description: 'New position.' },
    { ...mark, gauge_zero_mAHD: '10.010' },
    { ...instrument, serial_number: 'f1' },
  ]) {
    const incoming = office(conflicting)
    const saved = structuredClone(incoming)
    assert.throws(() => replacement(local, incoming), RegisterError)
    assert.deepEqual(incoming, saved)
  }
  const withdrawn = replacement(local, office({ ...same, status: 'unreliable' }))
  assert.equal(defaultMark(withdrawn.stations[0], withdrawn), undefined)
  assert.equal(blockedCount(withdrawn), 1)
  assert.deepEqual(local, snap)
})

test('older files cannot revive a withdrawal, including after station or mark omission and CSV transfer', () => {
  const old = office({ ...mark, description: 'Pin moved', status: 'do_not_use' })
  const stale = office({ ...mark, mark_name: 'PIN 1', primary: 'yes' })
  const initial = structuredClone(stale)
  for (const next of [old, replacement(old, office(instrument)), replacement(old, office(station))]) {
    const r = replacement(parseRegister(registerCSV(next)), stale)
    assert.equal(blockedCount(r), 1)
    assert.equal(defaultMark(r.stations[0], r), undefined)
    assert.equal(r.stations[0].marks[0].description, 'Pin moved')
    assert.throws(() => applyMark(fieldJob(), r.stations[0], r.stations[0].marks[0]))
    assert.deepEqual(replacement(r, stale), r)
  }
  assert.deepEqual(stale, initial)
})

test('an explicit reinstatement applies only to the reviewed station and mark with a usable level', () => {
  const peer = { ...mark, station_number: '0009' }
  const other = { ...mark, mark_name: 'Pin 2' }
  const old = office(...[mark, peer, other].map((m) => ({ ...m, status: 'unreliable' })))
  const latest = office({ ...mark, primary: 'yes' }, peer, { ...other, status: 'do_not_use' })
  const draft = reviewRegister(old, latest)
  assert.equal(draft.conflicts.size, 2)
  const ids = new Set([markKey('0008', 'Pin 1'), markKey('0008', 'Pin 2')])
  const r = confirmRegister(draft, ids)
  assert.equal(blockedCount(r), 2)
  assert.equal(blockedCount(draft.register), 3)
  assert.equal(primaryMark(r.stations[0], r)?.name, 'Pin 1')
  assert.equal(defaultMark(r.stations[1], r), undefined)
  assert.deepEqual(replacement(r, latest), r)
  const missing = reviewRegister(old, office({ ...mark, rl_lgh_m: '' }))
  assert.equal(missing.conflicts.size, 0)
  assert.equal(blockedCount(confirmRegister(missing, ids)), 3)
})

test('a zero gauge datum differs from an unknown datum but can have different precision', () => {
  const known = office({ ...mark, gauge_zero_mAHD: '0.000' })
  const unknown = office(mark)
  const j = fieldJob()
  const untied = remember(unknown, j, true, false, false)
  assert.throws(() => replacement(untied, known), RegisterError)
  assert.throws(() => remember(known, j, true, false, false), RegisterError)
  j.zero = '0.0000'
  const tied = remember(known, j, true, false, false)
  assert.throws(() => replacement(tied, unknown), RegisterError)
  assert.throws(() => remember(unknown, j, true, false, false), RegisterError)
  const refreshed = replacement(tied, office({ ...mark, gauge_zero_mAHD: '0' }))
  assert.equal(totalMarks(refreshed), 2)
  assert.equal(refreshed.stations[0].zero, '0')
})

test('state and permanent survey marks survive a survey backup and restore', async () => {
  for (const mark_type of ['SSM', 'PSM']) {
    const [s] = office({ ...mark, mark_type }).stations
    const j = applyMark(example('survey') as Survey, s, s.marks[0])
    const saved = await restore(backup([j])[0])
    const recovered = saved.jobs[0] as Survey
    assert.equal(recovered.rows[0].type, mark_type)
    assert.equal(recovered.rows.at(-1)?.type, mark_type)
    assert.equal(recovered.opening, '0.0000')
  }
})

test('remembering a level during a two-peg test never invents calibration or completion dates', () => {
  const j = newJob(profile(), 'test') as PegTest
  j.instrument = 'Example M5'
  j.serial = '005'
  j.mode = 'stadia'
  const r = remember(emptyRegister, j, false, true, false)
  assert.equal(r.stations.length, 0)
  assert.deepEqual(r.instruments, [
    {
      make: 'Example',
      model: 'M5',
      serial: '005',
      method: 'manual_automatic',
      calibration: '',
      test: '',
      local: true,
    },
  ])
  assert.throws(() => remember(r, j, false, true, false), RegisterError)
})

test('reject ambiguity, invalid dates, unsupported levels and mixed rows before changing the book', () => {
  const rejected: Entry[][] = [
    [],
    [{ ...mark, station_number: '' }],
    [{ ...station, mark_type: 'BM' }],
    [mark, { ...mark, mark_name: 'pin 1' }],
    [station, { ...station, station_name: 'Another creek' }],
    [
      { ...station, gauge_zero_mAHD: '0' },
      { ...mark, gauge_zero_mAHD: '1' },
    ],
    [
      { ...mark, rl_ahd_m: '12.0001' },
      { ...station, gauge_zero_mAHD: '12.0000' },
    ],
    [{ ...mark, primary: 'yes', status: 'do_not_use' }],
    [
      { ...mark, primary: 'yes' },
      { ...mark, primary: 'true', mark_name: 'Pin 2' },
    ],
    [{ ...mark, mark_type: 'SG' }],
    [{ ...mark, status: 'verified' }],
    [{ ...mark, rl_other: '1' }],
    [{ ...mark, rl_lgh_m: '1.00001' }],
    [{ ...mark, rl_lgh_m: 'NaN' }],
    [{ ...instrument, last_two_peg_date: '2026-02-29' }],
    [{ ...instrument, last_calibration_date: '31/04/2025' }],
    [{ ...instrument, reading_method: 'laser' }],
    [{ ...instrument, serial_number: '' }],
    [{ ...instrument, make: '' }],
    [instrument, instrument],
    [{ ...instrument, ...mark }],
  ]
  for (const rows of rejected) assert.throws(() => office(...rows), RegisterError, JSON.stringify(rows))
})

test('reject damaged CSV and oversized files before reading the full contents', async () => {
  const valid = csv([mark])
  for (const text of [
    valid.replace('station_name', 'station_number'),
    valid + 'bad,row',
    valid + '\0',
    valid + '\uFFFD',
    valid + '"unfinished',
  ]) {
    assert.throws(() => parseRegister(text), RegisterError)
  }
  const file = new File([new Uint8Array(3 * 1024 * 1024 + 1)], 'large.csv')
  file.text = async () => assert.fail('oversized file read')
  await assert.rejects(fromFile(file), RegisterError)
})

test('CSV export guards spreadsheet text but leaves negative reduced levels numeric', () => {
  const r = office({ ...mark, station_name: '=1+1', description: '@example', rl_lgh_m: '-0.0200' })
  const [s] = parseRegister(registerCSV(r)).stations
  assert.equal(s.name, "'=1+1")
  assert.equal(s.marks[0].description, "'@example")
  assert.equal(s.marks[0].levels.LGH, '-0.0200')
})

test('signed decimal fields stay numeric during register export', () => {
  for (const rl_lgh_m of ['-.1200', '-2.', '+0.0020']) {
    const reg = office({ ...mark, rl_lgh_m })
    assert.equal(parseRegister(registerCSV(reg)).stations[0].marks[0].levels.LGH, rl_lgh_m)
  }
})
test('a local station number cannot silently move its marks to another station', () => {
  const reg = office(mark)
  reg.stations[0].local = true
  reg.stations[0].marks[0].local = true
  assert.throws(() => replacement(reg, office({ ...mark, station_name: 'Another river' })), RegisterError)
})
