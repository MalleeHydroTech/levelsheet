import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Guide } from '../src/Guide'
import { WaterExample } from '../src/WaterExample'
import { FieldArt, type Picture } from '../src/Illustrations'
import { example, fmt, row } from '../src/data'
import { reduceSurvey } from '../src/engine'
import type { Survey } from '../src/model'

const guide = () => renderToStaticMarkup(createElement(Guide, { start: () => {} }))
test('each help topic carries an accessible diagram, including its text alternative', () => {
  const html = guide()
  const topics = [...html.matchAll(/<details\b.*?<\/details>/gs)]
  assert.equal(topics.length, 15)
  const ids = new Set<string>()
  for (const [topic] of topics) {
    const figure = topic.match(/<svg class="field-art".*?<\/svg>/s)?.[0]
    assert.ok(figure, topic.slice(0, 120))
    assert.ok(figure.includes('role="img"'))
    const names = figure.match(/aria-labelledby="(.*?)"/)?.[1].split(' ')
    assert.equal(names?.length, 2)
    for (const id of names!) {
      assert.ok(!ids.has(id), 'Duplicate ID ' + id)
      ids.add(id)
      assert.ok(new RegExp('<(?:title|desc) id="' + id + '">[^<]+<').test(figure))
    }
  }
})
test('the practice diagrams use the original sights and the practice run results', () => {
  const run = example('survey') as Survey
  const calc = reduceSurvey(run)
  for (const [kind, values] of [
    ['start', [run.opening, run.rows[0].bs]],
    ['change', [run.rows[2].fs, run.rows[2].bs]],
    ['repeat', [fmt(calc.rows[1].levels.LGH), fmt(calc.rows[3].levels.LGH)]],
    ['staff', [run.rows[4].is, run.rows[4].water]],
    ['ctr', [fmt(calc.rows[5].contact.LGH), fmt(calc.rows[5].levels.LGH)]],
    ['close', [fmt(calc.rows.at(-1)!.levels.LGH)]],
  ] as [Picture, string[]][]) {
    const svg = renderToStaticMarkup(createElement(FieldArt, { kind, sample: true }))
    for (const value of values) assert.ok(svg.includes(value), kind + ' missing ' + value)
  }
  assert.equal(calc.rows[4].levels.LGH, 1.631)
  assert.equal(calc.misclose, 1)
})
test('the four illustrated methods agree with the levelling engine before and after a plate move', () => {
  const job = example('survey') as Survey
  job.opening = '2.5510'
  const plate = row({ is: '1.5660', mark: '2.000', name: 'Plate' })
  job.rows = [
    row({ role: 'start', type: 'BM', name: 'BM1', bs: '1.000' }),
    plate,
    row({ type: 'WL', method: 'surface', is: '1.875' }),
    row({ type: 'WL', method: 'staff', is: '2.000', water: '0.125' }),
    row({ type: 'WL', method: 'gauge', ref: plate.id, water: '1.691' }),
    row({ type: 'WL', method: 'tape', ref: plate.id, water: '0.309' }),
    row({ role: 'close', type: 'BM', name: 'BM1', fs: '1.000' }),
  ]
  for (const move of ['', '15']) {
    plate.adjustment = move
    const result = reduceSurvey(job)
    assert.equal(result.misclose, 0)
    for (let i = 2; i <= 5; i++) {
      const sample = job.rows[i],
        rl = result.rows[i].levels
      const fig = renderToStaticMarkup(createElement(WaterExample, { method: sample.method }))
      for (const v of [sample.water, sample.is, fmt(rl.LGH) + 'mLGH'].filter(Boolean))
        assert.ok(fig.includes(v), sample.method + ' missing ' + v)
      assert.equal(rl.LGH, 1.676)
      assert.equal(rl.AHD, 73.676)
    }
  }
})
test('field guide uses local terms and identifies the boundaries of browser storage', () => {
  const copy = guide()
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
  for (const key of [
    'backsight',
    'foresight',
    'intermediate sight',
    'local gauge datum',
    'Australian Height Datum',
    'staff foot',
    'misclose',
    'Clearing browser data',
    'speech service',
  ])
    assert.ok(copy.includes(key), key)
  assert.doesNotMatch(copy, /\b(?:gage|leveling|gaging|levelling rod|staff shoe)\b/i)
})
