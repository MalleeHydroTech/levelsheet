import { Children, isValidElement, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Ruler, ScanLine, Footprints } from 'lucide-react'
import { example, fmt } from './data'
import { lesson, workedStep } from './walkthrough'
import type { Survey } from './model'
import { Disclosure, Field } from './controls'
import { InspectArt } from './Illustrations'
import { WaterExample } from './WaterExample'
import { RegisterKey, registerTerms } from './RegisterKey'

const topics = [
  {
    title: 'Staff readings and change points',
    terms: 'level run BS IS FS CP HI setup move optical coded intermediate instrument height hair',
    content: (
      <div className="manual">
        <InspectArt kind="change" />
        <ol>
          <li>
            Enter the <b>backsight (BS)</b> on the opening mark. LevelSheet adds it to the mark’s reduced
            level (RL) to get the height of instrument (HI).
          </li>
          <li>
            Select <b>Sight</b> for an intermediate sight (IS). LevelSheet subtracts the reading from the HI.
          </li>
          <li>
            To move the level, select <b>Change</b>. Take a <b>foresight (FS)</b> on a firm point. Select{' '}
            <b>Save foresight</b>.
          </li>
          <li>
            Leave the staff on that spot. Move the level. Take a backsight on the same spot. Select{' '}
            <b>Save backsight</b>.
          </li>
        </ol>
        <p className="worked-note">
          The foresight and backsight share one row. The backsight sets the next HI.
        </p>
        <p>
          Read the centre hair on an optical level. For a digital reading, use the coded face that matches the
          level.
        </p>
      </div>
    ),
  },
  {
    title: 'Water level and logger check',
    terms:
      'WL SWL waterline depth at foot submerged shoe tape drop time standard zone surface logger instrument reading correction',
    content: (
      <div className="manual">
        <p>
          Select <b>Water level</b>. Check the time of the observation and the station time zone. Select the
          method you used.
        </p>
        <WaterExample />
        <p>
          <b>Submerged.</b> Enter the distance up the staff in <b>Water above staff foot (m)</b>. Enter the
          level sight as observed. LevelSheet adds the waterline reading once.
        </p>
        <p>
          <b>Staff gauge.</b> Use the same plate you surveyed. Take the gauge reading before you move the
          plate.
        </p>
        <p>
          <b>Tape-down.</b> Use the same point above water where the staff rested. Measure vertically from
          that point to the water.
        </p>
        <p>
          <b>Earlier records.</b> Depth at foot means the waterline reading on the staff. Zero puts the water
          at the foot. A blank gives no water level. Check the original observation before you change it.
        </p>
        <p>
          <b>Logger check.</b> In <b>Survey details</b>, enter the logger reading, datum and time. Check both
          clocks. Compare readings for the same time and datum.
        </p>
        <p className="worked-note">
          In the practice run, the water level was 1.631mGD at 10:42 AEST. The logger read 1.632mGD, or 1 mm
          higher.
        </p>
      </div>
    ),
  },
  {
    title: 'Check the opening mark',
    terms: 'start station reference mark benchmark BM verification point contact datum reduced level RL',
    content: (
      <div className="manual">
        <InspectArt kind="start" />
        <ol>
          <li>
            Use the station’s benchmark details to find the mark. Check exactly where the staff foot goes.
          </li>
          <li>
            Check the reduced level (RL) and datum. An RL gives the height of a point relative to a stated
            datum.
          </li>
          <li>
            Enter the <b>Opening mark</b>, <b>Reference mark RL</b> and <b>Datum</b>. Tick{' '}
            <b>Benchmark verified</b> when the name, RL and datum are correct. The label follows the mark
            type. If you leave the box unticked, the report shows <b>Unverified</b>.
          </li>
          <li>
            Enter the <b>Opening backsight</b>. Select <b>Start run</b>.
          </li>
        </ol>
        <p className="worked-note">
          BM1. Top of the brass pin in the concrete apron, 2 m upstream of the hut.
        </p>
        <p>
          Check another benchmark if you can. A loop can close on the wrong mark. If the register has changed,
          confirm the mark and RL before continuing.
        </p>
      </div>
    ),
  },
  {
    title: 'Gauge zero and datum connection',
    terms: 'ASS AHD LGH local gauge height local gauge datum GNSS conversion RL GD tie offset known assigned',
    content: (
      <div className="manual">
        <InspectArt kind="datum" />
        <p>
          <b>RL GD</b> is the reduced level on the local gauge datum. Gauge zero is its reference.{' '}
          <b>RL AHD</b> uses the Australian Height Datum. Register and export files still use LGH for levels
          on gauge datum. The levels stay the same.
        </p>
        <p>
          Enter the AHD level of the 0.000 m graduation in <b>Gauge zero</b>. Leave it blank if unknown.
          Coordinates alone cannot establish AHD.
        </p>
        <p className="worked-note">
          BM1 is at 3.500mGD. Gauge zero is 72.000mAHD. LevelSheet shows the same mark at 75.500mAHD.
        </p>
        <p>
          Select <b>GD only</b> to hide the other columns. Select <b>Show all RLs</b> to bring them back. The
          PDF report retains all connected levels.
        </p>
        <p>
          <b>If the connection is unknown</b> choose <b>Assumed</b> only when you assign a level to a mark.
          Record the mark and assigned level. Gauge zero alone cannot connect this survey to AHD.
        </p>
        <ol>
          <li>
            When you obtain a known RL, open <b>Survey details</b>. Open{' '}
            <b>Gauge zero and datum connection</b>.
          </li>
          <li>
            Select <b>Point with a known level</b>. Match the staff contact to the new record.
          </li>
          <li>Enter the assigned RL, new datum and source. Save the details.</li>
        </ol>
        <p className="worked-note">
          BM1 was 100.000mASS. A later survey gives 75.500mAHD for the same pin. LevelSheet subtracts 24.500 m
          from each assumed RL. It keeps the original readings.
        </p>
      </div>
    ),
  },
  {
    title: 'Select a point type',
    terms:
      'code point type benchmark BM TBM SSM PSM SG WL CTR CTF OTH TMP CP remarks description change point',
    content: (
      <div className="manual">
        <InspectArt kind="points" />
        <p>
          Choose what the staff touches. Select <b>Change</b> when you move the level. A benchmark used for a
          change stays a benchmark.
        </p>
        <ul>
          <li>
            <b>BM, TBM.</b> Use the benchmark or temporary benchmark named in the record.
          </li>
          <li>
            <b>SSM, PSM.</b> Keep the recorded type and identifier for a state survey mark or permanent survey
            mark.
          </li>
          <li>
            <b>TMP.</b> Use a temporary point for this run, such as a removable peg. Leave its name blank for
            an automatic number.
          </li>
          <li>
            <b>SG.</b> Sight a graduation on the fixed staff gauge. <b>WL</b> records the water surface and
            time.
          </li>
          <li>
            <b>CTF.</b> Survey the low-flow control. <b>CTR</b> records the level at which a sensor ceases to
            measure.
          </li>
          <li>
            <b>OTH.</b> Describe any other point in <b>Remarks</b>.
          </li>
        </ul>
        <p>Give the exact staff contact and location. A colleague needs to find the same spot.</p>
      </div>
    ),
  },
  {
    title: 'Repeat or correct a reading',
    terms: 'recheck repeat difference edit undo remove error correction keyboard enter entry dictation voice',
    content: (
      <div className="manual">
        <InspectArt kind="repeat" />
        <p>
          <b>Check the move.</b> After a change, select <b>Recheck</b>. It recalls the previous intermediate
          point and remarks. Put the staff back on the same spot. Here, that is the folded ear, below the post
          cap. Take a new sight. Compare the two RLs before you move on. Water observations have their own
          times. Book each one separately.
        </p>
        <p>
          <b>Correct a typing error.</b> Check the field record. Select the row. Correct the reading. Enter
          the reason and select <b>Save changes</b>. LevelSheet records the old and new readings, time and
          reason.
        </p>
        <p>
          <b>Keep a new observation.</b> Book a separate row for a new sight. Keep the first sight.
        </p>
        <p>
          <b>Keyboard.</b> Press Enter to book a sight. On a staff gauge, Enter goes to the empty graduation
          field first. For a submerged staff, it goes to the waterline first. In Remarks, use Ctrl+Enter or
          Command+Enter.
        </p>
        <p>
          <b>Dictation.</b> Tap the microphone beside the notes. Your browser may send audio to a speech
          service. Check the text before saving. Type private notes or work offline without the microphone.
        </p>
      </div>
    ),
  },
  {
    title: 'Staff gauges and stacked plates',
    terms:
      'SG staff gauge gauge board gauge plate graduation range top bottom interval movement adjustment raise lower stack threshold check',
    content: (
      <div className="manual">
        <InspectArt kind="plate" />
        <ol>
          <li>
            Select <b>Staff gauge</b>. Check that the top edge lines up with the graduation. In this example,
            the top corner of the plate folds out about 5 mm. Rest the edge of the staff foot on this folded
            ear.
          </li>
          <li>
            Enter the <b>Intermediate sight</b> from the level. In <b>Graduation sighted</b>, enter the number
            marked on the plate. If you cannot read it, select <b>Book reading</b> to keep just the sight.
            LevelSheet cannot check the plate without the graduation.
          </li>
          <li>
            If needed, open <b>Plate range and stack</b>. Enter the lowest and highest graduations. LevelSheet
            suggests a point name. For a clamp at the 1.700 m mark, line up the staff contact with the
            graduation. Enter 1.700. You can change the suggested name.
          </li>
          <li>
            For equal plates that touch, enter the length of one plate. Use 0.5 m for half-metre plates.
            Survey sections separately if there are gaps or lengths differ.
          </li>
        </ol>
        <p className="worked-note">
          In the sample run, the 2 m graduation was at 1.985mGD. The crew raised the plate 15 mm after
          closure. The check sight from setup 2 gave 4.563 m minus 2.563 m, or 2.000mGD.
        </p>
        <p>
          <b>Before you leave.</b> Check the misclose and the opening mark. Select a plate in the review, or
          select <b>Record action</b> beside the plate. If you moved the plate, select <b>Adjusted</b>. Record
          the direction and the actual movement in millimetres. Otherwise select <b>Left in place</b>. You can
          add a reason.
        </p>
        <p>
          The report keeps the original sight. It estimates the new RL from the recorded movement. Take a
          fresh sight to verify it.
        </p>
      </div>
    ),
  },
  {
    title: 'Close the loop and check the misclose',
    terms:
      'BS FS change points rise fall circuit closure error policy allowance limits tolerance procedure pass fail distribute',
    content: (
      <div className="manual">
        <InspectArt kind="close" />
        <ol>
          <li>
            Select <b>Close</b>. Take the last foresight on the opening mark. Select <b>Close loop</b>.
          </li>
          <li>
            Compare the misclose with the limit in <b>Survey policy</b>. The misclose is the closing RL minus
            the opening RL.
          </li>
          <li>
            Check both totals on the field sheet. BS less FS and rise less fall should each equal the
            misclose.
          </li>
        </ol>
        <p className="worked-note">
          LevelSheet’s default limit is 4 mm or the square root of the completed change point count in
          millimetres, whichever is greater.
        </p>
        <p>
          LevelSheet leaves the misclose in the results. It does not spread the difference across the run.
        </p>
        <p>
          <b>Outside tolerance.</b> Save the run. Check the entries and repeat the survey before moving a
          plate. A passing loop cannot confirm the waterline reading or an intermediate sight.
        </p>
      </div>
    ),
  },
  {
    title: 'Cease to flow (CTF)',
    terms: 'cease-to-flow weir crest sill low flow water stage control',
    content: (
      <div className="manual">
        <InspectArt kind="ctf" />
        <p>
          Look across the channel. Find the lowest point on the control where the last flow passes. Select{' '}
          <b>Cease to flow</b>. Describe the control and where the staff rested.
        </p>
        <p>
          The sight gives the RL of that spot. If the flow path is uncertain, record why. A second channel may
          still carry water. Gauge zero is a separate reference.
        </p>
      </div>
    ),
  },
  {
    title: 'Cease to record (CTR)',
    terms:
      'cease-to-record sensor bubbler gas orifice BU07 GCO OTT EPS outlet contact offset drop vertical estimated direct',
    content: (
      <div className="manual">
        <InspectArt kind="ctr" />
        <p>
          Identify the sensor. Find the level at which it can no longer measure as the water falls. For a
          bubbler, check the gas-water interface.
        </p>
        <ol>
          <li>
            Select <b>Cease to record</b>. Identify the <b>Surveyed contact</b>. Describe the exact spot in{' '}
            <b>Remarks</b>.
          </li>
          <li>
            Select <b>At the staff contact</b> only if the sensing point is at that level.
          </li>
          <li>
            Otherwise choose <b>Measured offset</b> or <b>Estimated offset</b>. Enter the vertical drop in
            millimetres. Use a negative value if the sensing point is higher.
          </li>
          <li>
            If you cannot determine the drop, select <b>Offset unknown</b>. Only the contact RL is available.
          </li>
        </ol>
        <p className="worked-note">
          In this example, the staff rests on the top rim of the submerged BU07 cap at 0.643mGD. The centre of
          the outlet is an estimated 40 mm below the rim. The estimated CTR is 0.603mGD.
        </p>
        <p>
          Check the fitting and orientation before using an estimate. The top of the cap and the tip of the
          BU07 are at different levels. On an OTT EPS 50, check the outlet on the installed unit. Measure the
          vertical drop if you can. On a bare line, sight the opening if accessible.
        </p>
      </div>
    ),
  },
  {
    title: 'Two-peg test and reminders',
    terms:
      'collimation serial calibration test rate interval span balance imbalance monthly distance tape digital optical stadia factor CC8 limit A1 A2 B1 B2',
    content: (
      <div className="manual">
        <InspectArt kind="pegs" />
        <p>
          A two-peg test checks the line of sight of the level. Match the make, model and serial number. Check{' '}
          <b>Survey policy</b> before the test.
        </p>
        <ol>
          <li>Fix pegs A and B. Aim for 50 m apart. The default minimum is 40 m.</li>
          <li>Set up midway. Keep the two sight lengths within 2 m of each other.</li>
          <li>
            Read A, then B. Enter each staff reading and horizontal distance. Select <b>Next setup</b>.
          </li>
          <li>
            Move along the same line towards one peg. Set up within a quarter of the peg spacing from it.
            Leave both pegs fixed.
          </li>
          <li>
            Read A, then B again. Enter both new distances. Select <b>Check test</b>.
          </li>
        </ol>
        <p>
          <b>Distances.</b> Use a tape or read the distance to the barcode staff on a digital level. For
          stadia, check the factor. Enter the upper, centre and lower hair readings.
        </p>
        <p>
          <b>Result.</b> LevelSheet compares the A minus B readings for both setups. It uses the change in the
          difference between the sight lengths.
        </p>
        <p className="worked-note">
          In the sample, the distances change from 25 m and 25 m to 5 m and 45 m. A 1 mm discrepancy over 40 m
          gives 0.5 mm per 20 m.
        </p>
        <p>
          The default limit is 1 mm per 20 m. The CC8 training option uses 1 mm per 10 m. Keep failed tests.
          Repeat the check and follow your policy before using the level.
        </p>
        <p>
          Select <b>Finish test</b> to keep the result. The reminder uses the instrument details. Change the
          monthly interval in <b>Survey and test limits</b>.
        </p>
      </div>
    ),
  },
  {
    title: 'Start with the station register',
    terms:
      'import register office CSV number station site name search benchmark serial instrument do not use withdrawn reinstate',
    content: (
      <div className="manual">
        <InspectArt kind="register" />
        <p>
          You can start without a register. For work away from a station, describe the location in{' '}
          <b>Field notes</b>.
        </p>
        <ol>
          <li>
            Check that the office file is complete. Open <b>Register</b> and select <b>Import CSV</b>. Review
            the entries before confirming.
          </li>
          <li>
            Select <b>Level run</b>. Type part of the station number or name. Check both before selecting the
            station.
          </li>
          <li>
            Check the opening mark. LevelSheet suggests the primary benchmark or the only usable mark. Select
            the mark you used.
          </li>
          <li>
            Open <b>Instrument and field details</b>. Match the serial number to the level. A test date alone
            cannot confirm a pass.
          </li>
        </ol>
        <p>
          <b>Check the file.</b> The import date tells you when you loaded the file. Confirm the office
          revision before you use it.
        </p>
        <p>
          <b>Replacing the register.</b> Import removes office entries missing from the new file. Local
          additions, withdrawn marks and saved surveys remain.
        </p>
        <p>
          <b>Do not use.</b> A withdrawn mark stays blocked. To reinstate it, verify the mark, RL and datum
          with your office. Import the current file. Select <b>Reinstate</b> for that mark only.
        </p>
      </div>
    ),
  },
  {
    title: 'Prepare the office CSV',
    terms: 'template format columns register serial primary CSV column guide ' + registerTerms,
    content: (
      <div className="manual">
        <InspectArt kind="register" />
        <p>
          Open <b>Register</b> and select <b>Download example CSV</b>. Replace the fictional entries with your
          own.
        </p>
        <RegisterKey />
      </div>
    ),
  },
  {
    title: 'Reports, backups and import',
    terms:
      'save export device storage data loss PDF CSV JSON restore duplicate register survey policy restore transfer sync',
    content: (
      <div className="manual">
        <InspectArt kind="files" />
        <p>
          Select <b>Export</b> in the survey.
        </p>
        <ul>
          <li>
            <b>PDF report.</b> Read the results and check the misclose. For a submerged staff, the field sheet
            shows the foot RL. The results show the water level.
          </li>
          <li>
            <b>CSV readings.</b> Open the table in a spreadsheet for analysis. The contact and calculated
            level have separate columns.
          </li>
          <li>
            <b>JSON record.</b> Save one survey with its readings, corrections and policy. Use LevelSheet
            0.4.0 or later to restore new files.
          </li>
        </ul>
        <p>
          <b>Keep a copy.</b> Records stay in this browser. Clearing browser data can erase them. In the field
          book, select <b>Back up all</b>. Check the file in your downloads. Save the file outside this
          browser. The backup includes settings and the station and instrument register. If <b>Not saved</b>{' '}
          appears, back up before closing the tab.
        </p>
        <p>
          <b>Restore.</b> Open <b>Back up and restore</b> in <b>Settings</b>. Select <b>Restore backup</b>.
          For a single survey, select <b>Import JSON</b> in the field book. Open the file. Check the list and
          confirm. Import each part of a split backup. LevelSheet skips identical records and keeps changed
          records as separate copies. LevelSheet keeps any register already on the device. Check the office
          register before you resume work. The import date only tells you when this device loaded the file.
        </p>
        <p>
          Check both setups on a recovered two-peg test. Finish the test to include it in reminders. Practice
          records do not affect reminders.
        </p>
      </div>
    ),
  },
  {
    title: 'Install, update and work offline',
    terms:
      'offline app home screen phone Safari keyboard install update menu sounds vibration accessibility voice dictation camera GNSS photos',
    content: (
      <div className="manual">
        <InspectArt kind="offline" />
        <ol>
          <li>
            Open LevelSheet online. Select <b>Install LevelSheet</b> where available. On iPhone, open Share in
            Safari. Select <b>Add to Home Screen</b>.
          </li>
          <li>
            Open the installed app online. Wait for <b>Offline ready</b>. Turn off the connection and reopen
            the app before leaving coverage.
          </li>
          <li>
            Check that each saved reading appears on the sheet. Back up the records outside the browser. The
            Home Screen app and the browser can hold different records. Back up your work before switching.
          </li>
        </ol>
        <p>
          <b>Update.</b> Save the run. Return to the field book while online. In <b>Settings</b>, select{' '}
          <b>Check for updates</b>. If available, select <b>Update now</b>. Keep the browser data.
        </p>
        <p>
          <b>Notes.</b> Type offline. Dictation needs browser support and may use an online speech service.
          Check the transcript. The app does not attach photos or record phone coordinates.
        </p>
        <p>
          <b>Controls.</b> Use Tab to move between fields. With a saved row selected, press Enter to review
          it. To mute sounds, clear <b>Button sounds</b> in <b>Settings</b>. Select <b>Save settings</b>. Set
          vibration separately on supported devices.
        </p>
      </div>
    ),
  },
]
function indexText(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child) ? indexText(child.props.children) : String(child),
    )
    .join(' ')
}

