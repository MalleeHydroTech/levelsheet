import { fields, markTypes } from './register'

const columnHelp: Record<(typeof fields)[number], string> = {
  station_number:
    'Required on every station or mark row. Repeat the same number for each mark, for example 123456.',
  station_name: 'Use the station name, for example Wattleglass Creek at Lantern Bend.',
  gauge_zero_mAHD:
    'RL of gauge zero on the Australian Height Datum (AHD). Leave blank if the connection is unknown.',
  mark_type:
    Object.entries(markTypes)
      .map(([code, name]) => code + ' = ' + name.toLowerCase() + '.')
      .join(' ') + ' A blank entry defaults to BM.',
  mark_name:
    'Use a different name for each mark at the station, for example BM1. Leave blank for a station without marks.',
  primary:
    'Enter yes for one usable mark with a known RL. Leave the rest blank. LevelSheet suggests this mark when you start a run.',
  status:
    'Use unverified for a mark you need to check. Use do_not_use for a withdrawn mark. A blank entry does not verify a mark.',
  description:
    'Describe the location and the exact point the staff touches. The words “do not use” or “unreliable” block the mark.',
  rl_lgh_m: 'Mark RL on gauge datum (GD). The CSV keeps the original heading for local gauge height (LGH).',
  rl_ahd_m:
    'Mark RL on AHD. In the example, gauge zero is 72.000mAHD. BM1 is 3.500mGD, so its RL is 75.500mAHD.',
  rl_assumed_m:
    'RL assigned to a mark on an assumed datum, for example 100.000. This value does not establish a connection to AHD or GD.',
  rl_other:
    'RL on another named datum. Enter the datum name in the next column. LevelSheet keeps this RL for reference only.',
  datum_other_name: 'Name of the datum used for rl_other, for example Mill survey datum.',
  make: 'Instrument manufacturer. Enter the make and serial number on each instrument row.',
  model: 'Model shown on the instrument, for example SDL50.',
  serial_number: 'Use a different serial number for each instrument. Keep any leading zeros.',
  reading_method: 'Enter digital for a digital level or manual_automatic for an optical level.',
  last_calibration_date: 'Date of the last calibration, for example 18/06/2026.',
  last_two_peg_date:
    'Date of the last two-peg test, for example 03/12/2026. The date alone does not confirm a pass.',
}

export const registerTerms = [...fields, ...Object.values(columnHelp)].join(' ')

export function RegisterKey() {
  return (
    <div className="register-key">
      <p>
        Keep all 19 headings. Use one row per mark and a separate row per instrument. Leave unknown values
        blank. Zero is a value.
      </p>
      <p>
        In a spreadsheet, set station and serial numbers to text before you enter them. Use DD/MM/YYYY for
        dates. Save as UTF-8 CSV, up to 10,000 rows and 3 MB.
      </p>
      {(
        [
          ['Station', 0, 3],
          ['Reference mark', 3, 8],
          ['Reduced level (RL) in metres', 8, 13],
          ['Instrument', 13, fields.length],
        ] as const
      ).map(([heading, start, end]) => (
        <section key={heading}>
          <h3>{heading}</h3>
          {start === 8 && <p>Use the column for each known datum. Enter up to four decimal places.</p>}
          <dl>
            {fields.slice(start, end).map((field) => (
              <div key={field}>
                <dt>
                  <code>{field}</code>
                </dt>
                <dd>{columnHelp[field]}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
