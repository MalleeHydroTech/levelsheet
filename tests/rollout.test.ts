import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backup, restore, example, rowName, row, profile, newJob } from '../src/data'
import { datumLabel, markStatus, plateReview, plateAction } from '../src/presentation'
import { reduceSurvey } from '../src/engine'
import { openingChange, correctionLog } from '../src/corrections'
import { template, nominate, applyMark, openingWarning, fromFile, registerCSV } from '../src/register'
import type { Survey } from '../src/model'

const survey = () => example('survey') as Survey
const file = (v: unknown) => new File([JSON.stringify(v)], 'synthetic.json')
test('gauge names come from the measured graduation and range, never an assumed plate', () => {
  const a = row({ low: '1', high: '2', mark: '2' })
  assert.equal(rowName(a), 'Top of 1-2 m SG')
  assert.equal(rowName({ ...a, low: '' }), '2 m graduation')
  assert.equal(rowName({ ...a, name: 'West pylon' }), 'West pylon')
  assert.equal(rowName({ ...a, low: '1.5', mark: '1.5' }), 'Bottom of 1.5-2 m SG')
  assert.equal(rowName({ ...a, mark: '1.7' }), '1.700 m mark on 1-2 m SG')
  assert.equal(rowName({ ...a, mark: '1.7001' }), '1.7001 m mark on 1-2 m SG')
  assert.equal(rowName({ ...a, stacked: true, high: '4', step: '0.5' }), '2.000 m mark on 1-4 m SG stack')
})
test('the sample adjustment follows closure and preserves both original plate sights', async () => {
  const j = survey()
  const before = reduceSurvey(j)
  assert.equal(j.rows[1].adjustment, '15')
  assert.equal(plateAction(j.rows[1]), 'Adjusted')
  assert.equal(plateAction(j.rows[3]), '')
  assert.equal(before.rows[1].levels.LGH, 1.985)
  assert.equal(before.rows[3].levels.LGH, 1.986)
  const check = j.rows[1].actionNote.match(/(\d\.\d{3}) m\.$/)
  assert.ok(check)
  assert.equal(Number((before.rows[2].hi! - Number(check[1])).toFixed(3)), 2)
  assert.equal(before.misclose, 1)
  assert.equal(
    plateReview(j, before).some((v) => v.pending),
    false,
  )
  assert.deepEqual((await restore(backup([j])[0])).jobs[0], j)
})

