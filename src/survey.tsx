import { useState, useRef, useEffect } from 'react'
import {
  ArrowRight,
  TriangleAlert,
  Check,
  Flag,
  ArrowRightLeft,
  RotateCcw,
  Plus,
  ChevronRight,
  FileDown,
  Undo2,
  Droplets,
} from 'lucide-react'
import { datumLabel, gaugeName, plateReview, plateAction, plateDifference } from './presentation'
import { RunReview } from './RunReview'
import { openingWarning } from './register'
import { changedReadings, correctionLog } from './corrections'
import { reduceSurvey, usesReference } from './engine'
import { key as registerKey, markTypes, type Register } from './register'
import { MarkPicker } from './RegisterPanel'
import type { Job, Row, Survey, SurveyResult, Point, Datum } from './model'
import { fmt, mm, metre, points, row, rowName, hhmm, uid } from './data'
import { Field, Pick, Tick, Notes, Panel, Icon, Disclosure, Messages, Status, valid } from './controls'
import { WaterExample, methods } from './WaterExample'
import { InspectArt } from './Illustrations'
import { focusReading } from './fieldFocus'
import { cn } from './ui/utils'

type Change = (j: Job, message?: string) => void
const offsets: Record<string, { num: string; note: string }> = {
  'BU07 cap': { num: '40', note: 'Top of the widest rim to the centre of a horizontal outlet.' },
  'BU07 nipple': { num: '10', note: 'Approximate drop from the top of the metal tip. Check the fitting.' },
  GCO1P: {
    num: '110',
    note: 'Level chamber, flat top to the underside of the screen. Confirm the sensing point.',
  },
  'GCO1 copper': { num: '', note: 'Measure the vertical offset on the installed chamber.' },
  'OTT EPS 50': {
    num: '50',
    note: 'For a level 1-inch model only. The estimated drop is from the crown to the base. Check that the sensing point is at the base. Measure other models.',
  },
  'Nylon line': { num: '', note: 'Use the sighted end of the line directly.' },
  Other: { num: '', note: 'Identify the sensor and the exact staff contact.' },
}

function WaterMethod({ r, set }: { r: Row; set: (p: Partial<Row>) => void }) {
  return (
    <div className="water-choice">
      <div role="group" aria-label="Water level method">
        {(Object.keys(methods) as Row['method'][]).map((method) => (
          <button
            key={method}
            type="button"
            aria-pressed={method === r.method}
            onClick={(event) => {
              if (r.method === method) return
              const keepSight = !usesReference(r) && (method === 'surface' || method === 'staff')
              if (
                (r.water || r.ref || (!keepSight && r.is)) &&
                !window.confirm('Change method and clear the readings that no longer apply?')
              )
                return
              set({ method, ref: '', water: '', is: keepSight ? r.is : '' })
              const form = event.currentTarget.form
              if (method === 'surface' || method === 'staff')
                requestAnimationFrame(() =>
                  focusReading(
                    form?.querySelector<HTMLInputElement>(
                      method === 'staff' && r.is ? '.waterline' : '.reading',
                    ),
                  ),
                )
            }}
          >
            {methods[method]}
          </button>
        ))}
      </div>
      {r.method === 'surface' && <p>Use only if the staff foot is at the water surface.</p>}
      {r.method === 'staff' && <p>Keep the staff plumb and still. Read up from the foot to the waterline.</p>}
      {r.method === 'gauge' && (
        <p>Enter the reading on the gauge. LevelSheet allows for the position of the plate.</p>
      )}
      {r.method === 'tape' && <p>Measure straight down from the surveyed point to the water.</p>}
    </div>
  )
}

