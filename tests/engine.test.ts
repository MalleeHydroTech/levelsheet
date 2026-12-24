import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reduceSurvey, reduceTest } from '../src/engine'
import type { Base, PegTest, Row, Shot, Survey } from '../src/model'

const base: Base = {
  id: 'example',
  created: '',
  modified: '',
  date: '',
  site: 'Test',
  station: '001',
  observer: '',
  instrument: '',
  serial: '',
  notes: '',
  zone: '',
  organisation: '',
  logo: '',
  done: false,
  policy: {
    rule: 'workbook',
    fixed: '3',
    base: '1',
    rate: '1',
    per: '20',
    minimum: '40',
    months: '3',
    plateLimit: '5',
  },
}

function row(id: string, patch: Partial<Row>): Row {
  return {
    id,
    role: 'intermediate',
    type: 'OTH',
    name: id,
    description: '',
    bs: '',
    is: '',
    fs: '',
    time: '',
    low: '',
    high: '',
    mark: '',
    stacked: false,
    step: '',
    adjustment: '',
    actionNote: '',
    method: 'staff',
    ref: '',
    water: '',
    offsetKind: 'direct',
    offset: '',
    device: '',
    repeat: '',
    verified: false,
    ...patch,
  }
}

function survey(points: Row[] = [], patch: Partial<Survey> = {}): Survey {
  return {
    ...base,
    kind: 'survey',
    datum: 'ASS',
    opening: '100.0000',
    zero: '',
    tieId: '',
    tieDatum: 'LGH',
    tieValue: '',
    tieNote: '',
    logger: '',
    loggerTime: '',
    loggerDatum: 'LGH',
    rows: [
      row('start', { role: 'start', type: 'BM', name: 'BM 4', verified: true, bs: '1.250' }),
      ...points,
      row('close', { role: 'close', type: 'BM', name: 'BM 4', fs: '1.250' }),
    ],
    ...patch,
  }
}

test('waterline is measured up from the shoe once and never changes the next sight or closure', () => {
  for (const [method, reading, water, expected] of [
    ['staff', '2.0000', '0.125', 1.676],
    ['surface', '1.8750', '', 1.676],
    ['staff', '1.8750', '0', 1.676],
    ['staff', '2.0000', '', null],
    ['staff', '2.0000', '-0.125', null],
    ['surface', '2.0000', '0.125', null],
  ] as const) {
    const j = survey(
      [
        row('wl', { type: 'WL', method, is: reading, water, time: '10:42' }),
        row('next', { type: 'OTH', is: '1.5510', water: '0.125' }),
      ],
      { opening: '74.3010', datum: 'AHD', zero: '72.000' },
    )
    const s = reduceSurvey(j)
    assert.equal(s.rows[1].levels.LGH, expected)
    assert.equal(s.rows[1].levels.AHD, expected === null ? null : 73.676)
    assert.equal(s.rows[1].contact.LGH, reading === '2.0000' ? 1.551 : 1.676)
    assert.equal(s.rows[2].levels.LGH, 2)
    assert.equal(s.misclose, 0)
    assert.equal(s.verdict, 'pass')
    assert.equal(j.rows[1].is, reading)
    assert.equal(j.rows[1].water, water)
  }
})

test('surface sight and its datum require independent evidence', () => {
  const j = survey([row('direct', { type: 'WL', method: 'surface', is: '1.875', time: '12:02' })], {
    zero: '72',
  })
  assert.deepEqual(reduceSurvey(j).rows[1].levels, { ASS: 99.375, LGH: null, AHD: null })
  Object.assign(j, { datum: 'LGH', opening: '2.301', zero: '' })
  assert.deepEqual(reduceSurvey(j).rows[1].levels, { LGH: 1.676, AHD: null, ASS: null })
  Object.assign(j, { datum: 'AHD', opening: '74.301' })
  assert.deepEqual(reduceSurvey(j).rows[1].levels, { AHD: 73.676, LGH: null, ASS: null })
})

