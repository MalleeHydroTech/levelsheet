import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { backup, example, isRecovery, planImport, profile, restore } from '../src/data'
import type { PegTest, Survey } from '../src/model'

const run = () => example('survey') as Survey
const peg = () => ({ ...example('test'), practice: false }) as PegTest
const file = (jobs: unknown[]) =>
  new File([JSON.stringify({ format: 'LevelSheet', version: 1, jobs })], 'records.json')

test('older staff readings and direct surface records restore without inventing an offset', async () => {
  const j = run()
  const wl = j.rows.find((x) => x.type === 'WL')!
  for (const [method, water] of [
    ['staff', '0.080'],
    ['staff', '0.0000'],
    ['surface', ''],
  ] as const) {
    Object.assign(wl, { method, water })
    const copy = await restore(backup([j])[0])
    assert.deepEqual(copy.jobs[0], j)
  }
  for (const [method, water] of [
    ['staff', ''],
    ['staff', '-0.1'],
    ['surface', '0.080'],
  ] as const) {
    Object.assign(wl, { method, water })
    await assert.rejects(restore(file([j])))
  }
})

test('a partly completed change and an unfinished test can be reopened', async () => {
  const j = run(),
    t = peg()
  j.done = false
  j.rows = j.rows.slice(0, 3)
  j.rows[2].bs = ''
  t.done = false
  t.shots[0].distance = ''
  t.shots[1].reading = '.'
  const settings = profile()
  const files = backup([j, t], settings)
  assert.equal(files.length, 1)
  const imported = await restore(files[0])
  assert.deepEqual(imported.jobs, [j, t])
  assert.deepEqual(imported.prefs, settings)
  assert.equal(planImport([j, t], imported.jobs).skipped, 2)
})

test('changed records are recovered once without changing original readings or reminders', async () => {
  const original = run(),
    t = peg()
  const changed = structuredClone(original)
  changed.rows[1].description = 'New description'
  const altered = structuredClone(t)
  altered.shots[0].reading = '1.4321'
  const { jobs } = await restore(file([original, changed, altered, altered]))
  const plan = planImport([original, t], jobs)
  assert.equal(plan.copies, 2)
  assert.equal(plan.skipped, 2)
  assert.ok(plan.records.every(isRecovery))
  const [copy, draft] = plan.records
  assert.notEqual(copy.id, original.id)
  assert.equal(copy.done, true)
  assert.deepEqual((copy as Survey).rows, changed.rows)
  assert.equal(t.done, true)
  assert.equal(draft.done, false)
  assert.deepEqual((draft as PegTest).shots, altered.shots)
  const stored = await restore(backup([original, t, copy, draft], profile())[0])
  assert.equal(planImport(stored.jobs, jobs).skipped, 4)
  assert.equal(planImport(stored.jobs, stored.jobs).records.length, 0)
})

test('parts count encoded bytes, include settings and restore all records', async () => {
  const jobs = Array.from({ length: 4 }, () => ({ ...peg(), notes: '水'.repeat(850) }))
  const settings = profile()
  const limit = Math.max(...jobs.map((j) => backup([j], settings)[0].size))
  const files = backup(jobs, settings, limit)
  assert.equal(files.length, jobs.length)
  assert.ok(files.every((f) => f.size <= limit))
  assert.equal(new Set(files.map((f) => f.name)).size, files.length)
  const saved = await Promise.all(files.map(restore))
  assert.deepEqual(
    saved.flatMap((v) => v.jobs),
    jobs,
  )
  assert.ok(saved.every((v) => v.prefs?.zone === settings.zone))
  assert.throws(() => backup(jobs, settings, limit - 1))
})

test('malformed records and invalid images are rejected before import', async () => {
  const j = run()
  const invalidTime = run()
  invalidTime.rows[4].time = '26:30'
  const invalidSequence = run()
  invalidSequence.rows[1].repeat = invalidSequence.rows[4].id
  const invalidLogo = run()
  invalidLogo.logo = 'data:image/png;base64,' + Buffer.from('invalid'.repeat(20)).toString('base64')
  for (const bad of [
    invalidTime,
    invalidSequence,
    invalidLogo,
    { ...j, date: '2026-02-30' },
    { ...j, rows: [j.rows[0], j.rows[0]] },
    { ...j, policy: { ...j.policy, months: '0' } },
  ])
    await assert.rejects(restore(file([bad])))
  await assert.rejects(restore({ size: 32 * 1024 * 1024 + 1 } as File), /32 MB/)
})
