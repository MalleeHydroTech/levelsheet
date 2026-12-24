import { version } from '../package.json'
import { datumLabel, gaugeName, markStatus, plateDifference, plateReview } from './presentation'
import { rowName, when } from './data'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PageSizes, StandardFonts, grayscale, rgb } from 'pdf-lib'
import type { Color, PDFFont, PDFImage, PDFPage } from 'pdf-lib'
import { decimal, reduceSurvey, reduceTest, usesReference } from './engine'
import type { Datum, Job, PegTest, ResultRow, Row, Survey, Val, Verdict } from './model'

const [width, height] = PageSizes.A4
const left = 37,
  right = width - left,
  bottom = height - 56,
  measure = right - left
const ink = rgb(0.069, 0.113, 0.141),
  graphite = rgb(0.238, 0.297, 0.33),
  light = grayscale(0.8),
  sun = rgb(1, 0.72, 0.24),
  paper = rgb(0.94, 0.956, 0.958),
  water = rgb(0.925, 0.961, 0.975),
  change = rgb(1, 0.973, 0.921)
const status = {
  pass: ['Pass', rgb(0.05, 0.37, 0.25)],
  fail: ['Fail', rgb(0.69, 0.15, 0.09)],
  incomplete: ['Incomplete', graphite],
} as const

async function asset(path: string) {
  const response = await fetch('./' + path)
  if (!response.ok) throw new Error('Missing report asset')
  return response.arrayBuffer()
}

async function fonts(doc: PDFDocument, job: Job) {
  doc.registerFontkit(fontkit)
  async function face(file: string, fallback: StandardFonts) {
    try {
      return await doc.embedFont(await asset('fonts/' + file), {
        subset: true,
        features: { liga: false, tnum: true },
      })
    } catch {
      // A partial offline cache must not prevent the operator saving the record.
      return doc.embedFont(fallback)
    }
  }
  const [regular, bold] = await Promise.all([
    face('Inter-Regular.woff', StandardFonts.Helvetica),
    face('Inter-Semibold.woff', StandardFonts.HelveticaBold),
  ])
  const supported = new Set(regular.getCharacterSet())
  const unsupported = (ch: string) => !supported.has(ch.codePointAt(0)!)
  const source = JSON.stringify({ ...job, logo: '' })
  const extra = Array.from(source).some(unsupported)
    ? await face('DejaVuSans.ttf', StandardFonts.Helvetica)
    : regular
  const extended = new Set(extra.getCharacterSet())
  return (text: string, strong: boolean) => {
    const chars = Array.from(text.normalize('NFC').replace(/[\u2013\u2014]/g, '-'))
    const wide = chars.some(unsupported)
    const font = wide ? extra : strong ? bold : regular
    // Make an unsupported code point recoverable instead of printing a missing-glyph box.
    const str = wide
      ? chars
          .map((c) => {
            const cp = c.codePointAt(0)!
            return extended.has(cp) ? c : '[U+' + cp.toString(16).toUpperCase().padStart(4, '0') + ']'
          })
          .join('')
      : chars.join('')
    return { font, str }
  }
}

async function brand(doc: PDFDocument, logo: string) {
  if (logo) {
    try {
      if (/^data:image\/jpe?g[;,]/i.test(logo)) return await doc.embedJpg(logo)
      if (/^data:image\/png[;,]/i.test(logo)) return await doc.embedPng(logo)
    } catch {
      /* A damaged logo can still use the instrument sketch. */
    }
  }
  for (const path of ['art/level-report.png', 'art/level.png']) {
    try {
      return await doc.embedPng(await asset(path))
    } catch {
      /* Optional artwork. */
    }
  }
}

type Face = Awaited<ReturnType<typeof fonts>>
type Align = 'left' | 'centre' | 'right'
type Line = { str: string; font: PDFFont; size: number; colour: Color }
type Column = [label: string, points: number, align?: Align]
type Field = [label: string, text: string, weight?: number]
type Cell = string | { main: string; detail?: string }
type TableLayout = {
  total?: Cell[]
  size?: number
  caption?: string
  shades?: (Color | undefined)[]
  keepAfter?: number
}

/** Coordinates in this class are points from the top left of the sheet. */
class Paper {
  private page!: PDFPage
  private title = ''
  private y = 0
  private readonly date: string
  private readonly context: string
  compactStation = false

  constructor(
    private doc: PDFDocument,
    private face: Face,
    private image: PDFImage | undefined,
    private job: Job,
  ) {
    this.date = when(job.date)
    this.context =
      (job.kind === 'survey'
        ? job.station && 'Station ' + job.station
        : job.serial && 'Serial ' + job.serial) || job.site
  }