function peg(overrides: Partial<PegTest> = {}): PegTest {
  const shots: Shot[] = [
    ['1.120', '25'],
    ['1.430', '25'],
    ['1.400', '5'],
    ['1.712', '45'],
  ].map(([reading, distance]) => ({ reading, distance, upper: '', lower: '' }))
  return { ...base, kind: 'test', mode: 'digital', factor: '100', shots, ...overrides }
}

test('the foresight uses the old setup and the backsight starts the new setup on the same row', () => {
  const job = survey([
    row('a', { is: '0.750' }),
    row('c', { role: 'change', fs: '2.250', bs: '2.000' }),
    row('b', { is: '0.500' }),
  ])
  job.rows[4].fs = '0.996'
  const copy = structuredClone(job)
  const result = reduceSurvey(job)
  assert.deepEqual(job, copy)
  assert.deepEqual(
    result.rows.map((r) => r.levels.ASS),
    [100, 100.5, 99, 100.5, 100.004],
  )
  assert.deepEqual(
    result.rows.map((r) => r.hi),
    [101.25, 101.25, 101, 101, 101],
  )
  assert.equal(result.changes, 1)
  assert.equal(result.sumBS, 3.25)
  assert.equal(result.sumFS, 3.246)
  assert.equal(result.rise, 2)
  assert.equal(result.fall, 1.996)
  assert.equal(result.misclose, 4)
  assert.equal(result.verdict, 'pass')
  job.rows[4].fs = '1.0041'
  assert.equal(reduceSurvey(job).misclose, -4.1)
  assert.equal(reduceSurvey(job).verdict, 'fail')
})

test('pending backsight retains the change level but never carries the old setup forward', () => {
  const job = survey([row('c', { role: 'change', fs: '1.750' })])
  const pending = reduceSurvey(job)
  assert.equal(pending.rows[1].levels.ASS, 99.5)
  assert.equal(pending.rows[1].hi, null)
  assert.equal(pending.rows[2].levels.ASS, null)
  assert.equal(pending.changes, 0)
  assert.equal(pending.misclose, null)
  assert.equal(pending.verdict, 'incomplete')
  assert.match(pending.rows[1].warnings.join(' '), /backsight/i)
  job.rows[1].bs = '1.750'
  assert.equal(reduceSurvey(job).verdict, 'pass')
  job.rows.pop()
  assert.equal(reduceSurvey(job).misclose, null)
  assert.equal(reduceSurvey(job).changes, 1)
})

test('an open, malformed or mismatched book cannot report a passing closure', () => {
  for (const mutate of [
    (j: Survey) => {
      j.rows = []
    },
    (j: Survey) => {
      j.rows.shift()
    },
    (j: Survey) => {
      j.rows.pop()
    },
    (j: Survey) => {
      j.rows[1].name = 'BM 5'
    },
    (j: Survey) => {
      j.rows[1].type = 'TBM'
    },
    (j: Survey) => {
      j.rows[1].id = j.rows[0].id
    },
    (j: Survey) => {
      j.rows[0].fs = '0'
    },
    (j: Survey) => {
      j.rows[1].bs = '0'
    },
    (j: Survey) => {
      j.rows.splice(1, 0, row('x', { is: '1', fs: '2' }))
    },
    (j: Survey) => {
      j.rows.push(row('late', { is: '0' }))
    },
  ]) {
    const job = survey()
    mutate(job)
    assert.equal(reduceSurvey(job).verdict, 'incomplete', String(mutate))
  }
})

test('readings distinguish zero, blanks, malformed numbers and overprecision', () => {
  for (const bad of ['', ' ', '-1', '0x12', '1e0', '1.20001', '1,23', 'NaN', 'Infinity', '9'.repeat(400)]) {
    const job = survey()
    job.rows[0].bs = job.rows[1].fs = bad
    assert.equal(reduceSurvey(job).verdict, 'incomplete', bad)
  }
  const job = survey([], { opening: '-2.0001' })
  job.rows[0].bs = job.rows[1].fs = '0'
  assert.equal(reduceSurvey(job).rows[1].levels.ASS, -2.0001)
  assert.equal(reduceSurvey(job).verdict, 'pass')
})

