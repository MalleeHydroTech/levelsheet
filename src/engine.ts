import type { Levels, PegResult, PegTest, Policy, ResultRow, Row, Survey, SurveyResult, Val } from './model'

// Keep entered strings untouched. Blank, malformed and over-precise fields are
// never zero. Readings use the workbook's 0.0001 m grid, including in checks.
export function decimal(text: string): Val {
  if (typeof text !== 'string' || !/^[+-]?(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(text.trim())) return null
  const n = Number(text)
  return Math.abs(n) * 1e8 <= Number.MAX_SAFE_INTEGER ? n : null
}
function nonNegative(text: string): Val {
  const n = decimal(text)
  return n !== null && n >= 0 ? n : null
}
function positive(text: string): Val {
  const n = decimal(text)
  return n !== null && n > 0 ? n : null
}

// Products of two four-place quantities (stadia interval and factor) can have
// eight places. Remove binary residue without rounding to display precision.
const metres = (value: number) => Math.round(value * 1e8) / 1e8 || 0
const mm = (valueInMetres: number) => Math.round(valueInMetres * 1e7) / 1e4 || 0
const outside = (value: number, limit: number) => Math.abs(value) > limit + 1e-9
const levels = (): Levels => ({ ASS: null, LGH: null, AHD: null })
const blank = (): ResultRow => ({
  levels: levels(),
  contact: levels(),
  hi: null,
  rise: null,
  fall: null,
  error: null,
  repeatDiff: null,
  warnings: [],
})

function closureLimit(policy: Policy, changes: number): Val {
  switch (policy.rule) {
    case 'workbook':
      return Math.max(4, Math.sqrt(changes))
    case 'fixed':
      return nonNegative(policy.fixed)
    case 'changes': {
      const base = nonNegative(policy.base)
      return base === null ? null : base + Math.sqrt(changes)
    }
    default:
      return null
  }
}

export const usesReference = (row: Row) =>
  row.type === 'WL' && (row.method === 'gauge' || row.method === 'tape')

function staffTarget(row: Row, foot: number, warnings: string[]): Val {
  if (row.type === 'WL') {
    if (row.method === 'surface') {
      if (!row.water.trim() && !row.ref) return foot
      warnings.push('A surface sight needs only the level reading.')
      return null
    }
    const depth = nonNegative(row.water)
    if (depth === null) warnings.push('Enter the height of the water above the staff foot in metres.')
    return depth === null ? null : metres(foot + depth)
  }
  if (row.type !== 'CTR' || row.offsetKind === 'direct') return foot
  if (row.offsetKind === 'unknown') {
    warnings.push('CTR offset unknown. Only the contact level is available.')
    return null
  }
  const offset = decimal(row.offset)
  if (offset === null) {
    warnings.push('Enter the CTR offset in mm.')
    return null
  }
  if (row.offsetKind === 'estimated') warnings.push('CTR uses an estimated offset.')
  return metres(foot - offset / 1000)
}

function gaugeMark(row: Row, warnings: string[], water: Val = null): Val {
  const mark = decimal(row.mark)
  const low = decimal(row.low)
  const high = decimal(row.high)
  if (mark === null) {
    warnings.push('Enter the graduation sighted on the staff gauge.')
    return null
  }
  if (row.low.trim() || row.high.trim() || row.stacked) {
    if (low === null || high === null || low >= high || mark < low || mark > high) {
      warnings.push('Check the gauge range and sighted graduation.')
      return null
    }
    if (water !== null && (water < low || water > high)) {
      warnings.push('The water reading is outside the selected gauge range.')
      return null
    }
    if (row.stacked) {
      const step = positive(row.step)
      if (step === null || Math.abs((high - low) / step - Math.round((high - low) / step)) > 1e-8)
        warnings.push('Check the plate interval against the stack range.')
    }
  }
  return mark
}

function waterFromPoint(row: Row, source: Row | undefined, rl: Val, warnings: string[]): Val {
  if (!source || rl === null || (row.method === 'gauge' && source.type !== 'SG')) {
    warnings.push(
      row.method === 'gauge'
        ? 'Select an earlier surveyed staff gauge.'
        : 'Select an earlier surveyed point.',
    )
    return null
  }
  if (row.method === 'tape') {
    const drop = nonNegative(row.water)
    if (drop === null) warnings.push('Enter the tape drop in metres.')
    return drop === null ? null : metres(rl - drop)
  }
  const water = decimal(row.water)
  const mark = gaugeMark(source, warnings, water)
  if (water === null) warnings.push('Enter the staff gauge reading.')
  // The physical adjustment is a later event. It never changes a booked RL.
  return water === null || mark === null ? null : metres(rl + water - mark)
}

// Each offset refers to the original working datum. Even a known gauge zero
// cannot locate an assumed survey without an independently identified point.
function connectDatums(job: Survey, result: SurveyResult, ids: Map<string, number>) {
  const { datum, tieId, tieDatum } = job
  const offsets = levels()
  offsets[datum] = 0
  const zero = decimal(job.zero)
  if (job.zero.trim() && zero === null) result.warnings.push('Check the gauge zero in AHD.')

  if (tieId || job.tieValue.trim()) {
    const ix = ids.get(tieId)
    // Apply the same restrictions to restored records as to the point picker.
    const original =
      ix === undefined || ix < 0 || job.rows[ix].type === 'WL' || job.rows[ix].role === 'close'
        ? null
        : result.rows[ix].levels[datum]
    const known = decimal(job.tieValue)
    if (original === null || known === null || !['LGH', 'AHD'].includes(tieDatum)) {
      result.warnings.push('Select a surveyed point and enter its known level for the datum tie.')
    } else if (!job.tieNote.trim()) {
      result.warnings.push('Record the source of the datum tie.')
    } else {
      const offset = metres(known - original)
      if (datum === tieDatum && offset !== 0) {
        result.warnings.push('The tie conflicts with the working datum. Check the reference level.')
        return
      }
      offsets[tieDatum] = offset
    }
  }

  if (zero !== null) {
    if (offsets.AHD !== null && offsets.LGH !== null && metres(offsets.AHD - offsets.LGH) !== zero) {
      result.warnings.push('The datum tie conflicts with gauge zero. Check both values.')
      return
    }
    if (offsets.AHD !== null) offsets.LGH = metres(offsets.AHD - zero)
    else if (offsets.LGH !== null) offsets.AHD = metres(offsets.LGH + zero)
    else result.warnings.push('Tie a surveyed point to LGH or AHD before using gauge zero.')
  }

  for (const target of ['LGH', 'AHD'] as const) {
    const offset = offsets[target]
    if (target === datum || offset === null) continue
    result.datums.push(target)
    for (const row of result.rows) {
      for (const values of [row.contact, row.levels]) {
        const original = values[datum]
        if (original !== null) values[target] = metres(original + offset)
      }
    }
  }
}

function checkPlate(row: Row, out: ResultRow, limit: Val, closed: boolean) {
  const mark = gaugeMark(row, out.warnings)
  if (mark !== null && out.levels.LGH !== null) {
    out.error = mm(out.levels.LGH - mark)
    if (limit !== null && outside(out.error, limit))
      out.warnings.push('The surveyed plate error exceeds the adjustment threshold.')
  } else if (mark !== null && out.levels.LGH === null) {
    out.warnings.push('A gauge error needs a surveyed level in LGH.')
  }
  if (row.adjustment.trim()) {
    if (decimal(row.adjustment) === null) out.warnings.push('Enter gauge movement in mm.')
    if (!closed) out.warnings.push('Close the run before recording an adjustment.')
  }
}

/** Rebuild heights from the field entries. Only staff sights change the
 * rise/fall sequence. Use the actual contact for that sequence, even when
 * a water surface or CTR is at a different level. */
export function reduceSurvey(job: Survey): SurveyResult {
  const { datum, rows, policy } = job
  const result: SurveyResult = {
    rows: rows.map(blank),
    datums: [],
    sumBS: 0,
    sumFS: 0,
    rise: 0,
    fall: 0,
    changes: 0,
    misclose: null,
    allowance: closureLimit(policy, 0),
    verdict: 'incomplete',
    warnings: [],
  }
  if (!['ASS', 'LGH', 'AHD'].includes(datum)) {
    result.warnings.push('Select the working datum.')
    return result
  }
  result.datums.push(datum)
  const opening = decimal(job.opening)
  if (opening === null) result.warnings.push('Enter the opening reduced level in metres.')
  if (!rows.length) {
    result.warnings.push('Start with a backsight on the reference mark.')
    return result
  }
  let valid = opening !== null
  let hi: Val = null
  let previous: Val = null
  let closing: Val = null
  const ids = new Map<string, number>()
  rows.forEach((r, i) => {
    if (!r.id || ids.has(r.id)) {
      valid = false
      result.rows[i].warnings.push('Each observation needs a unique ID.')
      ids.set(r.id, -1)
    } else ids.set(r.id, i)
  })
  if (!rows[0].verified)
    result.warnings.push('Opening reference mark unverified. Check its identity and datum.')

  for (const [i, row] of rows.entries()) {
    const out = result.rows[i]
    const reject = (message: string) => {
      valid = false
      out.warnings.push(message)
    }
    const { role } = row
    if ((i === 0) !== (role === 'start') || (role === 'close' && i !== rows.length - 1)) {
      reject(i === 0 ? 'Start with a backsight.' : 'Use one opening row and one closing row at the end.')
      hi = null
      continue
    }
    const derived = usesReference(row)
    if (derived && role === 'intermediate') {
      if (row.bs.trim() || row.is.trim() || row.fs.trim()) {
        reject('Record gauge or tape water without a staff sight.')
        continue
      }
      const ref = ids.get(row.ref)
      const prior = ref !== undefined && ref >= 0 && ref < i ? ref : undefined
      out.levels[datum] = waterFromPoint(
        row,
        prior === undefined ? undefined : rows[prior],
        prior === undefined || rows[prior].type === 'WL'
          ? null
          : row.method === 'tape'
            ? result.rows[prior].contact[datum]
            : result.rows[prior].levels[datum],
        out.warnings,
      )
      continue
    }
    const bs = nonNegative(row.bs)
    const reading = nonNegative(role === 'intermediate' ? row.is : row.fs)
    if (role === 'start') {
      if (!row.name.trim() || !['BM', 'TBM', 'SSM', 'PSM'].includes(row.type))
        reject('Identify the opening mark.')
      out.contact[datum] = out.levels[datum] = opening
      if (bs === null || row.is.trim() || row.fs.trim()) {
        reject('Enter only the opening backsight, in metres.')
        continue
      }
      result.sumBS = bs
      previous = bs
      hi = out.hi = opening === null ? null : metres(opening + bs)
      continue
    }
    if (
      !['change', 'intermediate', 'close'].includes(role) ||
      (role !== 'intermediate' && (row.is.trim() || row.type === 'WL')) ||
      (role !== 'change' && row.bs.trim()) ||
      (role === 'intermediate' && row.fs.trim())
    ) {
      reject('Use an intermediate sight, a change point or a closing foresight.')
      if (role !== 'intermediate') hi = null
      continue
    }
    if (reading === null) {
      reject(
        role === 'intermediate' ? 'Enter an intermediate sight in metres.' : 'Enter a foresight in metres.',
      )
      if (role !== 'intermediate') hi = null
      continue
    }
    if (hi === null || previous === null) {
      reject('Complete the earlier setup first.')
      continue
    }
    const foot = metres(hi - reading)
    out.contact[datum] = foot
    out.levels[datum] = staffTarget(row, foot, out.warnings)
    const change = metres(previous - reading)
    out.rise = Math.max(0, change)
    out.fall = Math.max(0, -change)
    result.rise = metres(result.rise + out.rise)
    result.fall = metres(result.fall + out.fall)
    if (role !== 'intermediate') result.sumFS = metres(result.sumFS + reading)
    if (role === 'change') {
      if (bs === null) {
        reject('Take the backsight on this change point before continuing.')
        hi = previous = null
        continue
      }
      result.changes++
      result.sumBS = metres(result.sumBS + bs)
      previous = bs
      hi = metres(foot + bs)
    } else {
      previous = reading
      if (role === 'close') {
        if (row.type !== rows[0].type || row.name.trim().toUpperCase() !== rows[0].name.trim().toUpperCase())
          reject('Close on the opening benchmark.')
        else closing = foot
      }
    }
    out.hi = hi
  }

  result.allowance = closureLimit(policy, result.changes)
  if (result.allowance === null) result.warnings.push('Check the closure limit in mm.')
  if (valid && opening !== null && closing !== null) {
    const difference = metres(closing - opening)
    if (
      metres(result.sumBS - result.sumFS) !== difference ||
      metres(result.rise - result.fall) !== difference
    )
      result.warnings.push('The sight totals and rise and fall do not agree with the change in level.')
    else {
      result.misclose = mm(difference)
      if (result.allowance !== null)
        result.verdict = outside(result.misclose, result.allowance) ? 'fail' : 'pass'
    }
  }
  connectDatums(job, result, ids)
  const limit = nonNegative(policy.plateLimit)
  rows.forEach((row, i) => {
    const out = result.rows[i]
    if (row.type === 'SG') checkPlate(row, out, limit, result.misclose !== null)
    if (row.repeat) {
      const ix = ids.get(row.repeat)
      const prior = ix !== undefined && ix >= 0 && ix < i ? result.rows[ix].levels[datum] : null
      const current = out.levels[datum]
      if (prior !== null && current !== null) out.repeatDiff = mm(current - prior)
      else out.warnings.push('Select an earlier observation of this point.')
    }
  })
  return result
}

export function reduceTest(job: PegTest): PegResult {
  const { shots, policy, mode } = job
  const per = positive(policy.per)
  const minimum = positive(policy.minimum)
  const factor = positive(job.factor)
  const result: PegResult = {
    distances: [],
    delta1: null,
    delta2: null,
    discrepancy: null,
    span: null,
    effective: null,
    normalised: null,
    allowance: nonNegative(policy.rate),
    verdict: 'incomplete',
    warnings: [],
  }
  const warnings = result.warnings
  if (shots.length !== 4) warnings.push('Record two sights at each setup.')
  if (minimum === null || per === null || result.allowance === null)
    warnings.push('Check the two-peg test limits.')
  if (mode === 'stadia' && factor === null) warnings.push('Enter a positive stadia factor.')
  const readings: Val[] = []
  for (const [i, label] of ['A1', 'B1', 'A2', 'B2'].entries()) {
    const shot = shots[i]
    const centre = nonNegative(shot?.reading)
    readings.push(centre)
    if (centre === null) warnings.push(`Enter the ${label} staff reading in metres.`)
    let distance: Val = null
    if (mode === 'stadia') {
      const upper = nonNegative(shot?.upper)
      const lower = nonNegative(shot?.lower)
      if (
        upper === null ||
        lower === null ||
        upper <= lower ||
        (centre !== null && (centre < lower || centre > upper))
      ) {
        warnings.push(`Check the upper, centre and lower readings at ${label}.`)
      } else if (factor !== null) distance = metres(metres(upper - lower) * factor)
    } else if (mode === 'tape' || mode === 'digital') distance = positive(shot?.distance)
    if (distance === null && mode !== 'stadia') warnings.push(`Enter a positive sight distance at ${label}.`)
    result.distances.push(distance)
  }
  const [a1, b1, a2, b2] = readings
  if (a1 !== null && b1 !== null) result.delta1 = metres(a1 - b1)
  if (a2 !== null && b2 !== null) result.delta2 = metres(a2 - b2)
  if (result.delta1 !== null && result.delta2 !== null) result.discrepancy = mm(result.delta2 - result.delta1)
  const [da1, db1, da2, db2] = result.distances
  if (da1 === null || db1 === null) return result
  const span = (result.span = metres(da1 + db1))
  const first = metres(da1 - db1)
  if (minimum !== null && span < minimum) warnings.push(`Space the pegs at least ${minimum} m apart.`)
  if (Math.abs(first) > 2) warnings.push('Keep the first two sight distances within 2 m of each other.')
  if (da2 === null || db2 === null) return result
  const second = metres(da2 - db2)
  const effective = (result.effective = metres(second - first))
  if (Math.min(da2, db2) > span / 4) warnings.push('Move within a quarter of the peg spacing for setup 2.')
  // Setup 2 may lie between the pegs or beyond either end. For a straight
  // line, the sum or the absolute difference must reproduce the spacing.
  const mismatch = Math.min(Math.abs(da2 + db2 - span), Math.abs(Math.abs(second) - span))
  if (outside(mismatch, Math.max(0.5, 0.02 * span)))
    warnings.push('Check the setup 2 distances against the peg spacing.')
  if (Math.abs(effective) < 1) warnings.push('The change in sight-distance difference must be at least 1 m.')
  if (warnings.length || result.discrepancy === null || per === null || result.allowance === null)
    return result

  // Preserve the sign for either near peg and any residual midpoint imbalance.
  result.normalised = result.discrepancy === 0 ? 0 : (result.discrepancy * per) / effective
  result.verdict = outside(result.normalised, result.allowance) ? 'fail' : 'pass'
  if (span < 50) warnings.push('Aim for 50 m between the pegs where possible.')
  return result
}
