import { useId, useMemo, useState } from 'react'
import { ArrowUpFromLine, Check, ChevronRight, Download, FileSpreadsheet, Trash2 } from 'lucide-react'
import { Disclosure, Field, Panel, Pick, Tick } from './controls'
import { RegisterKey } from './RegisterKey'
import { datumLabel } from './presentation'
import { download, when } from './data'
import {
  applyMark,
  blockedCount,
  confirmRegister,
  markKey,
  type RegisterReview,
  defaultMark,
  emptyRegister,
  equipmentName,
  key,
  knownDatum,
  nominate,
  primaryMark,
  registerCSV,
  stationIndex,
  template,
  totalMarks,
  usable,
  type Register,
  type Station,
  type Mark,
} from './register'
import type { Survey } from './model'

export function markLabel(m: Mark, primary = false) {
  const d = knownDatum(m)
  return [
    m.name,
    m.blocked
      ? 'Do not use'
      : d
        ? m.levels[d] + 'm' + datumLabel(d)
        : m.other
          ? m.other + ' m ' + m.otherName
          : 'RL unknown',
    primary ? 'Primary' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function MarkPicker({
  s,
  reg,
  selected,
  choose,
  label = 'Registered mark',
  manual = 'Enter manually',
}: {
  s: Station
  reg: Register
  selected?: Mark
  choose: (m?: Mark) => void
  label?: string
  manual?: string
}) {
  const primary = primaryMark(s, reg)
  return (
    <Pick
      label={label}
      value={selected ? 'm' + (s.marks.indexOf(selected) + 1) : ''}
      options={Object.fromEntries([
        ['', manual],
        ...s.marks.map((m, i) => ['m' + (i + 1), markLabel(m, m === primary)]),
      ])}
      unavailable={s.marks.flatMap((m, i) => (m.blocked ? ['m' + (i + 1)] : []))}
      on={(v) => choose(s.marks[Number(v.slice(1)) - 1])}
    />
  )
}

export function StationFields({
  j,
  reg,
  update,
  rememberMark,
  setRememberMark,
  makePrimary,
  setPrimary,
  isNew,
}: {
  j: Survey
  reg: Register
  update: (patch: Partial<Survey>) => void
  rememberMark: boolean
  setRememberMark: (v: boolean) => void
  makePrimary: boolean
  setPrimary: (v: boolean) => void
  isNew: boolean
}) {
  const index = useMemo(() => stationIndex(reg), [reg])
  const [field, focus] = useState<'station' | 'site' | null>(null)
  const [highlight, highlightRow] = useState(-1)
  const id = useId()
  const matched = index.stations.get(key(j.station))
  const s = matched && key(matched.name) === key(j.site) ? matched : undefined
  const r = j.rows[0],
    m = s?.marks.find((t) => key(t.name) === key(r.name))
  const chosen = s && primaryMark(s, reg)
  const matches = isNew && field && j[field].trim() && !s ? index.search(j[field]) : []
  function select(t: Station) {
    update(applyMark(j, t, defaultMark(t, reg)))
    focus(null)
    highlightRow(-1)
    setRememberMark(false)
    setPrimary(false)
  }
  function change(k: 'station' | 'site', value: string) {
    highlightRow(-1)
    setPrimary(false)
    setRememberMark(false)
    if (isNew) {
      const exact =
        k === 'station'
          ? index.stations.get(key(value))
          : reg.stations.filter((t) => value.trim() && key(t.name) === key(value))
      if (exact && (!Array.isArray(exact) || exact.length === 1)) {
        select(Array.isArray(exact) ? exact[0] : exact)
        return
      }
      if (s) {
        update({ ...applyMark(j, { number: '', name: '', zero: '', marks: [] }), [k]: value })
        focus(k)
        return
      }
    }
    focus(k)
    update({
      [k]: value,
      rows: j.rows.map((a) => (a.role === 'start' || a.role === 'close' ? { ...a, verified: false } : a)),
    })
  }
  function props(k: 'station' | 'site') {
    return {
      value: j[k],
      placeholder: reg.stations.length && isNew ? 'Search' : 'Optional',
      on: (v: string) => change(k, v),
      onFocus: () => {
        focus(k)
        highlightRow(-1)
      },
      autoCapitalize: 'off',
      autoCorrect: 'off',
      ...(isNew && reg.stations.length
        ? {
            role: 'combobox',
            'aria-expanded': field === k && !!matches.length,
            'aria-controls': field === k && matches.length ? id : undefined,
            'aria-autocomplete': 'list' as const,
            'aria-activedescendant': field === k && matches[highlight] ? id + '-' + highlight : undefined,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (!matches.length) return
              if (e.key === 'Escape') {
                e.stopPropagation()
                focus(null)
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const i =
                  e.key === 'ArrowDown'
                    ? (highlight + 1) % matches.length
                    : highlight <= 0
                      ? matches.length - 1
                      : highlight - 1
                highlightRow(i)
                document.getElementById(id + '-' + i)?.scrollIntoView({ block: 'nearest' })
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                if (highlight !== -1 || matches.length === 1) select(matches[Math.max(0, highlight)])
              }
            },
          }
        : {}),
    }
  }
  return (
    <>
      <div
        className="stationlookup"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) focus(null)
        }}
      >
        <div className="pair stationpair">
          <Field label="Station number" {...props('station')} />
          <Field label="Station name" {...props('site')} />
        </div>
        {!!matches.length && (
          <div className="matches" id={id} role="listbox" aria-label="Matching stations">
            {matches.map((t, i) => (
              <button
                type="button"
                key={t.number}
                id={id + '-' + i}
                role="option"
                aria-selected={highlight === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(t)}
              >
                <strong>{t.number}</strong>
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {isNew && s && !!s.marks.length && (
        <>
          <MarkPicker
            s={s}
            reg={reg}
            selected={m}
            choose={(t) => {
              update(applyMark(j, s, t))
              setPrimary(false)
              setRememberMark(false)
            }}
            manual="Select or enter a mark"
          />
          {m && !m.blocked && !knownDatum(m) && (
            <p className="hint">
              {m.other ? 'Register RL ' + m.other + ' m ' + m.otherName + '. ' : ''}Enter the RL and datum
              separately.
            </p>
          )}
          {m?.blocked && (
            <p className="error" role="alert">
              Do not use this mark. {m.description}
            </p>
          )}
          {m && usable(m) && chosen !== m && (
            <Tick label="Use as primary on this device" checked={makePrimary} on={setPrimary} />
          )}
        </>
      )}
      {isNew && j.station.trim() && j.site.trim() && r.name.trim() && !m && (
        <Tick
          label={s ? 'Save new mark to register' : 'Save station and mark to register'}
          checked={rememberMark}
          on={setRememberMark}
        />
      )}
    </>
  )
}
function counts(reg: Register) {
  const n = reg.stations.length,
    m = totalMarks(reg),
    g = reg.instruments.length
  return [
    n + ' station' + (n === 1 ? '' : 's'),
    m + ' mark' + (m === 1 ? '' : 's'),
    g + ' instrument' + (g === 1 ? '' : 's'),
  ].join(' · ')
}
export function exportRegister(reg: Register, example = false) {
  download(
    example ? 'LevelSheet-example.csv' : 'LevelSheet-register.csv',
    registerCSV(reg),
    'text/csv;charset=utf-8',
  )
}
export function RegisterPanel({
  register,
  close,
  load,
  save,
  preview,
}: {
  register: Register
  close: () => void
  load: () => void
  save: (reg: Register, msg: string) => void
  preview?: RegisterReview | null
}) {
  const [q, search] = useState(''),
    [limit, more] = useState(12)
  const [approved, setApproved] = useState<Set<string>>(new Set())
  const [problem, setProblem] = useState('')
  const reg = preview?.register ?? register
  function importRegister() {
    if (!preview) return
    try {
      save(confirmRegister(preview, approved), 'Register saved')
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Check the register and try again.')
    }
  }
  const hasData = !!(reg.stations.length + reg.instruments.length)
  const old = !!(register.stations.length + register.instruments.length)
  const matches = useMemo(() => stationIndex(reg).search(q, reg.stations.length), [reg, q])
  const instruments = reg.instruments.filter((t) => key(equipmentName(t) + ' ' + t.serial).includes(key(q)))
  const blocked = blockedCount(reg)
  const removed = useMemo(() => {
    if (!preview) return 0
    const stations = new Map(
      reg.stations.map((s) => [key(s.number), new Set(s.marks.map((m) => key(m.name)))]),
    )
    const gear = new Set(reg.instruments.map((i) => key(i.serial)))
    return (
      register.stations.reduce(
        (n, s) =>
          n +
          s.marks.filter((m) => !stations.get(key(s.number))?.has(key(m.name))).length +
          Number(!stations.has(key(s.number))),
        0,
      ) + register.instruments.filter((i) => !gear.has(key(i.serial))).length
    )
  }, [preview, reg, register])
  return (
    <Panel title={preview ? 'Import register' : 'Register'} close={close}>
      {hasData && <strong>{counts(reg)}</strong>}
      {preview ? (
        <>
          {old && (
            <p className="hint">
              Replace the office register on this device. Local additions and saved surveys stay in place.
            </p>
          )}
          {removed > 0 && (
            <p role="alert" className="error">
              This import will remove {removed} previous entries.
            </p>
          )}
          {blocked > 0 && (
            <p className="hint">
              {blocked - approved.size} marked <b>Do not use</b>.
            </p>
          )}
          {preview.conflicts.size > 0 && (
            <div className="hint">
              <b>Withdrawn marks</b>
              <p>These marks stay blocked. Only reinstate a mark if the office has confirmed its use.</p>
              {[...preview.conflicts].map(([id, { station, previous, proposed }]) => (
                <div className="regmark" key={id}>
                  <Tick
                    label={'Reinstate ' + proposed.name + ' at station ' + station}
                    checked={approved.has(id)}
                    on={(v) => {
                      setProblem('')
                      setApproved((before) => {
                        const next = new Set(before)
                        if (v) next.add(id)
                        else next.delete(id)
                        return next
                      })
                    }}
                  />
                  {previous.description && (
                    <p>
                      <b>Previous record</b> {previous.description}
                    </p>
                  )}
                  <p>
                    <b>Office file</b> {markLabel(proposed, proposed.primary)} {proposed.description}
                  </p>
                </div>
              ))}
            </div>
          )}
          {problem && (
            <p role="alert" className="error">
              {problem}
            </p>
          )}
          <button className="primary" onClick={importRegister}>
            <Check /> {old ? 'Replace office register' : 'Import register'}
          </button>
          {old && (
            <button className="textaction" onClick={() => exportRegister(register)}>
              Export existing register
            </button>
          )}
        </>
      ) : (
        <>
          <button className="secondary" onClick={load}>
            <ArrowUpFromLine />
            Import CSV
          </button>
          {reg.source && (
            <p className="hint reg-source">
              Imported{' '}
              {new Date(reg.source.importedAt).toLocaleDateString('en-AU', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })}{' '}
              from {reg.source.file}
            </p>
          )}
          <div className="line registertools">
            {hasData && (
              <button className="textaction" onClick={() => exportRegister(reg)}>
                <Download size={17} />
                Export register
              </button>
            )}
            <button className="textaction" onClick={() => exportRegister(template, true)}>
              <FileSpreadsheet size={17} />
              Download example CSV
            </button>
          </div>
          {!hasData && (
            <p className="hint">
              The example uses fictional stations, marks and instruments. Replace them with your own entries.
            </p>
          )}
          <Disclosure title="CSV column guide">
            <RegisterKey />
          </Disclosure>
        </>
      )}
      {hasData && (
        <>
          <Field
            label="Search register"
            type="search"
            placeholder="Station or instrument"
            value={q}
            on={(v) => {
              search(v)
              more(12)
            }}
          />
          <div className="reglist">
            {!matches.length && !instruments.length && <p>No matching entries.</p>}
            {instruments.slice(0, limit).map((i) => (
              <details key={'i' + i.serial}>
                <summary>
                  {equipmentName(i)} · {i.serial}
                  <ChevronRight size={17} />
                </summary>
                <div>
                  {i.calibration && <p>Last calibration {when(i.calibration)}</p>}
                  {i.test && <p>Two-peg test {when(i.test)}. Result unknown.</p>}
                  <p>
                    {i.method === 'digital'
                      ? 'Digital level'
                      : i.method === 'manual_automatic'
                        ? 'Optical level'
                        : 'Reading method unknown'}
                  </p>
                </div>
              </details>
            ))}
            {matches.slice(0, limit).map((s) => (
              <details key={'s' + s.number}>
                <summary>
                  <span>
                    {s.number} {s.name}
                  </span>
                  <ChevronRight size={17} />
                </summary>
                <div>
                  <small>Gauge zero {s.zero ? s.zero + 'mAHD' : 'unknown'}</small>
                  {s.marks.map((m) => (
                    <div className="regmark" key={m.name}>
                      <strong>
                        {m.type} {m.name}
                      </strong>
                      {approved.has(markKey(s.number, m.name)) ? (
                        <span className="badge sample">Reinstate on import</span>
                      ) : m.blocked ? (
                        <span className="badge fail">Do not use</span>
                      ) : primaryMark(s, reg) === m ? (
                        <span className="badge sample">Primary</span>
                      ) : null}
                      <p>
                        {[
                          ...Object.entries(m.levels).map(([d, v]) => v && v + 'm' + datumLabel(d)),
                          m.other && m.other + ' m ' + m.otherName,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'RL unknown'}
                      </p>
                      {m.description && <p>{m.description}</p>}
                      {!preview && usable(m) && primaryMark(s, reg) !== m && (
                        <button
                          className="minor"
                          onClick={() => save(nominate(reg, s, m), 'Primary mark saved')}
                        >
                          Set as primary
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
          {Math.max(instruments.length, matches.length) > limit && (
            <button className="minor" onClick={() => more(limit + 50)}>
              Show more
            </button>
          )}
          {!preview && (
            <button
              className="option danger"
              onClick={() => {
                if (
                  window.confirm(
                    'Remove all stations, marks and instruments from this device? Export the register first. Saved surveys will stay on the device.',
                  )
                )
                  save(emptyRegister, 'Register removed')
              }}
            >
              <Trash2 />
              Clear register
            </button>
          )}
        </>
      )}
    </Panel>
  )
}