test('closure policies count only completed moves and compare before display rounding', () => {
  const moves = Array.from({ length: 25 }, (_, i) => row('c' + i, { role: 'change', fs: '1', bs: '1' }))
  const job = survey(moves)
  job.rows[26].fs = '1.2450'
  assert.equal(reduceSurvey(job).allowance, 5)
  assert.equal(reduceSurvey(job).verdict, 'pass')
  job.policy = { ...base.policy, rule: 'changes', base: '0.99' }
  assert.equal(reduceSurvey(job).allowance, 5.99)
  job.policy = { ...base.policy, rule: 'fixed', fixed: '4.99' }
  assert.equal(reduceSurvey(job).verdict, 'fail')
  job.policy.fixed = ''
  assert.equal(reduceSurvey(job).allowance, null)
  assert.equal(reduceSurvey(job).verdict, 'incomplete')
  job.policy.fixed = '0'
  job.rows[26].fs = '1.250'
  assert.equal(reduceSurvey(job).verdict, 'pass')
})

test('an assumed run needs a valid point tie, even if gauge zero is known', () => {
  const job = survey([row('ctr', { type: 'CTR', is: '5.200', offsetKind: 'measured', offset: '50' })], {
    zero: '72',
  })
  assert.deepEqual(reduceSurvey(job).rows[1].levels, { ASS: 96, LGH: null, AHD: null })
  Object.assign(job, { tieId: 'ctr', tieValue: '1', tieNote: 'Checked control' })
  const result = reduceSurvey(job)
  assert.deepEqual(result.rows[0].levels, { ASS: 100, LGH: 5, AHD: 77 })
  assert.deepEqual(result.rows[1].contact, { ASS: 96.05, LGH: 1.05, AHD: 73.05 })
  assert.deepEqual(result.rows[1].levels, { ASS: 96, LGH: 1, AHD: 73 })
  job.tieDatum = 'AHD'
  job.tieValue = '73'
  assert.deepEqual(reduceSurvey(job).rows[0].levels, result.rows[0].levels)
  job.rows[1].offsetKind = 'unknown'
  assert.deepEqual(reduceSurvey(job).rows[1].levels, { ASS: null, LGH: null, AHD: null })
  assert.equal(reduceSurvey(job).rows[1].contact.ASS, 96.05)
  assert.deepEqual(reduceSurvey(job).datums, ['ASS'])
  job.tieId = 'deleted'
  assert.deepEqual(reduceSurvey(job).datums, ['ASS'])
})

test('blank tie sources, water levels and closing observations cannot establish a datum', () => {
  const job = survey([row('water', { type: 'WL', is: '2', method: 'staff', water: '0' })], {
    zero: '72',
    tieDatum: 'LGH',
    tieValue: '1',
  })
  for (const [tieId, tieNote] of [
    ['start', ''],
    ['start', '   '],
    ['water', 'Previous record'],
    ['close', 'Previous record'],
  ]) {
    const result = reduceSurvey({ ...job, tieId, tieNote })
    assert.deepEqual(result.datums, ['ASS'])
    assert.deepEqual(result.rows[0].levels, { ASS: 100, LGH: null, AHD: null })
    assert.equal(result.rows[1].contact.AHD, null)
    assert.equal(result.misclose, 0)
    assert.match(result.warnings.join(' '), /datum tie/)
  }
})

test('a conflicting datum connection cannot replace the working datum', () => {
  const job = survey([], { datum: 'AHD', opening: '71', zero: '72' })
  assert.deepEqual(reduceSurvey(job).rows[0].levels, { ASS: null, LGH: -1, AHD: 71 })
  Object.assign(job, { tieId: 'start', tieDatum: 'LGH', tieValue: '1', tieNote: 'Other source' })
  const result = reduceSurvey(job)
  assert.deepEqual(result.rows[0].levels, { ASS: null, LGH: null, AHD: 71 })
  assert.ok(result.warnings.length > 0)
})