  private text(value: string, size: number, strong = false, colour: Color = ink): Line {
    return { ...this.face(value, strong), size, colour }
  }

  private draw(line: Line, x: number, y: number, align: Align = 'left') {
    const { str, font, size, colour } = line
    if (!str) return
    const length = font.widthOfTextAtSize(str, size)
    const offset = align === 'centre' ? length / 2 : align === 'right' ? length : 0
    this.page.drawText(str, { x: x - offset, y: height - y, size, font, color: colour })
  }

  private rule(colour: Color = light, thickness = 0.4) {
    const y = height - this.y
    this.page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness, color: colour })
  }

  private band(x: number, top: number, w: number, h: number, color: Color) {
    this.page.drawRectangle({ x, y: height - top - h, width: w, height: h, color })
  }

  // Preserve field note line breaks and split long identifiers without inserting hyphens.
  private wrap(value: string, max: number, size = 9.4, strong = false, colour = ink): Line[] {
    if (!value) return []
    return value
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, '    ')
      .split('\n')
      .flatMap((paragraph) => {
        const line = this.text(paragraph, size, strong, colour)
        const fits = (s: string) => line.font.widthOfTextAtSize(s, size) <= max
        if (fits(line.str)) return [line]
        const lines: Line[] = []
        let buf = ''
        for (let word of line.str.split(/ +/)) {
          if (buf && !fits(buf + ' ' + word)) {
            lines.push({ ...line, str: buf })
            buf = ''
          }
          if (!fits(word)) {
            for (const char of word) {
              if (!fits(buf + char)) {
                lines.push({ ...line, str: buf })
                buf = ''
              }
              buf += char
            }
          } else buf = buf ? buf + ' ' + word : word
        }
        return [...lines, { ...line, str: buf }]
      })
  }

  start(title = this.title, continued = '') {
    this.title = title
    this.page = this.doc.addPage(PageSizes.A4)
    this.y = continued ? 58 : 96
    if (continued) {
      this.draw(this.text(title, 14, true), left, 43)
      this.draw(this.text(continued, 9, false, graphite), right, 43, 'right')
    } else {
      const job = this.job
      const tags = [job.practice && 'Practice', !job.done && 'Draft', this.date].filter(Boolean).join('     ')
      const place =
        job.kind !== 'survey'
          ? ''
          : job.practice
            ? job.site.trim().replace(/ \(practice\)$/, '')
            : job.site.trim()
      const label = [title, job.station && 'Station ' + job.station, tags, job.zone]
        .filter(Boolean)
        .join('     ')
      const room = measure - (this.image ? 130 : 0)
      let heading = this.wrap(place, room, 21, true)
      if (heading.length > 1) heading = this.wrap(place, room, 18, true)
      // For a long station name, use the regular fields instead. No ellipses or clipping.
      const banner = this.text(label, 9.3, true, graphite)
      this.compactStation =
        !!place &&
        heading.length <= 2 &&
        !/[\r\n]/.test(label) &&
        banner.font.widthOfTextAtSize(banner.str, banner.size) <= room
      this.draw(this.compactStation ? banner : this.text(tags, 9.3, true, graphite), left, 42)
      if (this.compactStation) {
        heading.forEach((line, i) => this.draw(line, left, 71 + i * 22))
        if (heading.length > 1) this.y += 14
      } else this.draw(this.text(title, 24, true), left, 74)
      if (this.image) {
        const box = this.image.scaleToFit(116, 60)
        this.page.drawImage(this.image, {
          ...box,
          x: right - box.width,
          y: height - (this.y + 19 + box.height) / 2,
        })
      }
    }
    this.rule(ink, 0.8)
    this.band(left, this.y - 1.2, 32, 2.4, sun)
    this.y += 14
  }

  finish() {
    const pages = this.doc.getPages()
    const stamp = [
      this.date,
      this.job.kind === 'survey' && this.job.zone,
      this.job.practice && 'Practice',
      !this.job.done && 'Draft',
    ]
      .filter(Boolean)
      .join('     ')
    const ref = [this.context, stamp].filter(Boolean).join('     ')
    pages.forEach((page, i) => {
      this.page = page
      this.y = height - 45
      this.rule()
      this.draw(this.text('LevelSheet ' + version, 9, true), left, this.y + 17)
      const id = this.wrap(ref, measure - 150, 8.5, false, graphite)
      this.draw(
        id.length === 1 ? id[0] : this.text(stamp, 8.5, false, graphite),
        width / 2,
        this.y + 17,
        'centre',
      )
      this.draw(this.text(`Page ${i + 1} of ${pages.length}`, 8.5, true), right, this.y + 17, 'right')
    })
    return this.doc.save()
  }

  private space(points: number) {
    if (this.y + points > bottom) this.start(this.title, 'Continued')
  }

  // Keep ordinary rows intact. A very long note can flow through several pages.
  private block(
    count: number,
    leading: number,
    gap: number,
    render: (i: number, y: number) => void,
    next: (index: number) => void,
    header = 0,
  ) {
    const h = count * leading + gap
    if (this.y + h > bottom && (h <= bottom - 72 - header || this.y + leading * 2 + gap > bottom)) next(0)
    for (let i = 0; i < count; i++) {
      if (this.y + leading + gap > bottom) next(i)
      render(i, this.y)
      this.y += leading
    }
    this.y += gap
  }

  fields(...input: Field[]) {
    const fields = input.filter(([, value]) => value)
    if (!fields.length) return
    let x = left
    const sum = fields.reduce((n, [, , weight = 1]) => n + weight, 0)
    const cells = fields.map(([label, value, weight = 1]) => {
      const w = ((measure + 11) * weight) / sum
      const lines = [...this.wrap(label, w - 11, 8.2, true, graphite), ...this.wrap(value, w - 11, 10)]
      const cell = { label, lines, x }
      x += w
      return cell
    })
    this.block(
      Math.max(...cells.map((c) => c.lines.length)),
      13.7,
      9,
      (i, y) => {
        for (const cell of cells) if (cell.lines[i]) this.draw(cell.lines[i], cell.x, y + 9)
      },
      (i) => {
        const label = cells.find((c) => c.lines[i])?.label
        this.start(this.title, i && label ? label + ' continued' : 'Continued')
      },
    )
  }

  summary(title: string, verdict: Verdict, ...fields: Field[]) {
    const [word, colour] = status[verdict]
    const entries: Field[] = [[title, word, 1.08], ...fields.filter(([, value]) => value)]
    const total = entries.reduce((n, [, , weight = 1]) => n + weight, 0)
    let x = left + 11
    const cells = entries.map(([name, value, weight = 1], i) => {
      const span = ((measure - 12) * weight) / total
      const label = this.wrap(name, span - 10, 8.4, true, graphite)
      const main = this.wrap(value, span - 10, i ? 11.5 : 13, true, i ? ink : colour)
      const cell = { x, label, main }
      x += span
      return cell
    })
    const lines = Math.max(...cells.map((c) => c.label.length))
    const h = 24 + 10 * lines + 14 * Math.max(...cells.map((c) => c.main.length))
    this.space(h + 13)
    this.y += 1
    this.band(left, this.y, measure, h, paper)
    this.band(left, this.y, 2.3, h, colour)
    for (const c of cells) {
      c.label.forEach((line, i) => this.draw(line, c.x, this.y + 16 + i * 10))
      c.main.forEach((line, i) => this.draw(line, c.x, this.y + 23 + lines * 10 + i * 14))
    }
    this.y += h + 12
  }

  table(
    title: string,
    columns: Column[],
    rows: Cell[][],
    { total, size = 9.2, caption = '', shades = [], keepAfter = 0 }: TableLayout = {},
  ) {
    const gutter = 7
    const scale = measure / columns.reduce((n, [, w]) => n + w, 0)
    let x = left
    const cols = columns.map(([name, w, align = 'left']) => {
      const span = w * scale
      const room = span - gutter
      const labels = this.wrap(name, room, 8.2, true, ink)
      const col = { x, room, labels, align }
      x += span
      return col
    })
    const notes = this.wrap(caption, measure, 8.8, false, graphite)
    const head =
      Math.max(...cols.map((c) => c.labels.length)) * 10 + 10 + (title ? 28 : 0) + notes.length * 12
    const heading = () => {
      if (title) {
        this.draw(this.text(title, 14, true), left, this.y + 16)
        this.y += 28
      }
      notes.forEach((line, i) => this.draw(line, left, this.y + 4 + i * 12))
      this.y += notes.length * 12
      const lines = Math.max(...cols.map((c) => c.labels.length))
      this.band(left, this.y, measure, lines * 10 + 10, paper)
      for (const c of cols)
        c.labels.forEach((line, i) => {
          const offset = (lines - c.labels.length) * 5
          const centred = c.align !== 'left'
          this.draw(
            line,
            c.x + gutter / 2 + (centred ? c.room / 2 : 0),
            this.y + 13 + offset + 10 * i,
            centred ? 'centre' : 'left',
          )
        })
      this.y += lines * 10 + 10
      this.rule(graphite, 0.65)
    }
    const prepare = (row: Cell[], sum = false) => {
      const cells = cols.map(({ room }, i) => {
        const cell = row[i] ?? ''
        if (typeof cell === 'string') {
          if (cols[i].align === 'right' && cell) {
            const number = this.text(cell, size, sum || cols[i].labels.some((l) => l.str === '(mGD)'))
            const w = number.font.widthOfTextAtSize(number.str, size)
            if (w > room && w / room < 1.42) number.size *= room / w
            if (w / room < 1.42) return [number]
          }
          return this.wrap(cell, room, size, sum)
        }
        return [
          ...this.wrap(cell.main, room, size, true),
          ...this.wrap(cell.detail || '', room, size - 0.3, false, graphite),
        ]
      })
      return { cells, count: Math.max(1, ...cells.map((c) => c.length)), sum }
    }
    const prepared = rows.map((row) => prepare(row))
    if (total) prepared.push(prepare(total, true))
    if (!prepared.length) return
    // Centre each numeric column as a group and align the recorded decimal points.
    const anchors = cols.map(({ align, room }, j) => {
      if (align !== 'right') return 0
      let before = 0,
        after = 0
      for (const { cells } of prepared) {
        const n = cells[j][0]
        if (!n) continue
        const integer = n.str.split('.')[0]
        before = Math.max(before, n.font.widthOfTextAtSize(integer, n.size))
        after = Math.max(after, n.font.widthOfTextAtSize(n.str.slice(integer.length), n.size))
      }
      return (room + before - after) / 2
    })
    const rowGap = 12
    const rowHeight = (n: number) => (size + 3) * n + rowGap
    const firstHeight = rowHeight(prepared[0].count)
    this.space(head + (head + firstHeight <= bottom - 72 ? firstHeight : 55))
    heading()
    for (const [index, { cells, count, sum }] of prepared.entries()) {
      let firstLine = 0
      const next = (i: number) => {
        firstLine = i
        const no = columns[0][0] === 'No.' && cells[0][0]?.str
        this.start(this.title, i && no ? 'Row ' + no + ' continued' : 'Continued')
        heading()
      }
      // Keep the closing observations, sums and checks together whenever they fit.
      if (total && index >= rows.length - 2 && !sum && index > 0) {
        const tail = prepared.slice(index).reduce((h, row) => h + rowHeight(row.count), keepAfter)
        if (this.y + tail > bottom && tail + head <= bottom - 72) next(0)
      }
      this.block(
        count,
        size + 3,
        rowGap,
        (i, y) => {
          const colour = sum ? paper : shades[index]
          // Paint once, behind all lines of this row on the current page. A
          // later strip must never cover descenders in the previous line.
          if (colour && i === firstLine) {
            const fits = Math.floor((bottom - y - rowGap) / (size + 3))
            this.band(left, y, measure, rowHeight(Math.min(count - i, fits)), colour)
          }
          cols.forEach(({ x, room, align }, j) => {
            const line = cells[j][i]
            if (!line) return
            let offset = align === 'centre' ? room / 2 : 0
            if (align === 'right') {
              const tail = line.str.slice(line.str.split('.')[0].length)
              offset = Math.min(
                room,
                Math.max(
                  line.font.widthOfTextAtSize(line.str, line.size),
                  anchors[j] + line.font.widthOfTextAtSize(tail, line.size),
                ),
              )
            }
            this.draw(line, x + gutter / 2 + offset, y + size + 5.5, align)
          })
        },
        next,
        head,
      )
      this.rule(sum ? graphite : light, sum ? 0.7 : 0.32)
    }
    this.y += 15
  }
}