test('one plate with two sights has one action, even if the repeat alone is outside the limit', async () => {
  const j = survey()
  j.rows[1].adjustment = ''
  j.rows[1].actionNote = ''
  const pending = () => plateReview(j, reduceSurvey(j)).flatMap((v, i) => (v.pending ? [i] : []))
  j.policy.plateLimit = '16'
  assert.deepEqual(pending(), [])
  j.policy.plateLimit = '15'
  assert.deepEqual(pending(), [])
  j.policy.plateLimit = '14'
  assert.deepEqual(pending(), [1])
  j.rows[1].is = '2.938'
  j.rows[3].is = '2.579'
  assert.deepEqual(pending(), [3])
  j.rows[1].is = '2.940'
  j.rows[3].is = '2.577'
  const orig = reduceSurvey(j)
  j.rows[1].leftInPlace = true
  j.rows[1].actionNote = 'Return with a second operator.'
  assert.deepEqual(pending(), [])
  assert.deepEqual(reduceSurvey(j), orig)
  const copy = (await restore(backup([j])[0])).jobs[0] as Survey
  assert.equal(copy.rows[1].adjustment, '')
  assert.equal(plateAction(copy.rows[1]), 'Left in place')
  assert.equal(copy.rows[1].actionNote, j.rows[1].actionNote)
  copy.rows[1].adjustment = '15'
  assert.throws(() => backup([copy]), /structure/)
  j.rows[3].repeat = ''
  assert.deepEqual(pending(), [])
  j.policy.plateLimit = '10'
  assert.deepEqual(pending(), [3])
  j.rows.at(-1)!.fs = '1.020'
  assert.equal(reduceSurvey(j).verdict, 'fail')
})
test('display GD only, keep old LGH observations and blank, zero and measured waterline distinct', async () => {
  const j = survey()
  const saved = await restore(file({ format: 'LevelSheet', version: 1, jobs: [j] }))
  assert.deepEqual(saved.jobs[0], j)
  assert.equal(datumLabel(j.datum), 'GD')
  assert.equal(markStatus({ ...j, datum: 'ASS' }), 'Assumed datum')
  j.rows[0].verified = false
  assert.equal(markStatus(j), 'Unverified')
  for (const [value, expected] of [
    ['0.080', 1.631],
    ['0.000', 1.551],
    ['', null],
  ] as const) {
    j.rows[4].water = value
    const s = reduceSurvey(j)
    assert.equal(s.rows[4].levels.LGH, expected)
    assert.equal(s.misclose, 1)
  }
  j.rows[4].water = '0.080'
  j.zero = ''
  assert.equal(reduceSurvey(j).rows[4].levels.AHD, null)
})
test('datum history preserves the old and new evidence, reason and local standard time', () => {
  const a = survey()
  const b = {
    ...a,
    tieId: a.rows[0].id,
    tieDatum: 'AHD' as const,
    tieValue: '75.5000',
    tieNote: 'Survey certificate',
    zero: '72.0000',
  }
  const c = { ...b, tieId: b.rows[2].id, tieNote: 'New certificate', tieValue: '74.8300', zero: '72.0050' }
  const text = openingChange(b, c)
  assert.match(text, /72.0000mAHD to 72.0050mAHD/)
  assert.match(text, /row 1 75.5000mAHD \(Survey certificate\) to row 3 74.8300mAHD \(New certificate\)/)
  assert.throws(() => correctionLog(a.rows[0], text, '', 'AEST'), /reason/)
  assert.match(correctionLog(a.rows[0], text, 'New benchmark.', 'AEST')!, /AEST.*New benchmark/)
})
test('withdrawal, changed RL, missing mark and datum conflicts leave the original sight intact', () => {
  const reg = structuredClone(template),
    s = reg.stations[0],
    m = s.marks[0]
  const j = applyMark(newJob(profile(), 'survey') as Survey, s, m)
  j.rows[0].bs = '1.4250'
  j.rows[0].verified = true
  const snapshot = structuredClone(j)
  assert.equal(openingWarning(j, reg), '')
  s.zero = '71'
  assert.match(openingWarning(j, reg), /Gauge zero/)
  m.levels.LGH = '3.501'
  assert.match(openingWarning(j, reg), /RL differs/)
  m.blocked = true
  assert.match(openingWarning(j, reg), /withdrawn/)
  assert.throws(() => applyMark(j, s, m), /Do not use/)
  assert.match(openingWarning(j, { stations: [], instruments: [] }), /missing/)
  assert.deepEqual(j, snapshot)
})
test('complete backups preserve station and instrument sources, device choices and prohibition flags', async () => {
  const reg = await fromFile(new File([registerCSV(template)], 'office.csv'))
  const s = reg.stations[0]
  s.marks.push({ ...s.marks[0], name: 'Old pin', blocked: true, primary: false })
  const x = nominate(reg, s, s.marks[0])
  const jobs = [survey(), survey()]
  const single = backup([jobs[0]], profile(), undefined, x)[0]
  const parts = backup(jobs, profile(), single.size + 30, x)
  assert.equal(parts.length, 2)
  for (const part of parts) {
    const b = await restore(part)
    assert.deepEqual(b.register, x)
    assert.deepEqual(b.prefs, profile())
    assert.equal(b.jobs.length, 1)
  }
  const raw = JSON.parse(await single.text())
  await assert.rejects(restore(file({ ...raw, version: 1 })), /version/)
  await assert.rejects(restore(file({ ...raw, version: 3 })), /newer/)
  raw.register.stations[0].marks[0].blocked = true
  await assert.rejects(restore(file(raw)), /station register/)
  assert.equal((await restore(backup([jobs[0]])[0])).register, undefined)
})