test('a tape-down starts at the surveyed cap, even if the sensing point is lower or unknown', () => {
  for (const offsetKind of ['measured', 'estimated', 'unknown'] as const) {
    const job = survey(
      [
        row('cap', { type: 'CTR', is: '1.250', offsetKind, offset: offsetKind === 'unknown' ? '' : '40' }),
        row('water', { type: 'WL', method: 'tape', water: '0.500', ref: 'cap' }),
      ],
      { datum: 'LGH', opening: '2' },
    )
    const s = reduceSurvey(job)
    assert.equal(s.rows[1].levels.LGH, offsetKind === 'unknown' ? null : 1.96)
    assert.equal(s.rows[2].levels.LGH, 1.5)
    assert.equal(s.verdict, 'pass')
  }
})
test('gauge and tape water use earlier levels, ignore later work and do not enter the traverse', () => {
  const job = survey(
    [
      row('plate', {
        type: 'SG',
        is: '1.246',
        low: '0',
        high: '3',
        mark: '2',
        stacked: true,
        step: '1',
        adjustment: '-4',
        actionNote: 'Lowered after closure',
      }),
      row('gauge', { type: 'WL', method: 'gauge', ref: 'plate', water: '1.530' }),
      row('drop', { type: 'WL', method: 'tape', ref: 'plate', water: '0.5' }),
      row('depth', { type: 'WL', method: 'staff', is: '2.000', water: '0.2' }),
      row('plate2', { type: 'SG', is: '1.250', low: '0', high: '3', mark: '2', repeat: 'plate' }),
    ],
    { datum: 'LGH', opening: '2' },
  )
  const result = reduceSurvey(job)
  assert.deepEqual(
    result.rows.map((r) => r.levels.LGH),
    [2, 2.004, 1.534, 1.504, 1.45, 2, 2],
  )
  assert.equal(result.rows[1].error, 4)
  assert.equal(result.rows[2].contact.LGH, null)
  assert.equal(result.rows[3].fall, null)
  assert.equal(result.rows[4].contact.LGH, 1.25)
  assert.equal(result.rows[4].fall, 0.754)
  assert.equal(result.rows[5].repeatDiff, -4)
  assert.equal(result.rise, 0.754)
  assert.equal(result.fall, 0.754)
  assert.equal(result.verdict, 'pass')
})

test('gauge water accepts both end marks but never extrapolates beyond a recorded range', () => {
  const job = survey(
    [
      row('plate', { type: 'SG', is: '1.246', low: '-1', high: '0', mark: '0' }),
      row('water', { type: 'WL', method: 'gauge', ref: 'plate' }),
    ],
    { datum: 'LGH', opening: '0', zero: '72' },
  )
  for (const value of ['-1.0001', '0.0001']) {
    job.rows[2].water = value
    const result = reduceSurvey(job)
    assert.deepEqual(result.rows[2].levels, { ASS: null, LGH: null, AHD: null })
    assert.deepEqual(result.rows[2].warnings, ['The water reading is outside the selected gauge range.'])
    assert.equal(result.misclose, 0)
  }
  job.rows[2].water = '-1'
  assert.equal(reduceSurvey(job).rows[2].levels.LGH, -0.996)
  job.rows[2].water = '0'
  assert.equal(reduceSurvey(job).rows[2].levels.LGH, 0.004)
  job.rows[1].low = job.rows[1].high = ''
  job.rows[2].water = '0.2000'
  assert.equal(reduceSurvey(job).rows[2].levels.LGH, 0.204)
})

