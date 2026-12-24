import {
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Droplets,
  Gauge,
  Landmark,
  Radio,
  Ruler,
  TriangleAlert,
} from 'lucide-react'
import { metre, rowName } from './data'
import { plateReview, plateAction, plateDifference, markStatus } from './presentation'
import type { Datum, Survey, SurveyResult } from './model'

export function RunReview({
  j,
  s,
  datum,
  edit,
  action,
  issue,
}: {
  j: Survey
  s: SurveyResult
  datum: Datum
  edit: (index: number) => void
  action: (index: number) => void
  issue: string
}) {
  const at = (i: number) => {
    const el = document.getElementById('point-' + i)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({
      block: 'center',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  const pending = plateReview(j, s).flatMap((v, i) => (v.pending ? [i] : []))
  const checks = j.rows.flatMap((r, i) =>
    !['start', 'close'].includes(r.role) && ['BM', 'TBM', 'SSM', 'PSM'].includes(r.type) ? [i] : [],
  )
  const plates = j.rows.filter((r) => r.type === 'SG')
  const other = j.rows.flatMap((r, i) =>
    r.type === 'WL' || r.type === 'CTR' || (r.type === 'SG' && (s.rows[i].error === null || plateAction(r)))
      ? [i]
      : [],
  )
  const unverified = j.datum !== 'ASS' && !j.rows[0].verified
  const attention = pending.length + Number(unverified || !!issue)
  return (
    <section className="run-review" aria-label="Before you leave">
      <h3>Before you leave</h3>
      {(issue || unverified) && (
        <button className="review-link attention" onClick={() => edit(0)}>
          <TriangleAlert />
          <span>{issue || 'Opening mark unverified'}</span>
          <ChevronRight />
        </button>
      )}
      {pending.map((i) => (
        <button key={i} className="review-link attention" onClick={() => action(i)}>
          <Ruler />
          <span>{rowName(j.rows[i])}</span>
          <b>{plateDifference(s.rows[i].error!)}</b>
          <ChevronRight />
        </button>
      ))}
      <details open={!attention && other.length + checks.length + Number(!!j.logger) <= 4 ? true : undefined}>
        <summary>
          <ClipboardCheck />
          <span>Run summary</span>
          <small>
            {plates.length ? plates.length + (plates.length === 1 ? ' plate sight' : ' plate sights') : ''}
            {pending.length ? ' · ' + pending.length + ' to review' : ''}
          </small>
          <ChevronRight />
        </summary>
        {!issue && !unverified && (
          <button className="review-link" onClick={() => edit(0)}>
            <Landmark />
            <span>{rowName(j.rows[0])}</span>
            <b>{markStatus(j)}</b>
            <ChevronRight />
          </button>
        )}
        {checks.map((i) => (
          <button key={j.rows[i].id} className="review-link" onClick={() => at(i)}>
            <Landmark />
            <span>{rowName(j.rows[i])}</span>
            <b>{j.rows[i].verified ? 'Verified' : 'Unverified'}</b>
            <ChevronRight />
          </button>
        ))}
        {other.map((i) => {
          const r = j.rows[i],
            a = s.rows[i]
          const label = r.type === 'WL' ? 'Water level ' + r.time + ' ' + j.zone : rowName(r)
          const value =
            r.type === 'SG'
              ? plateAction(r) || 'Check graduation or datum'
              : r.type === 'CTR'
                ? r.offsetKind === 'unknown'
                  ? 'Offset unknown'
                  : r.offsetKind === 'estimated'
                    ? 'Estimated offset'
                    : r.offsetKind === 'measured'
                      ? 'Measured offset'
                      : 'Direct sight'
                : metre(a.levels[datum], datum) || 'Check reading'
          const Symbol =
            r.type === 'SG' ? (plateAction(r) ? CircleCheck : CircleHelp) : r.type === 'WL' ? Droplets : Gauge
          return (
            <button key={r.id} className="review-link" onClick={() => at(i)}>
              <Symbol />
              <span>{label}</span>
              <b>{value}</b>
              <ChevronRight />
            </button>
          )
        })}
        {j.logger && j.loggerTime && (
          <button className="review-link" onClick={() => edit(0)}>
            <Radio />
            <span>
              Logger {j.loggerTime} {j.zone}
            </span>
            <b>{metre(+j.logger, j.loggerDatum)}</b>
            <ChevronRight />
          </button>
        )}
      </details>
      {s.verdict === 'fail' && (
        <p className="error">Check the readings. Repeat the survey before moving a plate.</p>
      )}
    </section>
  )
}