const valid = (n: Val): n is number => n !== null && Number.isFinite(n)
const fixed = (n: Val, places = 3) => (valid(n) ? n.toFixed(places) : '')
const compact = (n: Val, places = 4) => (valid(n) ? String(Number(n.toFixed(places))) : '')
const signed = (n: Val, places = 4) =>
  valid(n) ? (Number(compact(n, places)) > 0 ? '+' : '') + compact(n, places) : ''
const mm = (n: Val) => (valid(n) ? signed(n) + ' mm' : '')
// Retain entered decimal places. House style uses at least one place for a displayed RL.
const level = (v: string, datum: string) =>
  v ? (/^[+-]?\d+$/.test(v) ? v + '.0' : v) + 'm' + datumLabel(datum) : ''
const join = (...parts: string[]) => parts.filter(Boolean).join('. ')

function metadata(p: Paper, j: Job) {
  if (!p.compactStation)
    p.fields(
      ['Station number', j.station],
      [j.kind === 'survey' ? 'Station name' : 'Location', j.site, 2],
      ['Time zone', j.kind === 'survey' ? j.zone : ''],
    )
  p.fields(
    ['Observer', j.observer, j.organisation ? 1 : 2],
    ['Organisation', j.organisation],
    ['Instrument', j.instrument],
    ['Serial number', j.serial],
  )
}

