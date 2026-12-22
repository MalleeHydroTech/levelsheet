import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changedReadings, correctionLog, openingChange } from '../src/corrections'
import { example, row, restore, backup } from '../src/data'
import type { Survey } from '../src/model'
const survey = () => example('survey') as Survey
test('a correction retains survey precision and the local standard time across midnight', () => {
  const a = row({ is: '1.2340' }),
    b = { ...a, is: '1.2430' }
  const delta = changedReadings(a, b, [a])
  assert.equal(delta, 'IS 1.2340 m to 1.2430 m')
  assert.throws(() => correctionLog(a, delta, '  ', 'AEST'), /reason/)
  const at = Date.UTC(2026, 11, 21, 14, 1)
  const log = correctionLog(a, delta, ' Transposed digits. ', 'AEST', at)
  assert.equal(log, 'Correction 22/12/2026 00:01 AEST. IS 1.2340 m to 1.2430 m. Transposed digits.')
  const c = { ...b, correctionLog: log }
  assert.equal(changedReadings(c, { ...c, description: 'New note', adjustment: '15' }, [c]), '')
  assert.equal(correctionLog(c, '', '', 'AEST'), log)
  assert.throws(
    () => correctionLog({ ...a, correctionLog: 'a'.repeat(6000) }, delta, 'note', 'AEST'),
    /record is full/,
  )
})
test('a corrected opening backsight, waterline or method records its own change', async () => {
  const j = survey(),
    a = j.rows[4]
  const before = structuredClone(j)
  j.rows[0].bs = '1.421'
  assert.equal(openingChange(before, j), 'BS 1.425 m to 1.421 m')
  assert.equal(changedReadings(a, { ...a, water: '0' }, j.rows), 'Water above foot 0.080 m to 0 m')
  const changed = changedReadings(a, { ...a, method: 'surface', water: '' }, j.rows)
  assert.match(changed, /Submerged to At surface/)
  assert.match(changed, /0.080 m to blank/)
  j.rows[0].correctionLog = correctionLog(
    before.rows[0],
    openingChange(before, j),
    'Original field note',
    'AEST',
  )
  const recovered = await restore(backup([j])[0])
  assert.deepEqual(recovered.jobs[0], j)
})
test('a future format gives a version instruction without guessing its contents', async () => {
  const file = new File([JSON.stringify({ format: 'LevelSheet', version: 2, jobs: [] })], 'future.json')
  await assert.rejects(restore(file), /newer format/)
})
