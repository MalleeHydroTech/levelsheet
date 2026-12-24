import { useEffect, useState, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpFromLine,
  ChevronRight,
  CircleHelp,
  Download,
  Ellipsis,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  HardDrive,
  NotebookPen,
  Ruler,
  Search,
  Settings2,
  BookOpen,
  Trash2,
  X,
  ScanLine,
  CalendarClock,
  TriangleAlert,
  BookMarked,
  RefreshCcw,
} from 'lucide-react'
import type { Job } from './model'
import {
  backup,
  BackupError,
  isRecovery,
  planImport,
  baseName,
  blank,
  csv,
  download,
  example,
  name,
  newJob,
  readBook,
  restore,
  result,
  uid,
  when,
  writeBook,
  clock,
  nextTest,
  type State,
} from './data'
import { Field, Icon, Panel, Status, Tick, haptic } from './controls'
import { useButtonSounds } from './sounds'
import { JobDetails, TestView, Settings } from './forms'
import { Guide } from './Guide'
import { SurveyView } from './survey'
import { Land } from './land'
import { RegisterPanel, exportRegister } from './RegisterPanel'
import {
  emptyRegister,
  openingWarning,
  fromFile,
  reviewRegister,
  RegisterError,
  type RegisterReview,
  type Register,
} from './register'
import './style.css'
import './field-entry.css'
import './guide.css'
import './review.css'
import { useFieldFocus } from './fieldFocus'

type View =
  | 'help'
  | 'settings'
  | 'details'
  | 'export'
  | 'new'
  | 'menu'
  | 'restore'
  | 'parts'
  | 'register'
  | 'review'
  | 'fileError'
  | null
