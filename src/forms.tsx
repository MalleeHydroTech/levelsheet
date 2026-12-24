import { correctionLog, openingChange } from './corrections'
import { useState } from 'react'
import { StationFields } from './RegisterPanel'
import { openingWarning, applyMark, equipmentName, key, markTypes, remember, type Register } from './register'
import { InspectArt } from './Illustrations'
import { Updates } from './Updates'
import { playTap, useButtonSounds } from './sounds'
import { cn } from './ui/utils'
import { ArrowRight, FileDown, FileUp, Check, Maximize2 } from 'lucide-react'
import type { Job, Profile, Survey, PegTest, Datum, Shot } from './model'
import { datums, zones, when, rowName, hhmm, fmt, mm, nextTest } from './data'
import { reduceTest } from './engine'
import {
  Panel,
  Icon,
  Field,
  Pick,
  Tick,
  Notes,
  Disclosure,
  Messages,
  Status,
  Limits,
  policyOK,
  valid,
} from './controls'
const zoneNames = Object.fromEntries(
  Object.entries(zones).map(([k, v]) => [k, k + ' (UTC+' + Math.floor(v / 60) + (v % 60 ? ':30' : '') + ')']),
)
export function JobDetails({
  job,
  save,
  close,
  jobs,
  isNew,
  register,
}: {
  register: Register
  job: Job
  save: (j: Job, reg: Register) => void
  close: () => void
  jobs: Job[]
  isNew: boolean
}) {
  const [j, set] = useState(job),
    [error, warn] = useState('')
  const [reason, setReason] = useState('')
  const changed = !isNew && job.kind === 'survey' && j.kind === 'survey' ? openingChange(job, j) : ''
  const [pin, setPin] = useState(false),
    [saveMark, setSaveMark] = useState(false),
    [saveGear, setSaveGear] = useState(false)
  const update = (patch: Partial<Job>) => {
    set({ ...j, ...patch } as Job)
    warn('')
  }
  const field = (k: keyof Job) => ({ value: String(j[k]), on: (v: string) => update({ [k]: v }) })
  const run = j.kind === 'survey',
    r = run ? j.rows[0] : null
  const tests = jobs
    .filter((t) => t.kind === 'test' && !t.practice && t.serial.trim() && t.done)
    .sort((a, b) => b.date.localeCompare(a.date)) as PegTest[]
  const instruments = new Map(
    [...tests].reverse().map((t) => [key(t.serial), { serial: t.serial, name: t.instrument }]),
  )
  for (const i of register.instruments)
    instruments.set(key(i.serial), { serial: i.serial, name: equipmentName(i) })
  const gear = register.instruments.find((i) => key(i.serial) === key(j.serial))
  const station =
    run && j.station ? register.stations.find((s) => key(s.number) === key(j.station)) : undefined
  const registeredMark = station?.marks.find((m) => key(m.name) === key(r?.name ?? ''))
  const warning = run ? (!isNew && j.done && !changed ? j.openingCheck : openingWarning(j, register)) : ''
  const selectedGear = gear && key(equipmentName(gear)) === key(j.instrument) ? gear : undefined
  const last = tests.find(
    (t) =>
      key(t.serial) === key(j.serial) &&
      key(t.instrument) === key(j.instrument) &&
      t.date <= j.date &&
      t.id !== j.id,
  )
  const due = last ? nextTest(last.date, j.policy.months) : null
  const start = (patch: Partial<Survey['rows'][0]>) => {
    if (run && r)
      update({
        rows: j.rows.map((a, i) =>
          !i
            ? { ...r, ...patch }
            : a.role === 'close'
              ? {
                  ...a,
                  name: patch.name ?? a.name,
                  type: patch.type ?? a.type,
                  verified: patch.verified ?? a.verified,
                }
              : a,
        ),
      })
  }
  function submit() {
    if (!j.date) return warn('Select the field date.')
    if (isNew && gear && !selectedGear)
      return warn('Check the registered make and model for this serial number.')
    if (!policyOK(j.policy)) return warn('Check the limits and reminder interval.')
    if (run && r) {
      if (
        registeredMark?.blocked &&
        (isNew || job.station !== j.station || job.kind !== 'survey' || job.rows[0].name !== r.name)
      )
        return warn('Do not use this mark. Select a different opening mark.')
      if (!r.name.trim() || !valid(j.opening, true) || !valid(r.bs))
        return warn('Enter the opening mark, its level and the backsight.')
      if (j.zero && !valid(j.zero, true)) return warn('Check the gauge zero in mAHD.')
      if (j.tieId && (!valid(j.tieValue, true) || !j.tieNote.trim()))
        return warn('Enter the level and source for the datum connection.')
      if ((j.logger || j.loggerTime) && (!valid(j.logger, true) || !j.loggerTime))
        return warn('Enter the logger reading and its observation time, or clear both.')
    } else if (!j.serial.trim() || !j.instrument.trim())
      return warn('Enter the make, model and serial number for this test.')
    if (j.kind === 'test' && j.mode === 'stadia' && (!valid(j.factor) || Number(j.factor) <= 0))
      return warn('Enter a positive stadia factor.')
    try {
      const details =
        j.kind === 'survey'
          ? {
              ...j,
              registeredOpening:
                !!registeredMark ||
                (isNew && saveMark) ||
                (!isNew &&
                  job.kind === 'survey' &&
                  job.registeredOpening &&
                  job.station === j.station &&
                  job.rows[0].name === j.rows[0].name),
            }
          : j
      const next = isNew
        ? remember(register, j, saveMark && !registeredMark, saveGear && !gear, pin && !!registeredMark)
        : register
      if (changed && job.kind === 'survey' && j.kind === 'survey') {
        const log = correctionLog(job.rows[0], changed, reason, j.zone)
        save(
          {
            ...j,
            registeredOpening: details.kind === 'survey' && details.registeredOpening,
            rows: j.rows.map((a, i) => (i === 0 ? { ...a, correctionLog: log } : a)),
          },
          next,
        )
      } else
        save(
          j.kind === 'test' ? { ...j, done: j.done && reduceTest(j).verdict !== 'incomplete' } : details,
          next,
        )
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Check the register details.')
    }
  }
  return (
    <Panel title={isNew ? (run ? 'New level run' : 'New two-peg test') : 'Survey details'} close={close}>
      <form
        className="group"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {run && r && (
          <>
            <StationFields
              j={j}
              reg={register}
              update={update}
              isNew={isNew}
              rememberMark={saveMark}
              setRememberMark={setSaveMark}
              makePrimary={pin}
              setPrimary={setPin}
            />
            <div className={r.type === 'BM' ? 'pair' : 'pair long-mark'}>
              <Field
                label="Opening mark"
                placeholder="BM1"
                value={r.name}
                on={(name) => {
                  setPin(false)
                  setSaveMark(false)
                  const found = station?.marks.find((m) => key(m.name) === key(name))
                  if (isNew && station && found && !found.blocked) {
                    update(applyMark(j, station, found))
                  } else if (isNew && registeredMark) {
                    update({
                      opening: '',
                      rows: j.rows.map((a, i) => (i ? a : { ...a, name, description: '', verified: false })),
                    })
                  } else start({ name, verified: false })
                }}
              />
              <Pick
                label="Mark type"
                options={markTypes}
                value={r.type}
                locked={!!(isNew && registeredMark)}
                on={(v) => start({ type: v as keyof typeof markTypes, verified: false })}
              />
            </div>
            <div className="pair reference-datum">
              <Field
                label="Reference mark RL"
                num
                signed
                unit="m"
                placeholder={j.datum === 'ASS' ? '100.000' : '0.000'}
                value={j.opening}
                on={(opening) =>
                  update({
                    opening,
                    rows: j.rows.map((a, i) =>
                      i === 0 || a.role === 'close' ? { ...a, verified: false } : a,
                    ),
                  })
                }
              />
              <Pick
                label="Datum"
                value={j.datum}
                options={{ LGH: datums.LGH, AHD: 'AHD', ASS: 'Assumed' }}
                on={(v) => {
                  update({
                    datum: v as Datum,
                    opening:
                      isNew && registeredMark && !registeredMark.blocked
                        ? registeredMark.levels[v as Datum]
                        : '',
                    tieId: '',
                    tieNote: '',
                    tieValue: '',
                    rows: j.rows.map((a, i) =>
                      i === 0 || a.role === 'close' ? { ...a, verified: false } : a,
                    ),
                  })
                }}
              />
            </div>
            {warning && (
              <p className="mark-warning" role="status">
                {warning}
              </p>
            )}
            {j.datum !== 'ASS' && (
              <div className="verify-mark">
                <Tick
                  label={markTypes[r.type as keyof typeof markTypes] + ' verified'}
                  checked={r.verified}
                  on={(verified) => start({ verified })}
                />
                <p className="hint">
                  Confirm the {markTypes[r.type as keyof typeof markTypes]?.toLowerCase()} name, RL and datum
                  are correct.
                </p>
              </div>
            )}
            <Field
              num
              label="Opening backsight"
              unit="m"
              value={r.bs}
              placeholder="0.000"
              on={(bs) => start({ bs })}
            />
            {r.correctionLog && <p className="correction">{r.correctionLog}</p>}
            {changed && (
              <>
                <p className="hint">{changed}</p>
                <Field label="Reason for correction" required value={reason} on={setReason} />
                {changed.includes('Gauge zero') && (
                  <p className="hint">Include the source of the new gauge zero.</p>
                )}
              </>
            )}
            <Notes
              label="Mark description"
              hint="Top of brass pin, 2 m west of hut"
              value={r.description}
              on={(description) => start({ description })}
            />
            <Disclosure title={j.zero ? 'Gauge zero ' + j.zero + 'mAHD' : 'Gauge zero and datum connection'}>
              <Field
                num
                signed
                label="Gauge zero"
                unit="mAHD"
                value={j.zero}
                placeholder="Unknown"
                on={(zero) =>
                  update({
                    zero,
                    rows: j.rows.map((a) =>
                      a.role === 'start' || a.role === 'close' ? { ...a, verified: false } : a,
                    ),
                  })
                }
              />
              <p className="hint">
                Enter the AHD level of the 0.000 m graduation. Leave it blank if unknown.
              </p>
              <details className="how">
                <summary>How the levels connect</summary>
                <InspectArt kind="datum" />
                <p>
                  In this example, 3.500mGD plus 72.000 m gives 75.500mAHD. For an assumed datum, first
                  identify a surveyed point with a known RL.
                </p>
              </details>
              <Pick
                label="Point with a known level"
                value={j.tieId}
                on={(tieId) => update({ tieId, tieValue: '', tieNote: '' })}
                options={{
                  '': 'No connection',
                  ...Object.fromEntries(
                    j.rows
                      .filter((a) => a.role !== 'close' && a.type !== 'WL')
                      .map((a) => [a.id, j.rows.indexOf(a) + 1 + '. ' + rowName(a)]),
                  ),
                }}
              />
              {j.tieId && (
                <>
                  <div className="pair">
                    <Field
                      num
                      signed
                      label="Assigned RL"
                      unit="m"
                      value={j.tieValue}
                      on={(tieValue) => update({ tieValue })}
                    />
                    <Pick
                      label="New datum"
                      value={j.tieDatum}
                      on={(v) => update({ tieDatum: v as 'AHD' | 'LGH', tieValue: '', tieNote: '' })}
                      options={{ LGH: datums.LGH, AHD: datums.AHD }}
                    />
                  </div>
                  <Field
                    label="Source of connection"
                    value={j.tieNote}
                    on={(tieNote) => update({ tieNote })}
                  />
                </>
              )}
            </Disclosure>
            <Disclosure title="Logger reading">
              <div className="pair">
                <Field
                  label="Logger height"
                  num
                  signed
                  unit="m"
                  value={j.logger}
                  on={(logger) => update({ logger, loggerTime: logger ? j.loggerTime || hhmm(j.zone) : '' })}
                />
                <Field
                  label={'Time ' + j.zone}
                  type="time"
                  value={j.loggerTime}
                  on={(loggerTime) => update({ loggerTime })}
                />
              </div>
              <Pick
                label="Logger datum"
                value={j.loggerDatum}
                on={(v) => update({ loggerDatum: v as Datum })}
                options={datums}
              />
            </Disclosure>
          </>
        )}
        {!run && (
          <>
            <Pick
              label="How will you measure the sights?"
              value={j.mode}
              on={(v) => update({ mode: v as PegTest['mode'] })}
              options={{
                digital: 'Digital level',
                stadia: 'Optical level with stadia',
                tape: 'Tape measurement',
              }}
            />
            {j.mode === 'stadia' && (
              <Field label="Stadia factor" num value={j.factor} on={(factor) => update({ factor })} />
            )}
          </>
        )}
        <Disclosure title="Instrument and field details" open={!run}>
          {instruments.size > 0 && (
            <Pick
              label="Select instrument"
              options={Object.fromEntries([
                ['', 'Enter manually'],
                ...[...instruments].map(([id, t]) => [id, t.name + ' · ' + t.serial]),
              ])}
              value={
                instruments.has(key(j.serial)) &&
                key(instruments.get(key(j.serial))!.name) === key(j.instrument)
                  ? key(j.serial)
                  : ''
              }
              on={(id) => {
                const entry = instruments.get(id)
                const method = register.instruments.find((i) => key(i.serial) === id)?.method
                setSaveGear(false)
                update({
                  serial: entry?.serial || '',
                  instrument: entry?.name || '',
                  ...(isNew && !run && j.mode !== 'tape' && method
                    ? { mode: method === 'digital' ? 'digital' : 'stadia' }
                    : {}),
                })
              }}
            />
          )}
          <div className="pair">
            <Field label="Make and model" {...field('instrument')} placeholder="Sokkia SDL50" />
            <Field label="Serial number" {...field('serial')} />
          </div>
          {isNew && !gear && j.serial.trim() && j.instrument.trim() && (
            <Tick label="Save instrument to register" checked={saveGear} on={setSaveGear} />
          )}
          {gear && !selectedGear && (
            <p className="error">
              This serial number belongs to {equipmentName(gear)}. Check the make and model.
            </p>
          )}
          {selectedGear?.calibration && (
            <p className="hint">Last calibration {when(selectedGear.calibration)}.</p>
          )}
          {selectedGear?.test && (!last || selectedGear.test > last.date) && (
            <p className="hint">Last test in register {when(selectedGear.test)}. Result unknown.</p>
          )}
          {last && (
            <p className="hint">
              Last test {when(last.date)}.{' '}
              {reduceTest(last).verdict === 'fail'
                ? 'Outside tolerance.'
                : reduceTest(last).verdict === 'incomplete'
                  ? 'Test incomplete.'
                  : due && due <= Date.parse(j.date)
                    ? 'Two-peg test due.'
                    : 'Within tolerance.'}
            </p>
          )}
          <Field label="Observer" {...field('observer')} />
          <div className="pair">
            <Field label="Date" type="date" {...field('date')} />
            <Pick
              label="Standard time"
              options={zoneNames}
              {...field('zone')}
              on={(zone) => {
                if (
                  j.kind === 'survey' &&
                  (j.loggerTime || j.rows.some((r) => r.time)) &&
                  !window.confirm(
                    'Keep the existing clock readings and change their time zone to ' +
                      zone +
                      '? Only do this to correct a zone entered in error.',
                  )
                )
                  return
                update({ zone })
              }}
            />
          </div>
          {!run && <Field label="Location" {...field('site')} />}
        </Disclosure>
        <Disclosure title="Survey policy">
          <Limits p={j.policy} kind={j.kind} on={(policy) => update({ policy })} />
        </Disclosure>
        <Notes label="Field notes" hint="Optional" {...field('notes')} />
        <div className="formfoot">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" type="submit" data-sound={isNew ? 'start' : 'tap'}>
            {isNew ? (run ? 'Start run' : 'Start test') : 'Save details'}
            <ArrowRight />
          </button>
        </div>
      </form>
    </Panel>
  )
}
function SightPlan({
  a,
  b,
  span,
  first,
}: {
  a: number | null
  b: number | null
  span: number | null
  first: boolean
}) {
  const [inspect, enlarge] = useState(false)
  // Diagram only. Clamp the short leg to keep all three stations distinct on a phone.
  const outside = !!(!first && span && a && b && Math.abs(Math.abs(a - b) - span) < Math.abs(a + b - span))
  const nearB = !!(a && b && a > b)
  const ratio = a && b ? a / (a + b) : first ? 0.5 : 0.17
  const pos = outside ? (nearB ? 84 : 16) : Math.max(24, Math.min(76, 100 * ratio))
  const stationA = outside && !nearB ? 38 : 4
  const stationB = outside && nearB ? 62 : 96
  return (
    <>
      <div
        className="sight-plan"
        role="img"
        aria-label={
          first
            ? 'Level between two graduated survey staffs'
            : 'Level ' + (outside ? 'beyond ' : 'near ') + (nearB ? 'peg B' : 'peg A')
        }
      >
        <div
          className="sight-rule"
          style={{ left: Math.min(stationA, pos) + '%', right: 100 - Math.max(stationB, pos) + '%' }}
        />
        <img className="tripod" src="./art/mounted.png" alt="" style={{ left: pos + '%' }} />
        {[stationA, stationB].map((x, i) => (
          <div key={i} className="peg" style={{ left: x + '%' }}>
            <img src="./art/rod.png" alt="" />
            <span aria-hidden="true" />
          </div>
        ))}
      </div>
      <div className="dimensions">
        <b>A{a ? '  ' + fmt(a, 2) + ' m' : ''}</b>
        <Icon label="Enlarge the level and tripod" onClick={() => enlarge(true)}>
          <Maximize2 />
        </Icon>
        <b>B{b ? '  ' + fmt(b, 2) + ' m' : ''}</b>
      </div>
      {inspect && (
        <Panel title="Sokkia SDL50" close={() => enlarge(false)}>
          <img
            className="mounted-detail"
            src="./art/mounted.png"
            alt="Side view of an SDL50 digital level on a survey tripod"
          />
        </Panel>
      )}
    </>
  )
}
export function TestView({
  j,
  save,
  report,
}: {
  j: PegTest
  save: (j: Job, note?: string) => void
  report: () => void
}) {
  const result = reduceTest(j),
    [part, choose] = useState(
      j.done ? 2 : result.delta1 !== null && result.distances.slice(0, 2).every(Boolean) ? 1 : 0,
    ),
    [tried, check] = useState(false)
  const first = part === 0,
    stage = part * 2
  const change = (i: number, k: keyof Shot, v: string) =>
    save({ ...j, done: false, shots: j.shots.map((a, n) => (i === n ? { ...a, [k]: v } : a)) })
  const all = [0, 1, 2, 3].every((i) => result.distances[i] !== null && valid(j.shots[i].reading))
  function next() {
    check(true)
    if (first && (!result.distances.slice(0, 2).every(Boolean) || result.delta1 === null)) return
    if (!first && !all) return
    choose(part + 1)
    check(false)
    if (!first) save({ ...j, done: result.verdict !== 'incomplete' }, 'Test saved')
    window.scrollTo(0, 0)
  }
  const da = result.distances[stage],
    db = result.distances[stage + 1]
  return (
    <div className="runlayout test">
      <section className="bookside">
        <div className="modes">
          {['Setup 1', 'Setup 2', 'Result'].map((v, i) => (
            <button
              key={v}
              className={cn(part === i && 'chosen')}
              onClick={() => {
                choose(i)
                check(false)
              }}
            >
              {v}
            </button>
          ))}
        </div>
        {part < 2 && (
          <div className="pegplan">
            <h2>{first ? 'Balance the sights' : 'Move near one peg'}</h2>
            <p>
              {first
                ? 'Set up midway. Aim for 50 m between pegs.'
                : 'Move along the line. Keep both pegs fixed. Read A, then B again.'}
            </p>
            <SightPlan a={da ?? null} b={db ?? null} first={first} span={result.span} />
          </div>
        )}
        <div className="sheet">
          <table>
            <thead>
              <tr>
                <th>Setup</th>
                <th>Peg A</th>
                <th>Peg B</th>
                <th>A - B</th>
              </tr>
            </thead>
            <tbody>
              {[0, 1].map((i) => (
                <tr key={i} className={part === i ? 'change' : ''} onClick={() => choose(i)}>
                  <td>
                    <button type="button" className="cell" onClick={() => choose(i)}>
                      Setup {i + 1}
                    </button>
                  </td>
                  {[0, 1].map((k) => (
                    <td key={k}>
                      {j.shots[i * 2 + k].reading}
                      <small>
                        {result.distances[i * 2 + k] ? fmt(result.distances[i * 2 + k], 2) + ' m' : ''}
                      </small>
                    </td>
                  ))}
                  <td>{fmt(i === 0 ? result.delta1 : result.delta2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {part < 2 ? (
        <form
          key={part}
          className="group entry"
          onSubmit={(e) => {
            e.preventDefault()
            next()
          }}
        >
          {[stage, stage + 1].map((i, n) => {
            const a = j.shots[i],
              peg = n ? 'B' : 'A'
            function f(k: keyof Shot, label: string) {
              return (
                <Field
                  num
                  value={a[k]}
                  on={(v) => change(i, k, v)}
                  label={label + ' ' + peg}
                  placeholder="0.000"
                  unit="m"
                />
              )
            }
            return (
              <div key={i} className="group">
                {j.mode === 'stadia' && <h3>Peg {peg}</h3>}
                {j.mode === 'stadia' ? (
                  <>
                    {f('upper', 'Upper hair')}
                    {f('reading', 'Centre hair')}
                    {f('lower', 'Lower hair')}
                    <span className="hint">Distance {fmt(result.distances[i], 2) || 'unknown'} m</span>
                  </>
                ) : (
                  <div className="pair">
                    {f('reading', 'Reading')}
                    {f('distance', 'Distance')}
                  </div>
                )}
              </div>
            )
          })}
          <Messages
            messages={tried ? result.warnings.filter((t) => !first || !/A2|B2|setup 2/.test(t)) : []}
          />
          <button className="primary testsubmit" data-sound="reading">
            {first ? 'Next setup' : 'Check test'}
            <ArrowRight />
          </button>
        </form>
      ) : (
        <div className="results group">
          <Status v={result.verdict} />
          <h2>
            {result.normalised === null
              ? 'Check sightings'
              : mm(result.normalised) + ' per ' + j.policy.per + ' m'}
          </h2>
          <dl>
            {[
              ['Limit', j.policy.rate + ' mm per ' + j.policy.per + ' m'],
              ['Peg separation', result.span === null ? 'Unknown' : fmt(result.span, 2) + ' m'],
              ['Difference', mm(result.discrepancy)],
              ['Change in sight imbalance', result.effective === null ? '' : fmt(result.effective, 2) + ' m'],
            ].map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
          <Messages messages={result.warnings} />
          {result.verdict === 'fail' && (
            <p className="error">Repeat the check. Follow your survey policy before using this level.</p>
          )}
          {!j.done && result.verdict !== 'incomplete' && (
            <button
              className="primary"
              data-sound="finish"
              onClick={() => save({ ...j, done: true }, 'Test saved')}
            >
              Finish test
              <Check />
            </button>
          )}
          <button className="secondary" onClick={report}>
            <FileDown />
            Export report
          </button>
        </div>
      )}
    </div>
  )
}
export function Settings({
  prefs,
  save,
  close,
  backup,
  install,
  allowUpdates,
  restoreBackup,
}: {
  restoreBackup?: () => void
  allowUpdates: boolean
  prefs: Profile
  save: (p: Profile) => void
  close: () => void
  backup: () => void
  install?: () => void
}) {
  const [p, set] = useState(prefs),
    [err, error] = useState('')
  useButtonSounds(p.sound)
  function update(patch: Partial<Profile>) {
    set((v) => ({ ...v, ...patch }))
  }
  async function logo(f: File) {
    try {
      if (f.size > 4000000 || !['image/png', 'image/jpeg'].includes(f.type)) throw Error()
      const bmp = await createImageBitmap(f)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 540 / bmp.width, 220 / bmp.height)
      canvas.width = Math.round(bmp.width * scale)
      canvas.height = Math.round(bmp.height * scale)
      canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
      bmp.close()
      update({ logo: canvas.toDataURL() })
      error('')
    } catch {
      error('Select a PNG or JPEG up to 4 MB.')
    }
  }
  return (
    <Panel title="Settings" close={close}>
      {allowUpdates && <Updates unsaved={p !== prefs} />}
      <Field label="Observer" value={p.observer} on={(observer) => update({ observer })} />
      <Field label="Organisation" value={p.organisation} on={(organisation) => update({ organisation })} />
      <div className="line">
        {p.logo && <img src={p.logo} className="logo" alt="Report logo" />}
        <label className="filebutton">
          {p.logo ? 'Replace' : 'Add report logo'}
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) logo(f)
            }}
          />
        </label>
        {p.logo && (
          <button className="minor" onClick={() => update({ logo: '' })}>
            Remove
          </button>
        )}
      </div>
      <Pick label="Local standard time" value={p.zone} options={zoneNames} on={(zone) => update({ zone })} />
      <Disclosure title="Survey policy">
        <Limits p={p.policy} on={(policy) => update({ policy })} />
      </Disclosure>
      <Tick
        label="Button sounds"
        checked={p.sound}
        on={(sound) => {
          update({ sound })
          if (sound) playTap()
        }}
      />
      {'vibrate' in navigator && (
        <Tick label="Haptic feedback" checked={p.haptic} on={(haptic) => update({ haptic })} />
      )}
      <small>Survey policy changes apply to new records.</small>
      {err && <p role="alert">{err}</p>}
      <button
        className="primary"
        onClick={() =>
          policyOK(p.policy) ? save(p) : error('Check the survey limits and reminder interval.')
        }
      >
        Save settings
        <Check />
      </button>
      <Disclosure title="Back up and restore">
        <p className="hint">
          A JSON backup includes all saved surveys, two-peg tests, settings and the register. Keep a copy
          outside this browser.
        </p>
        <div className="backup-actions">
          <button className="secondary compact" onClick={backup}>
            <FileDown aria-hidden="true" size={17} />
            Back up all
          </button>
          <button
            className="secondary compact"
            onClick={restoreBackup}
            disabled={!restoreBackup || p !== prefs}
          >
            <FileUp aria-hidden="true" size={17} />
            Restore backup
          </button>
        </div>
        {p !== prefs ? (
          <p className="hint">
            Save your settings before you restore a backup. A backup only includes saved settings.
          </p>
        ) : (
          !restoreBackup && (
            <p className="hint">Return to the field book after you save your work to restore a backup.</p>
          )
        )}
      </Disclosure>
      <Disclosure title="This device">
        {install ? (
          <button className="secondary" onClick={install}>
            Install LevelSheet
          </button>
        ) : (
          <p>
            To install, open the browser menu and select Add to Home Screen or Install. On iPhone, use Share
            in Safari.
          </p>
        )}
        <small>
          <a href="./licences.txt" target="_blank">
            Open-source licences
          </a>
        </small>
      </Disclosure>
    </Panel>
  )
}
