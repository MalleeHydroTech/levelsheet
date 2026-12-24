import { example } from '../src/data'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream, PageSizes } from 'pdf-lib'
import type { Job, Row, Survey, PegTest } from '../src/model'
import { makePDF } from '../src/report'

const base = {
  id: 'report-test',
  created: '',
  modified: '',
  date: '2026-12-13',
  station: '000481',
  site: 'Riverbend at the old pump station',
  observer: 'Renée Wallace',
  zone: 'AEDT',
  organisation: 'Riverbend Water',
  logo: '',
  instrument: 'Sokkia SDL50',
  serial: '067480',
  done: true,
  policy: {
    rule: 'workbook' as const,
    fixed: '3',
    base: '1',
    rate: '1',
    per: '20',
    minimum: '40',
    months: '3',
    plateLimit: '5',
  },
}

function point(id: string, name: string, patch: Partial<Row>): Row {
  return {
    id,
    name,
    role: 'intermediate',
    type: 'OTH',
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

function survey(): Survey {
  return {
    ...base,
    kind: 'survey',
    datum: 'AHD',
    opening: '72.0000',
    zero: '70.0000',
    tieId: '',
    tieDatum: 'LGH',
    tieValue: '',
    tieNote: '',
    logger: '1.527',
    loggerTime: '09:47',
    loggerDatum: 'LGH',
    notes: 'Flow steady. Both plates secured.\nNext visit, check the lower plate bolts.',
    rows: [
      point('a', 'BM 4', {
        role: 'start',
        type: 'BM',
        verified: true,
        bs: '1.2500',
        time: '09:10',
        description: 'Pin in the concrete apron.',
      }),
      point('b', 'Top of 1-2 m SG', {
        type: 'SG',
        is: '1.2460',
        time: '09:18',
        mark: '2.000',
        low: '1',
        high: '2',
        adjustment: '-4',
        actionNote: 'Adjusted after closure.',
      }),
      point('c', 'Pump bay', {
        role: 'change',
        fs: '2.2500',
        bs: '2.0000',
        time: '09:28',
        description: 'South bolt head.',
      }),
      point('d', 'Intake', {
        type: 'CTR',
        is: '2.0365',
        offsetKind: 'estimated',
        offset: '50',
        device: 'Orifice',
        time: '09:36',
      }),
      point('e', 'River', { type: 'WL', ref: 'b', water: '1.530', method: 'gauge', time: '09:46' }),
      point('f', 'Water surface', {
        type: 'WL',
        water: '0.210',
        method: 'staff',
        is: '1.676',
        time: '09:47',
      }),
      point('g', 'BM 4', { role: 'close', type: 'BM', fs: '1.0010', time: '09:54' }),
    ],
  }
}

function peg(): PegTest {
  return {
    ...base,
    kind: 'test',
    mode: 'stadia',
    factor: '100',
    station: '',
    notes: 'Tripod on firm ground. Light easterly wind.',
    shots: [
      ['1.1200', '1.2450', '0.9950'],
      ['1.4300', '1.5550', '1.3050'],
      ['1.4000', '1.4250', '1.3750'],
      ['1.7121', '1.9371', '1.4871'],
    ].map(([reading, upper, lower]) => ({ reading, upper, lower, distance: '999' })),
  }
}

// Use the same relative, local-only fetch paths in node as in the installed app.
async function render(job: Job, name: string, cached = true) {
  const before = structuredClone(job)
  const fetch = globalThis.fetch
  const requests: string[] = []
  globalThis.fetch = async (input) => {
    const path = String(input)
    requests.push(path)
    if (!cached) throw new Error('offline')
    return new Response(await readFile(new URL('../public/' + path, import.meta.url)))
  }
  try {
    const bytes = await makePDF(job)
    assert.deepEqual(job, before)
    assert.ok(requests.every((url) => /^\.\/(art|fonts)\/[\w.-]+$/.test(url)))
    const pdf = await PDFDocument.load(bytes)
    assert.equal(pdf.getCreator(), 'LevelSheet')
    for (const page of pdf.getPages()) {
      assert.deepEqual([page.getWidth(), page.getHeight()], PageSizes.A4)
    }
    if (process.env.REPORT_PREVIEWS) {
      await mkdir(process.env.REPORT_PREVIEWS, { recursive: true })
      await writeFile(process.env.REPORT_PREVIEWS + '/' + name + '.pdf', bytes)
    }
    return { pdf, bytes, requests }
  } finally {
    globalThis.fetch = fetch
  }
}

// The built-in font path uses WinAnsi hex strings. Read the actual PDF commands.
function pageText(doc: PDFDocument, index: number) {
  const contents = doc.getPage(index).node.Contents() as PDFArray
  const stream = contents.lookup(0, PDFRawStream)
  const text = Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')
  return Array.from(text.matchAll(/<([\da-f]+)> Tj/gi), (m) =>
    Buffer.from(m[1], 'hex').toString('latin1'),
  ).join(' ')
}

test('ordinary field record is two A4 pages with local artwork, tabular fonts and original observations', async () => {
  const j = survey()
  const { pdf, bytes, requests } = await render(j, 'survey')
  assert.equal(pdf.getPageCount(), 2)
  assert.match(pdf.getTitle()!, /000481/)
  assert.ok(requests.includes('./art/level-report.png'))
  assert.ok(bytes.length > 30000 && bytes.length < 240000)
  const simple = (await render(j, 'uncached', false)).pdf
  const report = pageText(simple, 0)
  const sheet = pageText(simple, 1)
  assert.match(report, /Level run +Station 000481 +13\/12\/2026 +AEDT Riverbend at the old pump station/)
  assert.match(report, /local gauge datum.*Australian Height Datum/)
  assert.match(report, /RL \(mGD\) RL \(mAHD\)/)
  assert.match(report, /Mark and datum .*Verified/)
  assert.match(report, /No\. Type Point Time/)
  assert.match(report, /Graduation 2\.000 m/)
  assert.match(report, /WL River 09:46 1\.5340 71\.5340 Gauge reading 1\.530 m on row 2/)
  assert.doesNotMatch(report, /Gauge reading 1\.530mGD/)
  assert.match(sheet, /Survey policy/)
  assert.match(report, /Pass/)
  assert.match(report, /-1 mm/)
  assert.match(report, /2\.0040/)
  assert.match(report, /Lowered 4 mm/)
  assert.match(report, /Estimated RL after movement 2\.0000mGD, 72\.0000mAHD/)
  assert.match(report, /1\.5340/)
  assert.match(report, /09:47/)
  assert.match(report, /Logger minus survey -7 mm/)
  assert.match(sheet, /Field sheet/)
  assert.match(sheet, /BS .*IS .*FS .*Rise .*Fall .*RL .*Type Description/)
  assert.match(sheet, /2\.0000 2\.2500/)
  assert.match(sheet, /70\.9635/)
  assert.doesNotMatch(sheet.split('Water levels')[0], /1\.5340/)
  assert.match(sheet, /Gauge reading\. No staff sight\./)
  assert.match(sheet, /09:46 Staff gauge Row 2 RL 2\.0040 \+ \(1\.530 - 2\.000\) 1\.5340 71\.5340/)
  assert.match(sheet, /09:47 Waterline on staff Foot 1\.3240 \+ 0\.210 1\.5340 71\.5340/)
  assert.match(sheet, /Page 2 of 2/)
})

test('a closed loop retains the verification status of each reference mark and any unknown CTR', async () => {
  const j = survey()
  j.rows[0].verified = false
  j.rows[2].type = 'TBM'
  j.rows[2].verified = true
  j.rows[3].offsetKind = 'unknown'
  const { pdf } = await render(j, 'mark-status', false)
  const report = pageText(pdf, 0)
  assert.match(report, /Closure Pass/)
  assert.match(report, /Mark and datum .*Unverified/)
  assert.match(report, /Mark verified/)
  assert.match(report, /Unknown offset/)
  assert.doesNotMatch(report, /(?:Estimated|Measured) offset 50 mm/)
  assert.match(pageText(pdf, 1), /70\.9635/)
})

test('an embedded organisation logo replaces the sketch and a damaged image falls back', async () => {
  const j = peg()
  const png = await readFile(new URL('../public/art/level-report.png', import.meta.url))
  j.logo = 'data:image/png;base64,' + png.toString('base64')
  const report = await render(j, 'logo')
  assert.ok(!report.requests.some((r) => r.startsWith('./art/')))
  j.logo = 'data:image/png;base64,MA=='
  const fallback = await render(j, 'missing-logo')
  assert.ok(fallback.requests.includes('./art/level-report.png'))
})

test('feature sheet example reports one measured graduation and the calculated limits of a stack', async () => {
  for (const step of ['0.5', '1']) {
    const j = survey()
    Object.assign(j, { datum: 'LGH', opening: '2.000', zero: '', logger: '' })
    Object.assign(j.rows[1], {
      stacked: true,
      low: '0',
      high: '2',
      step,
      mark: '2.000',
      is: '1.265',
      adjustment: '',
      actionNote: '',
    })
    const report = pageText((await render(j, 'stack-' + step, false)).pdf, 0)
    assert.match(report, /Plate length (?:0\.5|1) m/)
    assert.match(report, /Calculated stack limits -0\.0150? to 1\.9850?mGD/)
  }
})

test('plate stack limits and logger comparisons use only connected datums and matching times', async () => {
  const j = survey()
  Object.assign(j.rows[1], { stacked: true, low: '0', high: '3', step: '1' })
  j.loggerTime = '11:37'
  const report = pageText((await render(j, 'stack', false)).pdf, 0)
  assert.match(report, /Calculated stack limits 70\.0040 to 73\.0040mAHD/)
  assert.doesNotMatch(report, /Logger minus survey/)
  j.loggerTime = '09:47'
  j.zero = ''
  const unconnected = pageText((await render(j, 'unconnected', false)).pdf, 0)
  assert.doesNotMatch(unconnected, /Logger minus survey/)
})

test('stadia report shows all original hairs and calculated distances, never stale direct distances', async () => {
  const j = peg()
  const { pdf } = await render(j, 'test')
  assert.equal(pdf.getPageCount(), 1)
  const report = pageText((await render(j, 'test-uncached', false)).pdf, 0)
  assert.match(report, /Fail/)
  assert.match(report, /1\.05 mm per 20 m/)
  assert.match(report, /1\.7121 1\.9371 1\.4871 45/)
  assert.doesNotMatch(report, /999/)
  j.mode = 'digital'
  j.shots.forEach((s, i) => {
    s.distance = ['25', '25', '5', '45'][i]
  })
  const digital = pageText((await render(j, 'digital', false)).pdf, 0)
  assert.match(digital, /1\.7121 45/)
  assert.doesNotMatch(digital, /1\.9371/)
})

test('a draft or unsupported datum connection cannot imply surveyed AHD', async () => {
  const j = survey()
  j.done = false
  j.datum = 'ASS'
  j.zero = ''
  j.rows = [j.rows[0]]
  j.rows[0].verified = false
  const r = pageText((await render(j, 'draft', false)).pdf, 0)
  assert.match(r, /Draft/)
  assert.match(r, /Incomplete/)
  assert.match(r, /mASS/)
  assert.match(r, /Mark and datum .*Assumed datum/)
  assert.doesNotMatch(r, /mAHD|Pass|NaN|undefined/)
})

test('wide notes, three datums, Unicode and long records paginate without dropping the last line', async () => {
  const j = survey()
  j.datum = 'ASS'
  j.tieId = 'a'
  j.tieValue = '2.0000'
  j.tieNote = 'Surveyed connection at Ōtaki'
  j.rows[1].description =
    'Gauge pin ' + 'x'.repeat(160) + '\n' + 'Detail line.\n'.repeat(92) + 'End of description.'
  j.notes = 'Note.\n'.repeat(75) + 'End of survey notes.'
  const { pdf, requests } = await render(j, 'long')
  assert.ok(requests.includes('./fonts/DejaVuSans.ttf'))
  assert.ok(pdf.getPageCount() > 4)
  const fallback = (await render(j, 'long-uncached', false)).pdf
  const pages = fallback
    .getPages()
    .map((_, i) => pageText(fallback, i))
    .join(' ')
  assert.equal(pages.match(/End of description\./g)?.length, 2)
  assert.equal(pages.match(/End of survey notes\./g)?.length, 1)
  assert.match(pages, /Totals/)
})

function waterCase(): Survey {
  const j = survey()
  Object.assign(j, {
    practice: true,
    site: 'Wattleglass Creek at Lantern Bend',
    station: '000901',
    date: '2026-12-21',
    observer: 'Example crew',
    organisation: '',
    instrument: 'Sokkia SDL50',
    serial: 'DEMO-001',
    zone: 'AEST',
    opening: '74.5510',
    zero: '72.000',
    logger: '',
    loggerTime: '',
    notes: 'Fictional observations for a field exercise.',
  })
  j.rows = [
    point('open', 'BM1', {
      type: 'BM',
      role: 'start',
      verified: true,
      bs: '1.0000',
      description: 'Top of the brass pin in the concrete apron at the upstream end of the shelter.',
    }),
    point('sg', 'Top of 1-2 m SG', {
      type: 'SG',
      mark: '2.000',
      is: '1.5510',
      low: '1',
      high: '2',
      description: 'Clamp on the 2 m graduation at the left bank.',
    }),
    point('bed', 'Water level', {
      type: 'WL',
      method: 'staff',
      is: '2.0000',
      water: '0.125',
      time: '10:42',
      description: 'Staff foot on a submerged rock beside the lower gauge.',
    }),
    point('change', 'Post cap', {
      type: 'TMP',
      role: 'change',
      fs: '1.3430',
      bs: '1.2340',
      description: 'Upstream corner of the post cap above the gauge.',
    }),
    point('ctr', 'Orifice', {
      type: 'CTR',
      is: '2.2180',
      offsetKind: 'measured',
      offset: '30',
      description: 'Top of the housing at the downstream face of the post.',
    }),
    point('close', 'BM1', { type: 'BM', role: 'close', fs: '0.8920' }),
  ]
  return j
}

test('waterline is added once, keeping the observed shoe RL and the datum on each page', async () => {
  const j = waterCase()
  const { pdf } = await render(j, 'operator')
  assert.equal(pdf.getPageCount(), 2)
  const simple = (await render(j, 'operator-plain', false)).pdf
  assert.match(pageText(simple, 0), /WL Water level 10:42 1\.6760 73\.6760/)
  const sheet = pageText(simple, 1)
  assert.match(sheet, /2\.0000 .*1\.5510 73\.5510 WL/)
  assert.match(sheet, /Waterline on staff Foot 1\.5510 \+ 0\.125 1\.6760 73\.6760/)
  assert.match(sheet, /Practice/)
  assert.match(sheet, /Misclose -0\.0010 m -0\.0010 m -1 mm/)
  j.rows[2].water = '0.000'
  const zero = (await render(j, 'zero', false)).pdf
  assert.match(pageText(zero, 1), /Foot 1\.5510 \+ 0\.000 1\.5510 73\.5510/)
  j.rows[2].water = ''
  const missing = (await render(j, 'missing', false)).pdf
  assert.match(pageText(missing, 0), /Closure Pass/)
  assert.match(pageText(missing, 0), /Waterline missing/)
  assert.doesNotMatch(pageText(missing, 0), /Water level 10:42 1\.5510/)
  assert.match(pageText(missing, 1), /Waterline on staff Insufficient data/)
})

test('survey with no gauge zero keeps AHD only, including a tape drop from the observed contact', async () => {
  const j = waterCase()
  j.zero = ''
  Object.assign(j.rows[2], { method: 'tape', is: '', water: '0.324', ref: 'sg' })
  const sample = (await render(j, 'tape', false)).pdf
  const text = pageText(sample, 0) + pageText(sample, 1)
  assert.doesNotMatch(text, /mGD|local gauge datum|Gauge zero/)
  assert.match(text, /Check the plate against a surveyed RL on gauge datum/)
  assert.match(text, /Tape drop Row 2 contact 74\.0000 - 0\.324 73\.6760/)
  j.datum = 'LGH'
  j.opening = '2.5510'
  const lgh = (await render(j, 'local-only', false)).pdf
  assert.match(pageText(lgh, 0), /local gauge datum/)
  assert.doesNotMatch(pageText(lgh, 0) + pageText(lgh, 1), /AHD|Australian Height Datum/)
})

test('a staff foot at the water surface needs only a sight and has no added waterline', async () => {
  const j = waterCase()
  Object.assign(j.rows[2], {
    method: 'surface',
    water: '',
    is: '1.8750',
    description: 'Staff foot at the water surface by the gauge.',
  })
  const { pdf } = await render(j, 'direct')
  assert.equal(pdf.getPageCount(), 2)
  const simple = (await render(j, 'direct-plain', false)).pdf
  const text = pageText(simple, 0) + pageText(simple, 1)
  assert.match(text, /10:42 1\.6760 73\.6760/)
  assert.match(text, /Direct sight Foot 1\.6760 at water surface 1\.6760 73\.6760/)
  assert.doesNotMatch(text, /Waterline on staff|0\.125|Insufficient data/)
  j.rows[2].water = '0.125'
  const stale = (await render(j, 'direct-stale', false)).pdf
  assert.match(pageText(stale, 0), /Incomplete water observation in row 3/)
  assert.match(pageText(stale, 1), /Direct sight Insufficient data/)
  assert.doesNotMatch(pageText(stale, 0), /1\.8010/)
})

test('inconsistent reference data withholds the derived datum even if closure passes', async () => {
  const j = waterCase()
  Object.assign(j, {
    tieId: 'open',
    tieDatum: 'LGH',
    tieValue: '3.5510',
    tieNote: 'Fictional conflicting record',
  })
  const { pdf } = await render(j, 'conflict', false)
  const text = pageText(pdf, 0) + pageText(pdf, 1)
  assert.match(text, /The datum tie conflicts with gauge zero/)
  assert.doesNotMatch(text, /RL \(mGD\)|Calculation \(mGD\)|1\.6760/)
  assert.match(text, /Calculation \(mAHD\)/)
  assert.match(text, /Foot 73\.5510 \+ 0\.125 73\.6760/)
})

test('long station names and notes survive page breaks and keep the full field sheet', async () => {
  const j = waterCase()
  j.site =
    'Wattleglass Creek at Lantern Bend downstream of the west access gate on the former pumping station service road near the old timber footbridge at Lower Barrage Road'
  j.organisation = 'Fictional Catchment Management Authority'
  j.rows.splice(
    4,
    0,
    ...Array.from({ length: 24 }, (_, i) =>
      point('extra' + i, 'Survey mark ' + (i + 1), {
        type: 'TBM',
        is: '1.4310',
        verified: true,
        description:
          'Top of the outer bolt on the south-east side of the ' +
          (i + 1) +
          ' m marker post downstream of the gate.',
      }),
    ),
  )
  const { pdf } = await render(j, 'long-station')
  assert.ok(pdf.getPageCount() >= 4)
  const fallback = (await render(j, 'long-station-plain', false)).pdf
  const text = fallback
    .getPages()
    .map((_, i) => pageText(fallback, i))
    .join(' ')
  assert.equal(text.match(/Lower Barrage Road/g)?.length, 2)
  assert.equal(text.match(/24 m marker post/g)?.length, 2)
  assert.match(text, /Waterline on staff Foot 1\.5510 \+ 0\.125/)
  assert.match(text, /Continued/)
})

test('review and printed record keep one action, the offset basis and the original water sight', async () => {
  const j = example('survey') as Survey
  const page = async (label: string) => {
    const { pdf } = await render(j, label, false)
    assert.equal(pdf.getPageCount(), 2)
    return [pageText(pdf, 0), pageText(pdf, 1)]
  }
  const [adjusted, original] = await page('adjusted')
  assert.match(adjusted, /Raised 15 mm/)
  assert.match(adjusted, /Plate adjusted after closure/)
  assert.match(adjusted, /2\.563 m/)
  assert.match(original, /2\.940/)
  assert.match(original, /2\.577/)
  assert.doesNotMatch(adjusted, /No adjustment made|No action recorded/)
  j.rows[1].adjustment = ''
  j.rows[1].actionNote = ''
  const [pending] = await page('review')
  assert.match(pending, /No action recorded for row 2\./)
  assert.doesNotMatch(pending, /No action recorded for rows/)
  j.rows[1].leftInPlace = true
  j.rows[1].actionNote = 'The lower clamp has seized.'
  const [results, readings] = await page('reviewed')
  assert.match(results, /15 mm low. No adjustment made. The lower clamp has seized./)
  assert.doesNotMatch(results, /No action recorded|Estimated RL after movement|Raised|Lowered|mLGH/)
  assert.match(results, /Staff contact 0.643mGD. Estimated offset 40 mm below contact/)
  assert.match(results, /1.631 73.631/)
  assert.match(results, /0.603 72.603/)
  assert.match(readings, /1.551 73.551/)
  assert.match(readings, /0.643 72.643/)
  j.openingCheck = 'BM1 has been withdrawn. Do not use this mark.'
  const [withdrawal] = await page('withdrawn')
  assert.match(withdrawal, /Check register/)
  assert.match(withdrawal, /BM1 has been withdrawn/)
  assert.match(withdrawal, /Pass.*\+1 mm/)
})