function PointFields({
  r,
  set,
  j,
  prior,
}: {
  r: Row
  set: (u: Partial<Row>) => void
  j: Survey
  prior: Row[]
}) {
  const bind = (k: keyof Row) => ({ value: String(r[k]), on: (v: string) => set({ [k]: v }) })
  const info = offsets[r.device]
  const refs = prior.filter((p) =>
    r.method === 'gauge' ? p.type === 'SG' && valid(p.mark, true) : p.type !== 'WL',
  )
  return (
    <>
      {r.type === 'SG' && (
        <>
          <Disclosure title="Plate range and stack" open={!!r.stacked || !!r.low}>
            <div className="pair">
              <Field num signed label="Lowest mark" unit="m" {...bind('low')} />
              <Field num signed label="Highest mark" unit="m" {...bind('high')} />
            </div>
            <div className="line">
              <button
                type="button"
                className="minor"
                disabled={!r.high}
                onClick={() => set({ mark: r.high })}
              >
                Sight top
              </button>
              <button type="button" className="minor" disabled={!r.low} onClick={() => set({ mark: r.low })}>
                Sight bottom
              </button>
            </div>
            <Tick
              label="Stacked plates with matching graduations"
              checked={r.stacked}
              on={(stacked) => set({ stacked })}
            />
            {r.stacked && <Field label="Plate length" unit="m" num {...bind('step')} />}
          </Disclosure>
        </>
      )}
      {r.type === 'CTR' && (
        <>
          <Pick
            label="Surveyed contact"
            value={r.device}
            options={{ '': 'Select contact', ...Object.fromEntries(Object.keys(offsets).map((k) => [k, k])) }}
            on={(device) =>
              set({ device, offset: '', offsetKind: device === 'Nylon line' ? 'direct' : 'unknown' })
            }
          />
          {info && <p className="hint">{info.note}</p>}
          {info?.num && (
            <button
              className="minor"
              type="button"
              onClick={() => set({ offsetKind: 'estimated', offset: info.num })}
            >
              Use estimated drop of {info.num} mm
            </button>
          )}
          <Pick
            label="Sensing point"
            options={{
              direct: 'At the staff contact',
              unknown: 'Offset unknown',
              measured: 'Measured offset',
              estimated: 'Estimated offset',
            }}
            value={r.offsetKind}
            on={(v) => set({ offsetKind: v as Row['offsetKind'], offset: '' })}
          />
          {['measured', 'estimated'].includes(r.offsetKind) && (
            <>
              <Field label="Drop below contact" signed unit="mm" num {...bind('offset')} />
              <p className="hint">Below the contact, enter a positive value. Above it, use the minus sign.</p>
            </>
          )}
        </>
      )}
      {r.type === 'WL' && (
        <>
          {usesReference(r) && (
            <Pick
              label={r.method === 'tape' ? 'Staff contact for tape-down' : 'Reference from this run'}
              options={{
                '': refs.length ? 'Select a point' : 'No suitable point recorded',
                ...Object.fromEntries(refs.map((p) => [p.id, prior.indexOf(p) + 1 + '. ' + rowName(p)])),
              }}
              {...bind('ref')}
            />
          )}
          <div className="pair">
            {usesReference(r) && (
              <Field
                num
                signed={r.method === 'gauge'}
                label={r.method === 'gauge' ? 'Gauge reading' : 'Tape drop'}
                unit="m"
                {...bind('water')}
              />
            )}
            <Field label={'Time ' + j.zone} type="time" {...bind('time')} />
            <details className="water-help" key={r.method}>
              <summary>Where to read</summary>
              <WaterExample method={r.method} />
            </details>
          </div>
        </>
      )}
    </>
  )
}
function displayDatums(s: SurveyResult, localOnly = false) {
  return (['LGH', 'AHD', 'ASS'] as Datum[]).filter(
    (d) => s.datums.includes(d) && (!localOnly || d === 'LGH' || !s.datums.includes('LGH')),
  )
}