function JobIcon({ test }: { test: boolean }) {
  return test ? <ScanLine /> : <Ruler />
}
const label = (j: Job) => (j.kind === 'test' ? 'Two-peg test' : 'Level run')
function App() {
  useFieldFocus()
  const [book, show] = useState<State>(blank),
    current = useRef(book),
    [busy, loading] = useState(true),
    [problem, fail] = useState(false)
  const [selected, pick] = useState(''),
    [demo, play] = useState<Job | null>(null),
    [modal, open] = useState<View>(null),
    [creating, create] = useState<Job | null>(null)
  const [message, tell] = useState(''),
    [filter, find] = useState(''),
    [search, toggle] = useState(false),
    [working, work] = useState(false)
  const [ready, readyNow] = useState(false),
    [writes, wrote] = useState(0),
    [install, offer] = useState<any>(null)
  const [incoming, inbox] = useState<Awaited<ReturnType<typeof restore>> | null>(null)
  const [parts, setParts] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [preview, setPreview] = useState<RegisterReview | null>(null)
  const register = book.register ?? emptyRegister
  const hasRegister = Boolean(register.stations.length || register.instruments.length)
  const [includeSettings, setIncludeSettings] = useState(false)
  const [includeRegister, setIncludeRegister] = useState(false)
  const file = useRef<HTMLInputElement>(null),
    timer = useRef(0),
    lock = useRef(false),
    queue = useRef(Promise.resolve())
  const { jobs, prefs } = book,
    j = demo ?? jobs.find((t) => t.id === selected)
  // Settings previews its own draft preference until the panel closes.
  useButtonSounds(!busy && modal !== 'settings' && prefs.sound)
  const go = () => window.scrollTo({ top: 0, behavior: 'instant' })
  const home = () => {
    open(null)
    pick('')
    play(null)
    go()
  }
  const select = (id: string) => {
    pick(id)
    play(null)
    open(null)
    go()
  }
  function sample(k: Job['kind']) {
    play(example(k))
    pick('')
    open(null)
    go()
  }
  function notice(m: string) {
    tell(m)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 2600)
  }
  useEffect(() => {
    readBook()
      .then((s) => {
        show(s)
        current.current = s
      })
      .catch(() => {
        lock.current = true
        fail(true)
      })
      .finally(() => loading(false))
    const prompt = (e: Event) => {
      e.preventDefault()
      offer(e)
    }
    window.addEventListener('beforeinstallprompt', prompt)
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => readyNow(true))
        .catch(() => readyNow(false))
    return () => window.removeEventListener('beforeinstallprompt', prompt)
  }, [])
  useEffect(() => {
    const pending = (e: BeforeUnloadEvent) => {
      if (writes || problem) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', pending)
    return () => window.removeEventListener('beforeunload', pending)
  }, [writes, problem])
  useEffect(() => {
    document.title = (j ? name(j) + ' | ' : '') + 'LevelSheet'
  }, [j?.id, j?.site, j?.station, j?.instrument])
  function commit(change: Partial<State>, msg?: string) {
    const n = { ...current.current, ...change, revision: current.current.revision + 1 }
    current.current = n
    show(n)
    if (lock.current) return
    wrote((v) => v + 1)
    queue.current = queue.current
      .then(async () => {
        if (lock.current) return
        await writeBook(n)
        if (msg) notice(msg)
      })
      .catch(() => {
        lock.current = true
        fail(true)
      })
      .finally(() => wrote((v) => v - 1))
  }
  // Only compare an active run with today's register. Keep the check made
  // at closure on completed records, including a record opened on another device.
  function checked(job: Job, reg = register): Job {
    if (job.kind !== 'survey') return job
    const warning = openingWarning(job, reg)
    return { ...job, openingCheck: warning || undefined }
  }
  function save(job: Job, msg?: string, registry?: Register) {
    if (job.kind === 'survey' && (!job.done || !j?.done)) job = checked(job, registry)

    const next = { ...job, modified: new Date().toISOString() }
    if (demo) {
      play(next)
      if (msg) notice('Practice only')
    } else
      commit(
        {
          jobs: [next, ...current.current.jobs.filter((v) => v.id !== job.id)],
          ...(registry ? { register: registry } : {}),
        },
        msg,
      )
    if (msg || job.kind === 'survey') haptic(prefs)
  }
  function start(kind: Job['kind']) {
    create(newJob(prefs, kind))
    open('new')
  }
  function copyPractice() {
    if (!demo) return
    const created = new Date().toISOString(),
      copied = {
        ...demo,
        practice: true,
        id: uid(),
        site: (demo.site || name(demo)) + ' (practice)',
        modified: created,
        created,
      }
    commit({ jobs: [copied, ...jobs] }, 'Practice copy saved')
    select(copied.id)
  }
  async function exportPDF(job: Job) {
    try {
      work(true)
      const { makePDF } = await import('./report')
      const pdf = await makePDF(job)
      download(baseName(job) + '.pdf', new Uint8Array(pdf), 'application/pdf')
      open(null)
      notice('PDF ready')
    } catch {
      notice('Could not create PDF. Save a JSON copy.')
    } finally {
      work(false)
    }
  }
  const close = () => {
    setPreview(null)
    inbox(null)
    setParts([])
    open(null)
  }
  function saveBackup(only?: Job) {
    try {
      const files = only
        ? backup([only.done ? only : checked(only)])
        : backup(
            jobs.map((job) => (job.done ? job : checked(job))),
            prefs,
            undefined,
            register,
          )
      if (files.length > 1) {
        setParts(files)
        open('parts')
      } else {
        const [f] = files
        download(f.name, f, f.type)
        if (only) close()
        notice('Check that you saved the JSON file.')
      }
    } catch (error) {
      setFileError(
        error instanceof BackupError
          ? error.message
          : 'Could not prepare a backup. Keep this tab open and check your records.',
      )
      open('fileError')
    }
  }
  const back = () => saveBackup()
  async function load(f: File) {
    try {
      if (modal === 'register') {
        if (/\.json$/i.test(f.name))
          throw new RegisterError('Open the field book and select Import JSON for a survey or backup.')
        const office = await fromFile(f)
        setPreview(reviewRegister(current.current.register ?? emptyRegister, office))
        open('review')
        return
      }
      if (/\.csv$/i.test(f.name) || f.type === 'text/csv')
        throw new RegisterError('To load a register, open Register and select Import CSV.')
      const v = await restore(f)
      if (modal === 'settings' && !v.prefs)
        throw new BackupError('This file contains a survey. Select Import JSON in the field book.')
      setIncludeSettings(book.revision === 0 && !jobs.length && !hasRegister && !!v.prefs)
      setIncludeRegister(!hasRegister && !!v.register)
      inbox(v)
      open('restore')
    } catch (error) {
      setFileError(
        error instanceof BackupError || error instanceof RegisterError
          ? error.message
          : 'Choose a LevelSheet JSON record or backup up to 32 MB.',
      )
      open('fileError')
    }
  }
  const {
    records: unique,
    copies,
    skipped,
  } = useMemo(() => planImport(jobs, incoming?.jobs ?? []), [jobs, incoming])
  const visible = jobs.filter((t) =>
    [t.site, t.station, t.serial, t.instrument, t.date, when(t.date), t.observer, label(t)]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  )
  const due = jobs
    .filter((t) => t.kind === 'test' && !t.practice && t.done && t.serial)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(
      (a, i, list) => list.findIndex((t) => t.serial === a.serial && t.instrument === a.instrument) === i,
    )
    .filter((t) => {
      return (
        result(t).verdict !== 'pass' ||
        nextTest(t.date, prefs.policy.months) <= Date.parse(clock(prefs.zone).slice(0, 10))
      )
    })
  const bookrow = (v: Job) => (
    <button className="record" key={v.id} onClick={() => select(v.id)}>
      <span className="symbol">
        <JobIcon test={v.kind === 'test'} />
      </span>
      <span className="name">
        <b>{name(v)}</b>
        <small>
          {v.practice ? 'Practice · ' : ''}
          {isRecovery(v) ? 'Recovered copy · ' : ''}
          {label(v)}
          {v.kind === 'test' && v.serial ? ' · ' + v.serial : ''}
          {' · ' + when(v.date)}
        </small>
      </span>
      {v.done ? <Status v={result(v).verdict} /> : <span className="badge draft">In progress</span>}
      <ChevronRight size={18} />
    </button>
  )
  if (busy) return <main aria-busy="true">Opening LevelSheet…</main>
  return (
    <>
      <header className="appbar">
        <div className="bar">
          {j ? (
            <Icon data-sound="back" label="Back to field book" onClick={home}>
              <ArrowLeft />
            </Icon>
          ) : null}
          <button
            className="brand"
            data-sound={j ? 'back' : 'tap'}
            onClick={home}
            aria-label="LevelSheet home"
          >
            <img src="./art/icon-192.png" width="42" height="42" alt="" />
            LevelSheet
          </button>
          <div className="actions">
            <button
              className="sync"
              onClick={() => open('settings')}
              title={ready ? 'Available offline. Open settings.' : 'Local device storage. Open settings.'}
            >
              {problem ? <TriangleAlert /> : writes ? <RefreshCcw /> : <HardDrive />}
              <span>
                {problem ? 'Not saved' : writes ? 'Saving' : ready ? 'Offline ready' : 'On this device'}
              </span>
            </button>
            <Icon label="Field guide" onClick={() => open('help')}>
              <CircleHelp />
            </Icon>
            {j ? (
              <Icon label="Record options" onClick={() => open('menu')}>
                <Ellipsis />
              </Icon>
            ) : (
              <Icon label="Settings" onClick={() => open('settings')}>
                <Settings2 />
              </Icon>
            )}
          </div>
        </div>
      </header>
      {problem && (
        <div className="storage" role="alert">
          Changes are only in this tab. Save a backup before you leave.{' '}
          <button onClick={back}>Back up now</button>
          {(register.stations.length > 0 || register.instruments.length > 0) && (
            <button onClick={() => exportRegister(register)}>Export register</button>
          )}
        </div>
      )}
      <main key={j?.id ?? 'home'} className={j ? 'job' : 'home'}>
        {j ? (
          <>
            {(demo || j.practice) && (
              <div className="demo">
                Practice record {demo && <button onClick={copyPractice}>Save a copy</button>}
              </div>
            )}
            {isRecovery(j) && (
              <div className="demo">
                {j.kind === 'test' && !j.done
                  ? 'Recovered copy. Check both setups before you finish the test.'
                  : 'Recovered copy'}
              </div>
            )}
            <div className="jobhead">
              <div>
                <h1>{name(j)}</h1>
                <p>
                  {label(j)}
                  {' · '}
                  {when(j.date)}
                </p>
              </div>
              <div className="line">
                <Icon label="Survey details" onClick={() => open('details')}>
                  <NotebookPen />
                </Icon>
                <Icon label="Export" className="ink" onClick={() => open('export')}>
                  <FileDown />
                </Icon>
              </div>
            </div>
            {j.kind === 'survey' ? (
              <SurveyView
                j={j}
                register={demo || j.practice ? emptyRegister : register}
                change={save}
                setup={() => open('details')}
                report={() => open('export')}
              />
            ) : (
              <TestView key={j.mode} j={j} save={save} report={() => open('export')} />
            )}
          </>
        ) : (
          <>
            <section className="hero">
              <Land />
              <div className="create">
                <h1>Start a survey</h1>
                <div className="choices">
                  <button className="start primary" onClick={() => start('survey')}>
                    <Ruler />
                    <span>Level run</span>
                    <ArrowRight />
                  </button>
                  <button className="start secondary" onClick={() => start('test')}>
                    <ScanLine />
                    <span>Two-peg test</span>
                    <ArrowRight />
                  </button>
                </div>
              </div>
            </section>
            {due.length > 0 && (
              <div className="reminders">
                {due.map((t) => (
                  <button key={t.id} onClick={() => select(t.id)}>
                    <CalendarClock />
                    {t.serial} ·{' '}
                    {result(t).verdict === 'fail' ? 'Last test outside tolerance' : 'Two-peg test due'}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            )}
            <section className="library">
              <div className="librarytitle">
                <h2>Field book</h2>
                <div className="line">
                  {jobs.length > 0 && (
                    <Icon
                      data-sound={search ? 'back' : 'tap'}
                      label={search ? 'Close search' : 'Search records'}
                      onClick={() => {
                        find('')
                        toggle(!search)
                      }}
                    >
                      {search ? <X /> : <Search />}
                    </Icon>
                  )}
                  <button
                    className="import"
                    onClick={() => file.current?.click()}
                    title="Import a survey or restore a backup"
                  >
                    <ArrowUpFromLine size={17} />
                    Import JSON
                  </button>
                </div>
              </div>
              {search && (
                <Field
                  autoFocus
                  label="Search records"
                  value={filter}
                  on={find}
                  type="search"
                  placeholder="Station, instrument or date"
                />
              )}
              {jobs.length === 0 ? (
                <p className="bookhelp">No saved records. Import a survey or backup.</p>
              ) : (
                <>
                  <div className="local-records">
                    <span>
                      {jobs.length} {jobs.length === 1 ? 'record' : 'records'} in this browser
                    </span>
                    <button className="textaction" type="button" onClick={back}>
                      <Download size={16} />
                      Back up all
                    </button>
                  </div>
                  <div className="records">
                    {visible.length ? visible.map((v) => bookrow(v)) : <p>No matching records.</p>}
                  </div>
                </>
              )}
            </section>
            <button className="registerentry" onClick={() => open('register')}>
              <BookOpen size={19} />
              <span>Register</span>
              <small>
                {register.stations.length || register.instruments.length
                  ? [
                      register.stations.length + (register.stations.length === 1 ? ' station' : ' stations'),
                      register.instruments.length +
                        (register.instruments.length === 1 ? ' instrument' : ' instruments'),
                    ].join(' · ')
                  : 'Stations and instruments'}
              </small>
              <ChevronRight size={17} />
            </button>
            <div className="foot">
              <span role="status" className="devicestate">
                <HardDrive />
                {problem ? 'Not saved' : writes ? 'Saving' : ready ? 'Offline ready' : 'On this device'}
              </span>
            </div>
          </>
        )}
      </main>
      <input
        ref={file}
        hidden
        type="file"
        accept={modal === 'register' ? '.csv,text/csv' : '.json,application/json'}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) load(f)
          e.currentTarget.value = ''
        }}
      />
      {(modal === 'register' || modal === 'review') && (
        <RegisterPanel
          close={close}
          register={register}
          preview={modal === 'review' ? preview : null}
          load={() => file.current?.click()}
          save={(r, msg) => {
            commit({ register: r }, msg)
            navigator.storage?.persist?.().catch(() => {})
            if (modal === 'review' || (!r.stations.length && !r.instruments.length)) close()
          }}
        />
      )}
      {modal === 'settings' && (
        <Settings
          allowUpdates={!j && !problem && !writes && !working}
          restoreBackup={!j && !problem && !writes && !working ? () => file.current?.click() : undefined}
          close={close}
          prefs={prefs}
          save={(p) => {
            commit({ prefs: p }, 'Settings saved')
            haptic(p)
            close()
          }}
          backup={back}
          install={
            install
              ? async () => {
                  await install.prompt()
                  offer(null)
                }
              : undefined
          }
        />
      )}
      {((modal === 'new' && creating) || (modal === 'details' && j)) && (
        <JobDetails
          register={demo || j?.practice ? emptyRegister : register}
          jobs={jobs}
          close={close}
          job={modal === 'new' ? creating! : j!}
          isNew={modal === 'new'}
          save={(v, reg) => {
            const changed = modal === 'new' && !v.practice && reg !== register
            save(
              v.kind === 'survey' &&
                v.done &&
                j?.kind === 'survey' &&
                (j.station !== v.station ||
                  j.site !== v.site ||
                  j.rows[0].name !== v.rows[0].name ||
                  j.rows[0].type !== v.rows[0].type ||
                  j.datum !== v.datum ||
                  j.opening !== v.opening ||
                  j.zero !== v.zero)
                ? checked(v, reg)
                : v,
              modal === 'new' ? (changed ? 'Register updated' : undefined) : 'Details saved',
              changed ? reg : undefined,
            )
            close()
            if (modal === 'new') {
              select(v.id)
              navigator.storage?.persist?.().catch(() => {})
            }
          }}
        />
      )}
      {modal === 'help' && (
        <Panel title="Field guide" wide close={close}>
          <Guide start={sample} />
        </Panel>
      )}
      {modal === 'menu' && j && (
        <Panel title="Record options" close={close}>
          <button className="option" onClick={() => open('details')}>
            <NotebookPen />
            Survey details
            <ChevronRight />
          </button>
          <button className="option" onClick={() => open('export')}>
            <FileDown />
            Export
            <ChevronRight />
          </button>
          {demo ? (
            <button className="option" onClick={copyPractice}>
              <BookMarked />
              Save a practice copy
              <ChevronRight />
            </button>
          ) : (
            <button
              className="option danger"
              onClick={() => {
                if (
                  window.confirm(
                    'Delete this record from the device? Save a backup first if you need a copy.',
                  )
                ) {
                  commit({ jobs: jobs.filter((t) => t.id !== j.id) }, 'Record removed')
                  home()
                }
              }}
            >
              <Trash2 />
              Delete record
            </button>
          )}
        </Panel>
      )}
      {modal === 'export' && j && (
        <Panel title="Export" close={close}>
          <h3>{name(j)}</h3>
          <Status v={result(j).verdict} />
          <button
            className="option"
            data-sound="pdf"
            disabled={working}
            onClick={() => exportPDF(j.done ? j : checked(j))}
          >
            <FileText />
            {working ? 'Preparing report…' : 'PDF report'}
            <Download />
          </button>
          <button
            className="option"
            onClick={() => {
              csv(j.done ? j : checked(j))
              close()
            }}
          >
            <FileSpreadsheet />
            CSV readings
            <Download />
          </button>
          <button className="option" onClick={() => saveBackup(j)}>
            <FileJson />
            JSON record
            <Download />
          </button>
          <p className="hint">
            Save this record outside the browser. Restore it in LevelSheet 0.4.0 or later. Use Back up all to
            include settings and the register.
            {j.kind === 'survey' &&
              j.rows.some((r) => r.method === 'surface') &&
              ' LevelSheet 0.2.4 cannot import a direct surface sight.'}
          </p>
        </Panel>
      )}
      {modal === 'fileError' && (
        <Panel title="File check" close={close}>
          <p role="alert">{fileError}</p>
        </Panel>
      )}
      {modal === 'parts' && (
        <Panel title="Back up all records" close={close}>
          <p>Download all {parts.length} files. Import each file when you restore your field book.</p>
          {parts.map((f, i) => (
            <button className="option" key={f.name} onClick={() => download(f.name, f, f.type)}>
              <FileJson />
              Part {i + 1} of {parts.length}
              <Download />
            </button>
          ))}
        </Panel>
      )}
      {modal === 'restore' && incoming && (
        <Panel title={incoming.prefs ? 'Restore backup' : 'Import records'} close={close}>
          <p>
            {unique.length} to add. {skipped} identical records will be skipped. Your existing records stay on
            this device.
          </p>
          {!!copies && (
            <p>
              Changed records ({copies}) will be saved as separate copies. The originals will stay on this
              device. Check and finish recovered two-peg tests before they count towards reminders.
            </p>
          )}
          {unique.slice(0, 6).map((t) => (
            <div key={t.id}>
              {name(t)} · {when(t.date)}
              {isRecovery(t) ? ' · Recovered copy' : ''}
            </div>
          ))}
          {incoming.register &&
            (hasRegister ? (
              <p>
                LevelSheet keeps the register on this device, including withdrawn marks. Check the latest
                office CSV before you resume a survey.
              </p>
            ) : (
              <>
                <Tick
                  label="Restore station and instrument register"
                  checked={includeRegister}
                  on={setIncludeRegister}
                />
                <p className="hint">
                  {incoming.register.stations.length} stations and {incoming.register.instruments.length}{' '}
                  instruments. Check for withdrawn marks before use.
                </p>
              </>
            ))}
          {incoming.prefs && (
            <Tick
              label="Replace settings with the backup settings"
              checked={includeSettings}
              on={setIncludeSettings}
            />
          )}
          <button
            className="primary"
            disabled={
              !unique.length &&
              !(includeSettings && incoming.prefs) &&
              !(includeRegister && !hasRegister && incoming.register)
            }
            onClick={() => {
              commit(
                {
                  jobs: [...unique, ...jobs],
                  prefs: includeSettings && incoming.prefs ? incoming.prefs : prefs,
                  ...(includeRegister && !hasRegister && incoming.register
                    ? { register: incoming.register }
                    : {}),
                },
                incoming.prefs ? 'Backup restored' : 'Record imported',
              )
              close()
              inbox(null)
            }}
          >
            {incoming.prefs ? 'Restore' : 'Import'}
          </button>
        </Panel>
      )}
      {message && (!modal || modal === 'register') && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