const index = topics.map((topic) =>
  [topic.title, topic.terms, indexText(topic.content)].join(' ').toLowerCase(),
)

function Walkthrough({ back, finish }: { back: () => void; finish: () => void }) {
  const [i, step] = useState(0)
  const [full] = useState(() => example('survey') as Survey)
  const current = lesson[i],
    last = i === lesson.length - 1
  const { rows, s, result, value } = workedStep(full, current)
  return (
    <section className="group">
      <div className="line">
        <button type="button" className="textaction" data-sound="back" onClick={back}>
          <ArrowLeft />
          Field guide
        </button>
        <small className="push">
          {i + 1} of {lesson.length}
        </small>
      </div>
      <progress aria-label="Walkthrough" value={i + 1} max={lesson.length} />
      <div key={i} className="group walkthrough" aria-live="polite">
        <h3
          tabIndex={-1}
          ref={(el) => {
            if (!el) return
            el.closest('.body')?.scrollTo({ top: 0, behavior: 'instant' })
            el.focus({ preventScroll: true })
          }}
        >
          {current.title}
        </h3>
        <InspectArt kind={current.kind} sample />
        <p>{current.action}</p>
        <div className="sheet">
          <table>
            <thead>
              <tr>
                <th>Point</th>
                <th>BS</th>
                <th>IS</th>
                <th>FS</th>
                <th>RL GD</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(-3).map((r, k) => (
                <tr key={r.id} className={k === Math.min(2, rows.length - 1) ? 'change' : ''}>
                  <td>{r.type}</td>
                  {(['bs', 'is', 'fs'] as const).map((sight) => (
                    <td key={sight}>
                      {r.id === rows.at(-1)?.id && current.sight === sight ? (
                        <strong className="active-reading">{r[sight]}</strong>
                      ) : (
                        r[sight]
                      )}
                    </td>
                  ))}
                  <td>{fmt(s.rows[rows.indexOf(r)].levels.LGH)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="calc">
          {result}
          <b>{value}</b>
        </div>
      </div>
      <div className="line">
        {i > 0 && (
          <button
            className="secondary"
            data-sound="back"
            aria-label="Previous step"
            onClick={() => step(i - 1)}
          >
            <ArrowLeft />
          </button>
        )}
        <button className="primary grow" onClick={() => (last ? finish() : step(i + 1))}>
          {last ? 'See full example' : 'Next step'}
          <ArrowRight />
        </button>
      </div>
    </section>
  )
}
export function Guide({ start }: { start: (kind: 'survey' | 'test') => void }) {
  const [walk, setWalk] = useState(false)
  const [query, setQuery] = useState('')
  const words = query
    .toLowerCase()
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
  const matches = topics.filter((_, i) => words.every((word) => index[i].includes(word)))
  if (walk) return <Walkthrough back={() => setWalk(false)} finish={() => start('survey')} />
  return (
    <div className="group">
      <section hidden={Boolean(words.length)} className="group guide-intro" aria-labelledby="guide-examples">
        <h3 id="guide-examples">Try a practice run</h3>
        <button type="button" className="primary" onClick={() => setWalk(true)}>
          <Footprints />
          Walk through a run
          <ArrowRight className="push" />
        </button>
        <p className="hint">Save your reading before you open a sample.</p>
        <button type="button" className="secondary" onClick={() => start('survey')}>
          <Ruler aria-hidden="true" />
          Sample level run
          <ArrowRight aria-hidden="true" className="push" />
        </button>
        <button type="button" className="secondary" onClick={() => start('test')}>
          <ScanLine aria-hidden="true" />
          Sample two-peg test
          <ArrowRight aria-hidden="true" className="push" />
        </button>
      </section>
      <Field
        label="Find a topic"
        type="search"
        placeholder="Try datum, change or CTR"
        value={query}
        on={setQuery}
      />
      <div aria-live="polite" className="hint" hidden={!words.length}>
        {matches.length
          ? matches.length + (matches.length === 1 ? ' topic' : ' topics')
          : 'No matching topics. Try a shorter term.'}
      </div>
      <section aria-label="Field guide topics" className="manual-list">
        {matches.map((topic) => (
          <Disclosure
            key={topic.title + String(matches.length === 1)}
            title={topic.title}
            open={matches.length === 1}
          >
            {topic.content}
          </Disclosure>
        ))}
      </section>
    </div>
  )
}