export function Sheet({
  j,
  s,
  edit,
  datums = displayDatums(s),
}: {
  j: Survey
  s: SurveyResult
  edit: (idx: number) => void
  datums?: Datum[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ref.current && !j.done) ref.current.scrollTop = ref.current.scrollHeight
  }, [j.rows.length, j.done])
  return (
    <div className={cn('sheet', 'level-grid', datums.length > 1 && 'multi-rl')} ref={ref}>
      <table>
        <thead>
          <tr>
            <th>Point</th>
            <th>BS</th>
            <th>IS</th>
            <th>FS</th>
            {datums.map((d) => (
              <th key={d} scope="col" className="rl-col">
                RL <small>{datumLabel(d)}</small>
              </th>
            ))}
            <th className="extra">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {j.rows.map((r, i) => {
            const a = s.rows[i]
            return (
              <tr
                key={r.id}
                className={cn(r.role, r.role === 'change' && !r.bs && 'pending')}
                onClick={() => edit(i)}
              >
                <td>
                  <button
                    type="button"
                    className="cell"
                    aria-label={'Review row ' + (i + 1) + ' ' + rowName(r)}
                  >
                    <b>
                      {r.type}
                      {r.role === 'change' && <ArrowRightLeft size={13} />}
                    </b>
                    <small>{rowName(r)}</small>
                  </button>
                </td>
                <td>{r.bs}</td>
                <td>{r.is}</td>
                <td>{r.fs}</td>
                {datums.map((d, idx) => (
                  <td key={d} className="rl-col">
                    <strong>
                      {fmt(a.levels[d]) ||
                        (!r.is && !r.fs && i > 0 ? '' : a.contact[d] !== null ? fmt(a.contact[d]) + '*' : '')}
                    </strong>
                    {idx === 0 && a.repeatDiff != null && <small>{mm(a.repeatDiff)}</small>}
                  </td>
                ))}
                <td className="extra">{r.description || r.time}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
function Results({
  j,
  s,
  datums,
  change,
  edit,
  issue,
}: {
  j: Survey
  s: SurveyResult
  datums: Datum[]
  change: Change
  issue: string
  edit: (i: number) => void
}) {
  const [adjust, set] = useState<number | null>(null)
  const [move, put] = useState(''),
    [note, annotate] = useState('')
  const [up, raise] = useState(true)
  const [left, keep] = useState<boolean | null>(null)
  function openAction(i: number) {
    const r = j.rows[i],
      error = s.rows[i].error
    set(i)
    keep(r.leftInPlace || !canAdjust ? true : r.adjustment ? false : null)
    raise(r.adjustment ? +r.adjustment >= 0 : !error || error < 0)
    put(r.adjustment ? String(Math.abs(+r.adjustment)) : '')
    annotate(r.actionNote)
  }
  const log = j.loggerTime && j.logger
  const reviews = plateReview(j, s)
  const canAdjust = s.verdict === 'pass' && !issue
  return (
    <div className="group results">
      <div className="outcome">
        <Status v={s.verdict} />
        <h2>{s.misclose === null ? 'Check the run' : mm(s.misclose) + ' misclose'}</h2>
        <p>
          {mm(s.allowance, false)} allowable with {s.changes}{' '}
          {s.changes === 1 ? 'change point' : 'change points'}
        </p>
        <div className="totals">
          <span>
            BS <b>{fmt(s.sumBS)}</b>
          </span>
          <span>
            FS <b>{fmt(s.sumFS)}</b>
          </span>
          <span>
            Rise <b>{fmt(s.rise)}</b>
          </span>
          <span>
            Fall <b>{fmt(s.fall)}</b>
          </span>
        </div>
      </div>
      <RunReview j={j} s={s} datum={datums[0]} edit={edit} action={openAction} issue={issue} />
      <Messages messages={s.warnings.filter((w) => !w.startsWith('Opening reference mark unverified'))} />
      <h3>Surveyed points</h3>
      {j.rows.map((r, i) => {
        const a = s.rows[i],
          l = a.levels[datums[0]],
          g = r.type === 'SG',
          error = a.error,
          { owner, outside: check } = reviews[i]
        const logRL = a.levels[j.loggerDatum]
        return (
          <div key={r.id} className="resultpoint" id={'point-' + i} tabIndex={-1}>
            <button type="button" onClick={() => edit(i)} className="rowlink">
              <span>
                <strong>{rowName(r)}</strong>
                <small>
                  {r.type} {r.time && r.time + ' ' + j.zone}
                </small>
              </span>
              <span>{datums.map((d) => a.levels[d] !== null && <b key={d}>{metre(a.levels[d], d)}</b>)}</span>
              <ChevronRight size={16} />
            </button>
            {r.description && <p>{r.description}</p>}
            {r.correctionLog && <p className="correction">{r.correctionLog}</p>}
            {r.type === 'WL' && (
              <p>
                {r.method === 'surface'
                  ? 'Staff foot at the water surface'
                  : r.method === 'staff'
                    ? 'Staff foot RL ' +
                      metre(a.contact[datums[0]], datums[0]) +
                      ' + waterline ' +
                      r.water +
                      ' m'
                    : r.method === 'tape'
                      ? 'Tape drop ' + r.water + ' m'
                      : 'Gauge reading ' + r.water + ' m'}
                {log && r.time === j.loggerTime && logRL != null && valid(j.logger, true)
                  ? ' · Logger minus survey ' + mm((+j.logger - logRL) * 1000)
                  : ''}
              </p>
            )}
            {r.type === 'CTR' && (
              <p className="contact-detail">
                Staff contact {metre(a.contact[datums[0]], datums[0])}
                {r.offsetKind === 'direct'
                  ? ' · Direct sight'
                  : r.offset && r.offsetKind !== 'unknown'
                    ? ' · ' +
                      Math.abs(Number(r.offset)) +
                      ' mm ' +
                      (+r.offset < 0 ? 'above' : +r.offset > 0 ? 'below' : 'at contact') +
                      ' (' +
                      r.offsetKind +
                      ')'
                    : ''}
              </p>
            )}
            {a.repeatDiff !== null && owner === i && <p>Repeat difference {mm(a.repeatDiff)}</p>}
            {g &&
              r.stacked &&
              l !== null &&
              valid(r.mark, true) &&
              valid(r.low, true) &&
              valid(r.high, true) &&
              +r.step > 0 &&
              +r.high > +r.low && (
                <p>
                  Calculated stack limits {fmt(l + Number(r.low) - Number(r.mark))} to{' '}
                  {metre(l + Number(r.high) - Number(r.mark), datums[0])}
                </p>
              )}
            <Messages messages={a.warnings.filter((w) => w !== 'Plate outside the survey policy limit.')} />
            {g && (error !== null || plateAction(r) || canAdjust) && (
              <div className={cn('plate-line', check && 'outside', r.leftInPlace && 'acknowledged')}>
                <span>
                  {check && <TriangleAlert />}
                  {error === null ? 'Plate' : plateDifference(error)}
                  {r.leftInPlace && '. No adjustment made.'}
                </span>
                {owner !== i && (
                  <small>{a.repeatDiff !== null ? 'Recheck ' + mm(a.repeatDiff) : 'See recheck'}</small>
                )}
                {owner === i && (canAdjust || (check && !r.adjustment)) && (
                  <button type="button" onClick={() => openAction(i)}>
                    {plateAction(r) ? 'Edit action' : 'Record action'} <ArrowRight />
                  </button>
                )}
              </div>
            )}
            {g && r.adjustment && (
              <p>
                {+r.adjustment > 0 ? 'Raised ' : 'Lowered '}
                {Math.abs(+r.adjustment)} mm.
                {l !== null &&
                  ' Estimated RL after movement ' + metre(l + +r.adjustment / 1000, datums[0]) + '.'}
              </p>
            )}
            {g && r.actionNote && <p>{r.actionNote}</p>}
          </div>
        )
      })}
      {adjust != null && (
        <Panel title="Record action" close={() => set(null)}>
          <p>
            <strong>{rowName(j.rows[adjust])}</strong>
            {s.rows[adjust].error != null && ' · ' + plateDifference(s.rows[adjust].error!)}
          </p>
          <div className="modes action-options" role="group" aria-label="Plate action">
            <button
              className={left === false ? 'chosen' : ''}
              aria-pressed={left === false}
              disabled={!canAdjust}
              onClick={() => {
                if (left !== false) {
                  keep(false)
                  annotate(j.rows[adjust].adjustment ? j.rows[adjust].actionNote : '')
                }
              }}
            >
              Adjusted
            </button>
            <button
              className={left ? 'chosen' : ''}
              aria-pressed={left === true}
              onClick={() => {
                if (!left) {
                  keep(true)
                  annotate(j.rows[adjust].leftInPlace ? j.rows[adjust].actionNote : '')
                }
              }}
            >
              Left in place
            </button>
          </div>
          {!canAdjust && <p className="hint">{issue || 'Repeat the survey before moving a plate.'}</p>}
          {left !== null && (
            <>
              {!left && (
                <div className="pair">
                  <Pick
                    label="Direction"
                    value={up ? 'up' : 'down'}
                    on={(v) => raise(v === 'up')}
                    options={{ up: 'Raised', down: 'Lowered' }}
                  />
                  <Field num label="Actual movement" unit="mm" value={move} on={put} />
                </div>
              )}
              <Notes
                label={left ? 'Reason (optional)' : 'How you checked it'}
                rows={3}
                value={note}
                on={annotate}
                hint={left ? 'Why the plate stayed in place' : 'Measured from the scribed line'}
              />
              {!left && <p className="hint">Keep the original reading. Recheck the plate when practical.</p>}
              <button
                className="primary"
                disabled={!left && (!canAdjust || !valid(move) || !Number(move))}
                onClick={() => {
                  const previous = j.rows[adjust]
                  if (
                    left &&
                    previous.adjustment &&
                    !window.confirm('Replace the recorded movement with no adjustment?')
                  )
                    return
                  change(
                    {
                      ...j,
                      rows: j.rows.map((r, i) =>
                        i === adjust
                          ? {
                              ...r,
                              leftInPlace: left,
                              adjustment: left ? '' : String(Number(move) * (up ? 1 : -1)),
                              actionNote: note,
                            }
                          : r,
                      ),
                    },
                    left ? 'No adjustment made' : 'Movement recorded',
                  )
                  set(null)
                }}
              >
                Save action <Check />
              </button>
            </>
          )}
        </Panel>
      )}
    </div>
  )
}
export function SurveyView({
  j,
  register,
  change,
  report,
  setup,
}: {
  j: Survey
  register: Register
  change: Change
  report: () => void
  setup: () => void
}) {
  const station = register.stations.find(
    (t) => registerKey(t.number) === registerKey(j.station) && registerKey(t.name) === registerKey(j.site),
  )
  const issue = j.done ? (j.openingCheck ?? '') : openingWarning(j, register)
  const last = j.rows.at(-1)!,
    pending = last.role === 'change' && !last.bs,
    closed = last.role === 'close'
  const [reason, setReason] = useState('')
  const [edit, setEdit] = useState<number | null>(null)
  const [entry, setEntry] = useState(() => row({ type: 'SG' }))
  const [localOnly, setLocalOnly] = useState(false)
  const paused = useRef<Row | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const aim = () =>
    requestAnimationFrame(() => focusReading(form.current?.querySelector<HTMLInputElement>('.reading')))
  const [error, warn] = useState('')
  const s = reduceSurvey(j)
  const datums = displayDatums(s, localOnly)
  const draft = (fields: Partial<Row>) => {
    setEntry((v) => ({ ...v, ...fields }))
    warn('')
  }
  const begin = (r: Row) => {
    setEntry(r)
    setEdit(null)
    warn('')
  }
  const switchSight = (next: Row) => {
    if (
      entry.role === next.role &&
      (entry.role !== 'intermediate' ||
        (next.type === 'WL' && entry.type === 'WL') ||
        (!next.repeat && next.type !== 'WL' && entry.type !== 'WL' && !entry.repeat))
    )
      return
    if (
      (entry.is ||
        entry.fs ||
        entry.bs ||
        entry.water ||
        entry.offset ||
        (entry.role !== 'close' &&
          !entry.repeat &&
          (entry.name || entry.description || entry.mark || entry.low || entry.high))) &&
      !window.confirm('Discard the unbooked reading?')
    )
      return
    begin(next)
    aim()
  }
  const review = (i: number) => {
    if (i === 0) {
      setup()
      return
    }
    setReason('')
    paused.current = entry
    setEdit(i)
    setEntry({ ...j.rows[i] })
    warn('')
  }
  const back = pending && edit === null
  const r = back ? { ...last, bs: entry.bs } : entry
  const isFS = r.role === 'change' || r.role === 'close',
    key = back ? 'bs' : isFS ? 'fs' : 'is'
  const revised = edit === null ? '' : changedReadings(j.rows[edit], r, j.rows)
  const toGraduation = r.type === 'SG' && !back && !r.mark.trim()
  const action =
    edit !== null
      ? { label: 'Save changes', sound: 'reading' }
      : back
        ? { label: 'Save backsight', sound: 'backsight' }
        : r.role === 'close'
          ? { label: 'Close loop', sound: 'finish' }
          : isFS
            ? { label: 'Save foresight', sound: 'foresight' }
            : { label: 'Book reading', sound: 'reading' }
  const isWL = r.type === 'WL',
    derived = usesReference(r)
  const prior = edit != null ? j.rows.slice(0, edit) : j.rows
  const rows =
    edit != null
      ? j.rows.map((v, i) => (i === edit ? r : v))
      : back
        ? [...j.rows.slice(0, -1), r]
        : [...j.rows, r]
  const preview = reduceSurvey({ ...j, rows }).rows[edit ?? rows.length - 1]
  const previous =
    last.role === 'change' &&
    last.bs &&
    j.rows.at(-2)?.role === 'intermediate' &&
    j.rows.at(-2)?.type !== 'WL'
      ? j.rows.at(-2)
      : null
  const hi =
    Array.from(s.rows)
      .reverse()
      .find((a) => a.hi != null)?.hi ?? null
  const close = () =>
    switchSight({
      ...j.rows[0],
      id: uid(),
      role: 'close',
      correctionLog: undefined,
      bs: '',
      fs: '',
      description: 'Return to opening mark',
    })
  const cancel = () => {
    const keep = paused.current
    paused.current = null
    begin(keep ?? row())
  }
  const linked =
    !!r.repeat ||
    !!r.adjustment ||
    !!r.leftInPlace ||
    j.tieId === r.id ||
    j.rows.some((v) => v.ref === r.id || v.repeat === r.id)
  const doSave = () => {
    if (!derived && !valid(r[key])) return warn('Enter the staff reading in metres.')
    if (isWL && preview.warnings.includes('The water reading is outside the selected gauge range.'))
      return warn('The water reading is outside the selected gauge range.')
    if (isWL && r.method === 'staff' && !valid(r.water))
      return warn(
        'Enter the distance from the staff foot to the waterline. If they coincide, select At surface.',
      )
    if (
      isWL &&
      ((derived && !valid(r.water, r.method === 'gauge')) || !r.time || preview.levels[j.datum] === null)
    )
      return warn('Check the water reading, time and reference.')
    if (r.type === 'CTR' && ['estimated', 'measured'].includes(r.offsetKind) && !valid(r.offset, true))
      return warn('Enter the offset in millimetres or select Offset unknown.')
    if (
      r.type === 'SG' &&
      ((!!(r.stacked || r.low || r.high) && !valid(r.mark, true)) ||
        (r.mark && !valid(r.mark, true)) ||
        preview.warnings.some((v) => v.includes('range') || v.includes('interval')))
    )
      return warn('Check the graduation and plate range.')
    if (edit !== null && r.role === 'change' && j.rows[edit].bs && !valid(r.bs))
      return warn('Check the backsight on this change point.')
    if (!back && !derived && preview.contact[j.datum] === null)
      return warn('Complete the earlier setup first.')
    const booking = { ...r }
    if (edit !== null) {
      try {
        const log = correctionLog(j.rows[edit], revised, reason, j.zone)
        if (log) booking.correctionLog = log
      } catch (err) {
        return warn((err as Error).message)
      }
    }
    if (!back && !r.name.trim() && r.type === 'TMP') {
      let n = 1
      while (j.rows.some((v) => v.name === 'TP' + n)) n++
      booking.name = 'TP' + n
    }
    const booked = rows.map((v) => (v === r ? booking : v))
    change(
      { ...j, rows: booked, done: rows.at(-1)?.role === 'close' },
      back
        ? 'Backsight saved'
        : edit !== null
          ? 'Reading updated'
          : r.role === 'close'
            ? 'Loop closed'
            : undefined,
    )
    if (edit !== null) cancel()
    else {
      begin(row({ type: 'SG' }))
      if (r.role === 'close')
        requestAnimationFrame(() => {
          if (window.matchMedia('(max-width: 880px)').matches)
            document.querySelector('.results')?.scrollIntoView({ block: 'start', behavior: 'instant' })
          else window.scrollTo({ top: 0, behavior: 'instant' })
        })
      else if (isFS || window.matchMedia('(pointer: fine)').matches) aim()
      else
        requestAnimationFrame(() => {
          // Retain the last row and the next action without pulling the sheet to the top.
          const modes = document.querySelector('.bookside .modes')
          if (modes && modes.getBoundingClientRect().bottom < 0)
            modes.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        })
    }
  }
  function remove() {
    if (window.confirm('Remove the last reading? The earlier entries will remain.')) {
      change({ ...j, rows: j.rows.slice(0, -1), done: false }, 'Last reading removed')
      cancel()
    }
  }
  const graduationAlert = toGraduation && error.startsWith('Enter the graduation sighted')
  const content = (
    <form
      ref={form}
      className="group booking-form"
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
        if (e.target instanceof HTMLInputElement && toGraduation && e.target.classList.contains('reading')) {
          e.preventDefault()
          focusReading(e.currentTarget.querySelector<HTMLInputElement>('.graduation'))
        } else if (
          e.target instanceof HTMLInputElement &&
          toGraduation &&
          e.target.classList.contains('graduation')
        ) {
          e.preventDefault()
          warn(
            'Enter the graduation sighted. If it is unknown, select ' +
              action.label +
              ' to save the sight alone.',
          )
          const input = e.target
          requestAnimationFrame(() => {
            if (document.activeElement === input) focusReading(input)
          })
        } else if (e.target instanceof HTMLTextAreaElement && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          e.currentTarget.requestSubmit()
        } else if (
          e.target instanceof HTMLInputElement &&
          e.target.classList.contains('reading') &&
          r.method === 'staff' &&
          isWL
        ) {
          e.preventDefault()
          focusReading(e.currentTarget.querySelector<HTMLInputElement>('.waterline'))
        }
      }}
      onSubmit={(e) => {
        e.preventDefault()
        doSave()
      }}
    >
      {back ? (
        <div>
          <h3>Backsight on {rowName(last)}</h3>
          <p className="hint">Leave the staff in place. Move the level. Take a backsight on the same spot.</p>
          <details className="how">
            <summary>Example of a change point</summary>
            <InspectArt kind="change" />
          </details>
        </div>
      ) : r.role === 'close' ? (
        <div className="line">
          <Flag />
          <h3>Close on {rowName(r)}</h3>
        </div>
      ) : (
        <>
          <div className="pair point-pair">
            <Pick
              locked={linked}
              label="Point type"
              options={Object.fromEntries(
                Object.entries(points)
                  .filter(([k]) => r.role !== 'change' || k !== 'WL')
                  .map(([k, v]) => [k, k + ' · ' + v]),
              )}
              value={r.type}
              on={(v) => {
                if (
                  (r.water || r.mark || r.low || r.high || r.ref || r.offset || r.device || r.stacked) &&
                  !window.confirm('Change point type and clear its method and offsets?')
                )
                  return
                setEntry({
                  ...row({
                    role: r.role,
                    id: r.id,
                    type: v as Point,
                    bs: r.bs,
                    fs: r.fs,
                    is: r.is,
                    name: r.name,
                    description: r.description,
                  }),
                  method: v === 'WL' ? 'surface' : 'staff',
                  time: v === 'WL' ? hhmm(j.zone) : '',
                })
                warn('')
              }}
            />
            <Field
              label="Point name"
              value={r.name}
              on={(name) => draft({ name, verified: false })}
              placeholder={gaugeName(r) || (r.type === 'TMP' ? 'Automatic' : 'Optional')}
            />
          </div>
          {station && !!station.marks.length && !linked && Object.hasOwn(markTypes, r.type) && (
            <MarkPicker
              s={station}
              reg={register}
              selected={station.marks.find((m) => registerKey(m.name) === registerKey(r.name))}
              choose={(m) => {
                draft({
                  name: m?.name ?? '',
                  description: m?.description ?? '',
                  verified: false,
                  type: m?.type ?? r.type,
                })
              }}
            />
          )}
          {r.repeat && <p className="hint">Repeat sight on {rowName(r)}</p>}
        </>
      )}
      {isWL && <WaterMethod r={r} set={draft} />}
      {graduationAlert && (
        <p role="alert" className="error" id="graduation-alert">
          {error}
        </p>
      )}
      {!derived && (
        <div
          className={
            (r.type === 'SG' && !back) || (isWL && r.method === 'staff') ? 'pair readings' : 'readingwrap'
          }
        >
          <Field
            num
            className="reading"
            label={
              back
                ? 'Backsight'
                : r.role === 'close'
                  ? 'Closing foresight'
                  : isFS
                    ? 'Foresight'
                    : isWL
                      ? 'Level sight'
                      : 'Intermediate sight'
            }
            value={r[key]}
            enterKeyHint={toGraduation || (isWL && r.method === 'staff') ? 'next' : 'done'}
            unit="m"
            on={(v) => draft({ [key]: v })}
          />
          {isWL && r.method === 'staff' && (
            <Field
              label="Water above staff foot (m)"
              className="waterline"
              num
              enterKeyHint="done"
              value={r.water}
              on={(water) => draft({ water })}
            />
          )}
          {r.type === 'SG' && !back && (
            <Field
              label="Graduation sighted"
              num
              signed
              unit="m"
              className="graduation"
              aria-invalid={graduationAlert || undefined}
              aria-errormessage={graduationAlert ? 'graduation-alert' : undefined}
              enterKeyHint="done"
              value={r.mark}
              on={(mark) => draft({ mark })}
            />
          )}
        </div>
      )}
      {edit !== null && r.role === 'change' && j.rows[edit].bs && (
        <Field num label="Backsight" unit="m" value={r.bs} on={(bs) => draft({ bs })} />
      )}
      {!back && r.role !== 'close' && (
        <>
          <PointFields r={r} set={draft} j={j} prior={prior} />
          {Object.hasOwn(markTypes, r.type) && (
            <Tick label="Mark verified" checked={r.verified} on={(verified) => draft({ verified })} />
          )}
          <div className="row-notes">
            <Notes
              key={r.id}
              label="Remarks"
              value={r.description}
              on={(description) => draft({ description })}
              hint="Contact and location"
            />
          </div>
        </>
      )}
      {edit !== null && j.rows[edit].correctionLog && (
        <p className="correction">{j.rows[edit].correctionLog}</p>
      )}
      {revised && (
        <div className="group">
          <p className="hint">{revised}</p>
          <Field
            label="Reason for correction"
            required
            value={reason}
            on={(v) => {
              setReason(v)
              warn('')
            }}
          />
        </div>
      )}
      {isWL && r.method === 'staff' && preview.contact[datums[0]] != null && (
        <p className="shoe-math">
          Staff foot RL {metre(preview.contact[datums[0]], datums[0])}
          {valid(r.water) ? ' + ' + r.water + ' m' : ' + waterline'}
          {valid(r.water) && Number(r.water) === 0 && '. Check that the staff foot was at the surface.'}
        </p>
      )}
      {preview.levels[j.datum] != null && (
        <div className="calc live-result" aria-live="polite">
          <span>{back ? 'Height of instrument' : isWL ? 'Water surface RL' : 'Reduced level'}</span>
          {back ? (
            <b>{metre(preview.hi, j.datum)}</b>
          ) : (
            <div>
              {datums.map((d) => (
                <b key={d}>{metre(preview.levels[d], d)}</b>
              ))}
            </div>
          )}
        </div>
      )}
      {preview.repeatDiff != null && (
        <p className={Math.abs(preview.repeatDiff) > 1 ? 'alerttext' : 'hint'}>
          Repeat difference {mm(preview.repeatDiff)}
          {Math.abs(preview.repeatDiff) > 1 ? '. Check the setup.' : ''}
        </p>
      )}
      {error && !graduationAlert && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="line bookaction">
        {(edit !== null || r.role === 'close' || r.repeat) && (
          <button type="button" className="secondary" data-sound="back" onClick={cancel}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="primary grow"
          disabled={!!revised && !reason.trim()}
          data-sound={action.sound}
        >
          {action.label}
          <Check size={19} />
        </button>
      </div>
      {edit === j.rows.length - 1 && (
        <button type="button" className="danger" onClick={remove}>
          Remove last reading
        </button>
      )}
    </form>
  )
  return (
    <>
      <div className="runlayout">
        <div className="bookside">
          {!closed && issue && (
            <button className="mark-warning" onClick={setup}>
              <TriangleAlert />
              <span>{issue}</span>
              <ChevronRight />
            </button>
          )}
          <div className="summaryline">
            <span>
              {s.changes + 1} {s.changes ? 'setups' : 'setup'}
            </span>
            <b>
              {closed ? 'Misclose ' + mm(s.misclose) : back ? 'Change of setup' : 'HI ' + metre(hi, j.datum)}
            </b>
          </div>
          {!closed && !back && (
            <div className="modes">
              <button
                className={cn(entry.role === 'intermediate' && entry.type !== 'WL' && 'chosen')}
                onClick={() => switchSight(row())}
              >
                <Plus />
                Sight
              </button>
              <button
                className={cn(entry.role === 'change' && 'chosen')}
                onClick={() => switchSight(row({ role: 'change', type: 'TMP' }))}
              >
                <ArrowRightLeft />
                Change
              </button>
              <button className={cn(entry.role === 'close' && 'chosen')} onClick={close}>
                <Flag />
                Close
              </button>
            </div>
          )}
          {s.datums.length > 1 && s.datums.includes('LGH') && (
            <div className="datum-switch">
              <span>GD · Gauge datum</span>
              <button
                type="button"
                className="textaction"
                aria-pressed={localOnly}
                onClick={() => setLocalOnly(!localOnly)}
              >
                {localOnly ? 'Show all RLs' : 'GD only'}
              </button>
            </div>
          )}
          <Sheet j={j} s={s} datums={datums} edit={review} />
          {!closed && !issue && !j.rows[0].verified && j.datum !== 'ASS' && (
            <p className="hint ref-check">Opening mark and datum unverified</p>
          )}
          <div className="line sheetfoot">
            {!closed && !back && (
              <>
                <button
                  className="textaction"
                  aria-pressed={entry.type === 'WL'}
                  onClick={() => switchSight(row({ type: 'WL', method: 'surface', time: hhmm(j.zone) }))}
                >
                  <Droplets />
                  Water level
                </button>
                {previous && (
                  <button
                    className="textaction"
                    onClick={() =>
                      switchSight({
                        ...previous,
                        id: uid(),
                        repeat: previous.id,
                        correctionLog: undefined,
                        is: '',
                        bs: '',
                        fs: '',
                        leftInPlace: undefined,
                        adjustment: '',
                        actionNote: '',
                      })
                    }
                  >
                    <RotateCcw />
                    Recheck
                  </button>
                )}
              </>
            )}
            {!closed && j.rows.length > 1 && (
              <Icon className="push" label="Remove last reading" onClick={remove}>
                <Undo2 />
              </Icon>
            )}
          </div>
          {closed && (
            <button className="primary widebutton" onClick={report}>
              <FileDown />
              Export report
            </button>
          )}
        </div>
        {closed ? (
          <Results issue={issue} j={j} s={s} datums={datums} change={change} edit={review} />
        ) : (
          <section className="entry">{edit === null && content}</section>
        )}
      </div>
      {edit != null && (
        <Panel title={'Reading ' + (edit + 1)} close={cancel}>
          {content}
        </Panel>
      )}
    </>
  )
}
