import { clock } from './data'
import type { Row, Survey } from './model'

// Record the observed text at its original precision. A fresh sight, a later
// plate movement and a correction to a booked value are different operations.
export function changedReadings(before: Row, after: Row, rows: Row[]): string {
  const changes: string[] = []
  function compare(label: string, a: string, b: string, units = '') {
    if (a === b || !a) return
    changes.push(label + ' ' + a + units + ' to ' + (b ? b + units : 'blank'))
  }
  compare('BS', before.bs, after.bs, ' m')
  compare('IS', before.is, after.is, ' m')
  compare('FS', before.fs, after.fs, ' m')
  compare('Graduation', before.mark, after.mark, ' m')
  compare('Observation time', before.time, after.time)
  if (before.type === 'WL') {
    const label = { staff: 'Submerged', surface: 'At surface', tape: 'Tape-down', gauge: 'Staff gauge' }
    compare('Method', label[before.method], after.type === 'WL' ? label[after.method] : after.type)
    compare(
      { staff: 'Water above foot', surface: 'Water', tape: 'Tape drop', gauge: 'Gauge reading' }[
        before.method
      ],
      before.water,
      before.method === after.method ? after.water : '',
      ' m',
    )
    const rowNo = (id: string) => (id ? String(rows.findIndex((r) => r.id === id) + 1) : '')
    compare('Reference row', rowNo(before.ref), rowNo(after.ref))
  }
  if (before.type === 'CTR') {
    compare('Offset', before.offset, after.offset, ' mm')
    compare('Offset method', before.offsetKind, after.offsetKind)
  }
  return changes.join('. ')
}
export function openingChange(before: Survey, after: Survey) {
  const a = before.rows[0],
    b = after.rows[0]
  return [
    a.name !== b.name ? 'Opening mark ' + a.name + ' to ' + b.name : '',
    before.opening !== after.opening || before.datum !== after.datum
      ? 'Opening RL ' + before.opening + 'm' + before.datum + ' to ' + after.opening + 'm' + after.datum
      : '',
    changedReadings(a, b, before.rows),
  ]
    .filter(Boolean)
    .join('. ')
}
export function correctionLog(before: Row, changes: string, reason: string, zone: string, at = Date.now()) {
  if (!changes) return before.correctionLog
  if (!reason.trim()) throw Error('Enter the reason for the correction.')
  const timestamp = clock(zone, at)
  const stamp =
    timestamp.slice(0, 10).split('-').reverse().join('/') + ' ' + timestamp.slice(11, 16) + ' ' + zone
  const log = [before.correctionLog, 'Correction ' + stamp + '. ' + changes + '. ' + reason.trim()]
    .filter(Boolean)
    .join('\n')
  if (log.length > 6000)
    throw Error(
      'The correction record is full. Export this run and keep the corrected observation in a new run.',
    )
  return log
}
