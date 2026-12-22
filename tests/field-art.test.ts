import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import { example } from '../src/data'
import { lesson, workedStep } from '../src/walkthrough'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { FieldArt, figures, type Picture } from '../src/Illustrations'

const drawing = (kind: Picture) => renderToStaticMarkup(createElement(FieldArt, { kind }))

test('all field diagrams use local drawings and keep the home landscape out of instructions', () => {
  const kinds = Object.keys(figures) as Picture[]
  assert.equal(kinds.length, 20)
  const images = new Set<string>()
  for (const kind of kinds) {
    const svg = drawing(kind)
    assert.doesNotMatch(svg, /landscape|mallee[.-]|hero[.-]|<foreignObject/i)
    for (const [, src] of svg.matchAll(/<image [^>]*?href="([^"]+)"/g)) {
      assert.match(src, /^\.\/art\/(?:field-[a-z0-9]+|mounted)\.png$/)
      images.add(src)
    }
  }
  for (const src of images) {
    const png = readFileSync(new URL('../public/' + src.slice(2), import.meta.url))
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', src)
    assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0, src)
  }
})

test('plate checks share a folded ear, separate from the change on the post cap and the two-peg test', () => {
  for (const kind of ['plate', 'repeat'] as const) {
    const svg = drawing(kind)
    assert.match(svg, /field-ear\.png/)
    assert.match(svg, /field-detail\.png/)
    assert.doesNotMatch(svg, /field-cap\.png|clamp/i)
  }
  const change = drawing('change')
  assert.match(change, /field-cap\.png/)
  assert.match(change, /field-post\.png/)
  assert.doesNotMatch(change, /field-ear|mounted\.png|peg A/i)
  const pegs = drawing('pegs')
  assert.equal(pegs.match(/mounted\.png/g)?.length, 2)
  assert.doesNotMatch(pegs, /post cap|field-cap|field-post/i)
})

test('the control and the submerged outlet have distinct geometry and descriptions', () => {
  const ctf = drawing('ctf')
  assert.match(ctf, /field-sill\.png/)
  assert.match(ctf, /field-control\.png/)
  assert.match(ctf, /Across the sill/)
  assert.match(ctf, /Along the channel/)
  const ctr = drawing('ctr')
  assert.match(ctr, /field-bu07\.png/)
  assert.match(ctr, /Estimated drop/)
  assert.match(ctr, /Outlet centre/)
  assert.doesNotMatch(ctr, /field-control/)
})

// draw-field.mjs writes the graphite renders as unfiltered RGBA with a single IDAT.
function pixels(name: string) {
  const png = readFileSync(new URL('../public/art/field-' + name + '.png', import.meta.url))
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20)
  const data = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)))
  const stride = 1 + 4 * width
  assert.equal(data.length, height * stride)
  for (let y = 0; y < height; y++) assert.equal(data[y * stride], 0)
  return { width, height, data, pixel: (x: number, y: number) => data[y * stride + 1 + 4 * x] }
}

test('the 1 m gauge plate has 100 mm clear at each end and retains its proportions on screen', () => {
  const { width, height, pixel } = pixels('post')
  assert.deepEqual([width, height], [140, 1200])
  for (let y = 105; y < 1100; y += 100) {
    assert.ok(pixel(70, y) < 65, 'dark graduation at ' + y)
    assert.ok(pixel(70, y + 15) > 130, 'white enamel below ' + y)
  }
  for (const y of [50, 1150]) assert.ok(pixel(70, y) > 65)
  const post = drawing('change').match(/<image [^>]*field-post\.png[^>]*>/)?.[0] || ''
  assert.match(post, /preserveAspectRatio="xMidYMin meet"/)
  const size = (key: string) => Number(post.match(new RegExp(key + '="([0-9.]+)"'))?.[1])
  assert.ok(Math.abs(size('width') / size('height') - width / height) < 1e-6)
})

test('the fold close-up uses the metal and its shadow without a colour overlay', () => {
  const { width, height, data } = pixels('detail')
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * (1 + width * 4) + 1 + x * 4
      if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) assert.fail('colour in detail')
    }
})

test('each walkthrough step pairs a different figure with the current practice reading and result', () => {
  const full = example('survey')
  assert.ok(full.kind === 'survey')
  const original = structuredClone(full)
  const steps = lesson.map((item) => workedStep(full, item))
  assert.equal(new Set(lesson.map((step) => step.kind)).size, 8)
  assert.deepEqual(
    steps.map((step) => step.reading),
    ['1.425 m', '2.940 m', '2.100 m', '1.738 m', '2.577 m', '3.012 m', '3.920 m', '1.062 m'],
  )
  assert.deepEqual(
    steps.map((step) => step.value),
    ['4.925mLGH', '1.985mLGH', '2.825mLGH', '4.563mLGH', '1.986mLGH', '1.631mLGH', '0.603mLGH', '+1 mm'],
  )
  assert.equal(steps[2].rows[2].bs, '')
  assert.equal(steps[2].rows[2].id, steps[3].rows[2].id)
  assert.equal(steps[3].rows[2].bs, '1.738')
  for (const i of [0, 2, 3, 5, 7]) {
    const svg = renderToStaticMarkup(createElement(FieldArt, { kind: lesson[i].kind, sample: true }))
    assert.ok(svg.includes(steps[i].reading))
    if (i === 5) {
      assert.ok(svg.includes('0.080 m'))
      assert.ok(svg.includes('Foot 1.551mLGH'))
      assert.equal(steps[i].s.rows.at(-1)?.contact.LGH, 1.551)
    }
  }
  assert.doesNotMatch(drawing('foresight'), /1\.738/)
  assert.deepEqual(original, full)
})
