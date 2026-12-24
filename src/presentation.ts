import { decimal } from './engine'
import type { Datum, Row, Survey, SurveyResult } from './model'

// Keep the file format and the entered precision separate from display labels.
export const datumLabel = (datum: Datum | string) => (datum === 'LGH' ? 'GD' : datum)
export function gaugeName(r: Row) {
  if (r.type !== 'SG') return ''
  const low = decimal(r.low),
    high = decimal(r.high),
    at = decimal(r.mark)
  if (low == null || high == null || at == null || high <= low || at < low || at > high) return ''
  const range = low + '-' + high + ' m SG' + (r.stacked ? ' stack' : '')
  if (at === high) return 'Top of ' + range
  if (at === low) return 'Bottom of ' + range
  return at.toFixed(r.mark.split('.')[1]?.length === 4 ? 4 : 3) + ' m mark on ' + range
}
export const plateDifference = (error: number) =>
  error === 0 ? 'At marked level' : Math.abs(error) + ' mm ' + (error < 0 ? 'low' : 'high')
export const plateAction = (r: Row) => (r.leftInPlace ? 'Left in place' : r.adjustment ? 'Adjusted' : '')
// A recheck is a second observation of the same plate. Acknowledge it once.
// Never group unrelated plates just because their graduations or names match.
export function plateReview(j: Survey, result: SurveyResult) {
  const limit = decimal(j.policy.plateLimit)
  const roots = new Map<string, number>()
  const owners = new Map<number, number>()
  const outside = j.rows.map((r, i) => {
    const error = result.rows[i].error
    return r.type === 'SG' && error !== null && limit !== null && Math.abs(error) > limit + 1e-9
  })
  const groups = j.rows.map((r, i) => {
    if (r.type !== 'SG') return i
    const prior = roots.get(r.repeat)
    const same =
      prior !== undefined &&
      r.stacked === j.rows[prior].stacked &&
      (['mark', 'low', 'high', 'step'] as const).every((k) => decimal(r[k]) === decimal(j.rows[prior][k]))
    const root = same ? prior : i
    roots.set(r.id, root)
    const first = owners.get(root)
    if (
      first === undefined ||
      (!plateAction(j.rows[first]) && (plateAction(r) || (outside[i] && !outside[first])))
    )
      owners.set(root, i)
    return root
  })
  return groups.map((root, i) => {
    const recorded = !!plateAction(j.rows[i])
    const owner = recorded ? i : (owners.get(root) ?? i)
    return { owner, outside: outside[i], pending: i === owner && outside[i] && !recorded }
  })
}
export function markStatus(j: Survey) {
  return j.datum === 'ASS' ? 'Assumed datum' : j.rows[0].verified ? 'Verified' : 'Unverified'
}