function pointDetails(j: Survey, r: Row, result: ResultRow, places: number) {
  const source = (id: string) => {
    const i = j.rows.findIndex((s) => s.id === id)
    return i === -1 ? 'unknown reference' : 'row ' + (i + 1)
  }
  const parts: string[] = []
  if (r.role !== 'start' && r.role !== 'close' && ['BM', 'TBM', 'SSM', 'PSM'].includes(r.type))
    parts.push(r.verified ? 'Mark verified' : 'Mark unverified')
  if (r.type === 'SG') {
    const range = r.low && r.high ? r.low + ' to ' + r.high + ' m' : ''
    if (range && (r.stacked || r.name.trim() || !gaugeName(r)))
      parts.push((r.stacked ? 'Stacked plates ' : 'Plate ') + range)
    if (r.stacked && r.step) parts.push('Plate length ' + r.step + ' m')
    if (r.mark) parts.push('Graduation ' + r.mark + ' m')
    if (valid(result.error)) parts.push(plateDifference(result.error))
    if (r.leftInPlace) parts.push('No adjustment made.')
    if (r.stacked) {
      const low = decimal(r.low),
        high = decimal(r.high),
        step = decimal(r.step)
      const mark = decimal(r.mark),
        rl = result.levels[j.datum]
      if (
        valid(low) &&
        valid(high) &&
        high > low &&
        valid(step) &&
        step > 0 &&
        valid(rl) &&
        valid(mark) &&
        mark >= low &&
        mark <= high &&
        Math.abs((high - low) / step - Math.round((high - low) / step)) <= 1e-8
      ) {
        parts.push(
          'Calculated stack limits ' +
            fixed(rl + low - mark, places) +
            ' to ' +
            level(fixed(rl + high - mark, places), j.datum),
        )
      }
    }
    if (r.adjustment.trim()) {
      const movement = decimal(r.adjustment)
      if (valid(movement)) {
        parts.push(
          movement === 0
            ? 'No movement'
            : (movement > 0 ? 'Raised ' : 'Lowered ') + r.adjustment.trim().replace(/^[+-]/, '') + ' mm',
        )
        // Physical movement never changes the observed RL or the closure calculation.
        if (movement) {
          const datums: Datum[] = ['LGH', 'AHD', 'ASS']
          const estimates = datums
            .map((d) => {
              const before = result.levels[d]
              return valid(before) ? level(fixed(before + movement / 1000, places), d) : ''
            })
            .filter(Boolean)
          if (estimates.length) parts.push('Estimated RL after movement ' + estimates.join(', '))
        }
      } else parts.push('Movement ' + r.adjustment + ' mm')
    }
  }
  if (r.type === 'WL') {
    if (!r.time) parts.push('Time missing')
    if (r.method === 'surface') parts.push('Staff foot at water surface')
    if (r.method === 'staff')
      parts.push(r.water.trim() ? 'Waterline on staff ' + r.water + ' m' : 'Waterline missing')
    if (r.method === 'gauge' && r.water) parts.push('Gauge reading ' + r.water + ' m on ' + source(r.ref))
    if (r.method === 'tape')
      parts.push('Tape drop ' + (r.water ? r.water + ' m ' : '') + 'from staff contact at ' + source(r.ref))
    const logger = decimal(j.logger),
      rl = result.levels[j.loggerDatum]
    if (r.time && r.time === j.loggerTime && valid(logger) && valid(rl)) {
      parts.push('Logger minus survey ' + mm((logger - rl) * 1000))
    }
  }
  if (r.type === 'CTR') {
    if (r.device) parts.push(r.device)
    const contact = result.contact[j.datum]
    if (r.offsetKind !== 'direct' && valid(contact))
      parts.push('Staff contact ' + level(fixed(contact, places), j.datum))
    if (r.offsetKind === 'unknown') parts.push('Unknown offset. Only the staff contact RL is available')
    else if (r.offsetKind === 'direct') parts.push('Sensing point at staff contact')
    else if (r.offset) {
      const offset = decimal(r.offset)
      const kind = r.offsetKind === 'estimated' ? 'Estimated' : 'Measured'
      parts.push(
        kind +
          ' offset ' +
          (valid(offset)
            ? r.offset.trim().replace(/^[+-]/, '') +
              ' mm ' +
              (offset < 0 ? 'above' : offset === 0 ? 'at' : 'below') +
              ' contact'
            : r.offset + ' mm'),
      )
    }
  }
  if (r.repeat)
    parts.push(
      'Repeat of ' + source(r.repeat) + (valid(result.repeatDiff) ? ', change ' + mm(result.repeatDiff) : ''),
    )
  const warnings = result.warnings.filter(
    (w) =>
      w !== 'Plate outside the survey policy limit.' &&
      !(w === 'CTR offset unknown. Only the contact level is available.' && r.offsetKind === 'unknown'),
  )
  return [join(...parts), r.actionNote, ...warnings].filter(Boolean).join('\n')
}