test('unknown offsets, invalid plate ranges and lost source rows produce no invented levels', () => {
  const result = reduceSurvey(
    survey(
      [
        row('unknown', { type: 'CTR', is: '1', offsetKind: 'unknown' }),
        row('estimate', { type: 'CTR', is: '1', offsetKind: 'estimated', offset: '-10' }),
        row('plate', { type: 'SG', is: '1', low: '0', high: '1', mark: '2' }),
        row('future', { type: 'WL', method: 'tape', ref: 'close', water: '1' }),
        row('missing', { type: 'WL', method: 'gauge', ref: 'lost', water: '1' }),
      ],
      { datum: 'LGH' },
    ),
  )
  assert.equal(result.rows[1].levels.LGH, null)
  assert.equal(result.rows[2].levels.LGH, 100.26)
  assert.equal(result.rows[3].error, null)
  assert.equal(result.rows[4].levels.LGH, null)
  assert.equal(result.rows[5].levels.LGH, null)
  assert.deepEqual(result.rows[2].warnings, []) // The estimate is identified inline.
  for (const i of [1, 3, 4, 5]) assert.ok(result.rows[i].warnings.length)
})

test('two-peg rate uses both signed distance imbalances, including a near-B setup', () => {
  const job = peg()
  const result = reduceTest(job)
  assert.deepEqual(result.distances, [25, 25, 5, 45])
  assert.equal(result.span, 50)
  assert.equal(result.delta1, -0.31)
  assert.equal(result.delta2, -0.312)
  assert.equal(result.discrepancy, -2)
  assert.equal(result.effective, -40)
  assert.equal(result.normalised, 1)
  assert.equal(result.allowance, 1)
  assert.equal(result.verdict, 'pass')
  job.shots[3].reading = '1.7121'
  assert.equal(reduceTest(job).verdict, 'fail')
  job.shots[0].distance = '26'
  job.shots[1].distance = '24'
  job.shots[2].distance = '45'
  job.shots[3].distance = '5'
  assert.equal(reduceTest(job).effective, 38)
  assert.equal(reduceTest(job).normalised, (-2.1 * 20) / 38)
})

test('outside the end peg is valid, with limits expressed per the configured distance', () => {
  const job = peg({ mode: 'tape', policy: { ...base.policy, per: '30' } })
  job.shots[3].distance = '55'
  assert.equal(reduceTest(job).normalised, 1.2)
  assert.equal(reduceTest(job).verdict, 'fail')
  job.policy.rate = '1.2'
  assert.equal(reduceTest(job).verdict, 'pass')
})

test('poor geometry, bad readings and missing limits cannot pass even at zero discrepancy', () => {
  for (const mutate of [
    (j: PegTest) => {
      j.shots[0].distance = '20'
    },
    (j: PegTest) => {
      j.shots[2].distance = '25'
      j.shots[3].distance = '25'
    },
    (j: PegTest) => {
      j.shots[2].distance = '13'
      j.shots[3].distance = '37'
    },
    (j: PegTest) => {
      j.shots[2].distance = '0'
    },
    (j: PegTest) => {
      j.shots[3].distance = '90'
    },
    (j: PegTest) => {
      j.shots[1].reading = ''
    },
    (j: PegTest) => {
      j.shots[1].reading = '1.43001'
    },
    (j: PegTest) => {
      j.shots.pop()
    },
    (j: PegTest) => {
      j.policy = { ...j.policy, per: '0' }
    },
    (j: PegTest) => {
      j.policy = { ...j.policy, rate: '-1' }
    },
    (j: PegTest) => {
      j.policy = { ...j.policy, minimum: '51' }
    },
  ]) {
    const job = peg()
    job.shots[3].reading = '1.710'
    mutate(job)
    const result = reduceTest(job)
    assert.equal(result.verdict, 'incomplete', String(mutate))
    assert.ok(result.warnings.length)
  }
})

test('stadia uses the entered factor and brackets the centre sight, ignoring stale distances', () => {
  const job = peg({ mode: 'stadia', factor: '50' })
  job.shots.forEach((shot) => {
    const half = Number(shot.distance) / 100
    shot.upper = (Number(shot.reading) + half).toFixed(4)
    shot.lower = (Number(shot.reading) - half).toFixed(4)
    shot.distance = '99'
  })
  assert.deepEqual(reduceTest(job).distances, [25, 25, 5, 45])
  assert.equal(reduceTest(job).verdict, 'pass')
  job.shots[0].lower = '1.130'
  assert.equal(reduceTest(job).distances[0], null)
  assert.equal(reduceTest(job).verdict, 'incomplete')
})