function surveyReport(p: Paper, j: Survey) {
  const result = reduceSurvey(j)
  const { rows, allowance, misclose, verdict, changes } = result
  const datums = (['LGH', 'AHD', 'ASS'] as const).filter((d) => result.datums.includes(d))
  const legend = datums
    .map(
      (d) =>
        ({
          LGH: 'GD is the local gauge datum.',
          AHD: 'AHD is the Australian Height Datum.',
          ASS: 'ASS is an assumed datum.',
        })[d],
    )
    .join(' ')
  const shades = j.rows.map((r) => (r.type === 'WL' ? water : r.role === 'change' ? change : undefined))
  const start = j.rows.find((s) => s.role === 'start')
  const reference = j.openingCheck ? 'Check register' : start ? markStatus(j) : 'Unknown'
  const readings = [
    j.opening,
    j.tieValue,
    j.zero,
    ...j.rows.flatMap((r) => [r.bs, r.is, r.fs, r.water, r.mark, r.low, r.high]),
  ]
  const places =
    readings.some((v) => /\.\d{4}/.test(v)) ||
    j.rows.some((r) => /\.\d/.test(r.offset) || /\.\d/.test(r.adjustment))
      ? 4
      : 3
  const fmt = (v: Val) => fixed(v, places)
  p.start('Level run')
  metadata(p, j)
  p.fields(
    ['Reference mark', start ? start.name + ' (' + start.type + ')' : 'Unknown'],
    ['Mark and datum', reference],
    ['Opening RL', level(j.opening, j.datum)],
    ['Gauge zero', decimal(j.zero) !== null ? level(j.zero, 'AHD') : ''],
  )
  if (j.tieId || j.tieValue || j.tieNote)
    p.fields(
      [
        'Connection point',
        j.rows.some((r) => r.id === j.tieId) ? rowName(j.rows.find((r) => r.id === j.tieId)!) : 'Unknown',
      ],
      ['Assigned RL', level(j.tieValue, j.tieDatum)],
      ['Source of connection', j.tieNote, 2],
    )
  p.summary(
    'Closure',
    verdict,
    ['Misclose', mm(misclose) || 'Not available'],
    ['Limit', valid(allowance) ? compact(allowance) + ' mm' : 'Unknown'],
    ['Change points', String(changes)],
    [
      'Closing RL',
      level(fmt(rows[j.rows.findIndex((r) => r.role === 'close')]?.contact[j.datum] ?? null), j.datum),
      1.4,
    ],
  )
  const incompleteWater = j.rows.flatMap((r, i) =>
    r.type === 'WL' && (rows[i].levels[j.datum] === null || !r.time) ? [i + 1] : [],
  )
  const checks = [...result.warnings]
  if (j.openingCheck)
    checks.unshift(
      j.openingCheck + (start?.verified && j.datum !== 'ASS' ? ' The operator marked it as verified.' : ''),
    )
  const pending = plateReview(j, result).flatMap((v, i) => (v.pending ? [i + 1] : []))
  if (pending.length)
    checks.push(
      'Plate outside policy limit. No action recorded for ' +
        (pending.length > 1 ? 'rows ' : 'row ') +
        pending.join(', ') +
        '.',
    )
  if (verdict === 'fail') checks.push('Repeat the survey before moving a plate.')
  if (incompleteWater.length)
    checks.push(
      'Incomplete water observation' +
        (incompleteWater.length > 1 ? 's in rows ' : ' in row ') +
        incompleteWater.join(', ') +
        '.',
    )
  p.fields(['Checks', checks.join('\n')])
  const rlCols: Column[] = datums.map((d) => ['RL\n(m' + datumLabel(d) + ')', 59, 'right'])
  if (rows.length) {
    const hasTime = j.rows.some((r) => r.time)
    const times: Column[] = hasTime ? [['Time', 39, 'centre']] : []
    const detailWidth = measure - 25 - (hasTime ? 39 : 0) - 59 * datums.length
    p.table(
      'Survey results',
      [
        ['No.', 25, 'centre'],
        ['Type', 30, 'centre'],
        ['Point', detailWidth * 0.36 - 30],
        ...times,
        ...rlCols,
        ['Remarks', detailWidth * 0.64],
      ],
      rows.map((result, i) => {
        const r = j.rows[i]
        const role = {
          start: 'Opening mark',
          close: 'Closing mark',
          change: 'Change point',
          intermediate: '',
        }[r.role]
        return [
          String(i + 1),
          r.type,
          { main: rowName(r), detail: role },
          ...(hasTime ? [r.time] : []),
          ...datums.map((d) => fmt(result.levels[d])),
          [r.description, pointDetails(j, r, result, places), r.correctionLog].filter(Boolean).join('\n'),
        ]
      }),
      { caption: legend, shades },
    )
  }
  if (j.logger || j.loggerTime)
    p.fields(['Logger reading', level(j.logger, j.loggerDatum)], ['Logger time', j.loggerTime])
  p.fields(['Field notes', j.notes])
  if (!rows.length) return

  // The field sheet records the surveyed contact, not a derived water or sensor level.
  p.start('Field sheet')
  if (!p.compactStation)
    p.fields(['Station number', j.station], ['Station name', j.site, 2], ['Time zone', j.zone])
  p.fields(
    ['Observer', j.observer],
    ['Reference mark', start?.name || 'Unknown'],
    ['Opening RL', level(j.opening, j.datum)],
    ['Gauge zero', decimal(j.zero) !== null ? level(j.zero, 'AHD') : ''],
  )
  const sights: Column[] = ['BS', 'IS', 'FS', 'Rise', 'Fall'].map((l) => [l + '\n(m)', 44, 'right'])
  const levels: Column[] = datums.map((d) => ['RL\n(m' + datumLabel(d) + ')', 50, 'right'])
  p.table(
    'Staff observations',
    [
      ['No.', 23, 'centre'],
      ...sights,
      ...levels,
      ['Type', 30, 'centre'],
      ['Description', measure - 273 - levels.length * 50],
    ],
    rows.map((result, i) => {
      const r = j.rows[i]
      return [
        String(i + 1),
        r.bs,
        r.is,
        r.fs,
        result.fall ? '' : fmt(result.rise),
        result.rise ? '' : fmt(result.fall),
        ...datums.map((d) => fmt(result.contact[d])),
        r.type,
        {
          main: rowName(r),
          detail: [
            r.role === 'change' ? 'Change point' : '',
            usesReference(r)
              ? (r.method === 'tape' ? 'Tape drop' : 'Gauge reading') + '. No staff sight.'
              : '',
            r.description,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ]
    }),
    {
      total: [
        '',
        fmt(result.sumBS),
        '',
        fmt(result.sumFS),
        fmt(result.rise),
        fmt(result.fall),
        ...datums.map(() => ''),
        '',
        'Totals',
      ],
      size: 8.6,
      caption: j.rows.some((r) => r.type === 'WL' || r.type === 'CTR')
        ? 'RL is the level at the staff foot. See Survey results for water levels and sensing points.'
        : 'Each reduced level (RL) refers to the staff foot.',
      shades,
      // Reserve the totals, policy fields and first water observation.
      keepAfter: 88 + (j.rows.some((r) => r.type === 'WL') ? 79 : 0),
    },
  )
  p.fields(
    ['BS less FS', fmt(result.sumBS - result.sumFS) + ' m'],
    ['Rise less fall', fmt(result.rise - result.fall) + ' m'],
    ['Misclose', mm(misclose) || 'Not available'],
  )
  const rule =
    j.policy.rule === 'workbook'
      ? 'Use 4 mm or the square root of the number of change points in mm, whichever is greater.'
      : j.policy.rule === 'changes'
        ? j.policy.base + ' plus the square root of the change point count, in mm'
        : 'Fixed at ' + j.policy.fixed + ' mm'
  p.fields(
    ['Survey policy', valid(allowance) ? rule : 'Unknown', 2],
    [
      'Plate limit',
      j.rows.some((r) => r.type === 'SG') && j.policy.plateLimit ? j.policy.plateLimit + ' mm' : '',
    ],
  )
  const primary = datums[0]
  if (!primary) return
  const references = new Map(j.rows.map((row, index) => [row.id, index]))
  const waterRows = j.rows.flatMap((r, i) => {
    if (r.type !== 'WL') return []
    const target = rows[i].levels[primary]
    const sourceIndex = usesReference(r) ? (references.get(r.ref) ?? -1) : -1
    const ref = sourceIndex < 0 ? 'Unknown reference' : 'Row ' + (sourceIndex + 1)
    const method = {
      staff: 'Waterline on staff',
      surface: 'Direct sight',
      tape: 'Tape drop',
      gauge: 'Staff gauge',
    }[r.method]
    let calculation = 'Insufficient data'
    if (valid(target)) {
      const foot = fmt(rows[i].contact[primary])
      if (r.method === 'staff') calculation = 'Foot ' + foot + ' + ' + r.water
      if (r.method === 'surface') calculation = 'Foot ' + foot + ' at water surface'
      if (r.method === 'tape')
        calculation = ref + ' contact ' + fmt(rows[sourceIndex]?.contact[primary] ?? null) + ' - ' + r.water
      if (r.method === 'gauge')
        calculation =
          ref +
          ' RL ' +
          fmt(rows[sourceIndex]?.levels[primary] ?? null) +
          ' + (' +
          r.water +
          ' - ' +
          j.rows[sourceIndex]?.mark +
          ')'
    }
    return [[String(i + 1), r.time, method, calculation, ...datums.map((d) => fmt(rows[i].levels[d]))]]
  })
  if (waterRows.length)
    p.table(
      'Water levels',
      [
        ['No.', 25, 'centre'],
        ['Time', 39, 'centre'],
        ['Method', 97],
        ['Calculation (m' + datumLabel(primary) + ')', measure - 161 - 59 * datums.length],
        ...rlCols,
      ],
      waterRows,
      { size: 9 },
    )
}

function testReport(p: Paper, j: PegTest) {
  const r = reduceTest(j)
  const stadia = j.mode === 'stadia'
  const method = { digital: 'Digital level', tape: 'Tape', stadia: 'Stadia' }[j.mode]
  const per = decimal(j.policy.per)
  const rate = (n: Val, sign = false) =>
    valid(n) && valid(per) && per > 0
      ? (sign ? signed(n, 6) : compact(n)) + ' mm per ' + j.policy.per + ' m'
      : 'Unknown'
  const places = j.shots.some((s) => /\.\d{4}/.test(s.reading)) ? 4 : 3
  p.start('Two-peg test')
  metadata(p, j)
  p.fields(
    ['Distance method', method],
    ['Stadia factor', stadia ? j.factor : ''],
    ['Peg spacing', valid(r.span) ? compact(r.span) + ' m' : ''],
    ['Minimum spacing', j.policy.minimum ? j.policy.minimum + ' m' : ''],
  )
  p.summary(
    'Test result',
    r.verdict,
    ['Collimation error', rate(r.normalised, true)],
    ['Limit', rate(r.allowance)],
    ['Discrepancy', mm(r.discrepancy)],
  )
  p.fields(['Checks', r.warnings.join('\n')])
  const hairs: Column[] = stadia
    ? [
        ['Upper\n(m)', 72, 'right'],
        ['Lower\n(m)', 72, 'right'],
      ]
    : []
  p.table(
    'Observations',
    [
      ['Setup', 58, 'centre'],
      ['Peg', 50, 'centre'],
      [stadia ? 'Centre\n(m)' : 'Reading\n(m)', 78, 'right'],
      ...hairs,
      ['Distance\n(m)', 84, 'right'],
    ],
    j.shots.map((s, i) => [
      String(Math.floor(i / 2) + 1),
      i % 2 ? 'B' : 'A',
      s.reading,
      ...(stadia ? [s.upper, s.lower] : []),
      stadia ? compact(r.distances[i]) : s.distance,
    ]),
    { size: 10 },
  )
  p.fields(
    ['Setup 1, A less B', valid(r.delta1) ? fixed(r.delta1, places) + ' m' : ''],
    ['Setup 2, A less B', valid(r.delta2) ? fixed(r.delta2, places) + ' m' : ''],
    ['Change in sight imbalance', valid(r.effective) ? signed(r.effective) + ' m' : ''],
  )
  p.fields(['Field notes', j.notes])
}

/** Generate a self-contained PDF without invoking print or sending field data off device. */
export async function makePDF(job: Job): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setCreator('LevelSheet')
  doc.setTitle(
    [
      job.kind === 'survey' ? 'Level run' : 'Two-peg test',
      job.kind === 'survey' ? job.station : job.serial,
      when(job.date),
    ]
      .filter(Boolean)
      .join(' - '),
  )
  if (job.observer) doc.setAuthor(job.observer)
  const [typeface, logo] = await Promise.all([fonts(doc, job), brand(doc, job.logo)])
  const paper = new Paper(doc, typeface, logo, job)
  if (job.kind === 'survey') surveyReport(paper, job)
  else testReport(paper, job)
  return paper.finish()
}
