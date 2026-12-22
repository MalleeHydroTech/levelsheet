import { useState } from 'react'
import type { Row } from './model'
import { InspectArt } from './Illustrations'

export const methods = {
  surface: 'At surface',
  staff: 'Submerged',
  gauge: 'Staff gauge',
  tape: 'Tape-down',
} as const
const examples = {
  surface: {
    direction:
      'From a safe position, hold the levelling staff plumb with its foot at the water surface. Enter the level sight only.',
    steps: [
      ['Height of instrument', '3.551mLGH'],
      ['Less the level sight', '1.875 m'],
    ],
  },
  staff: {
    direction:
      'Work from a safe position. Rest the staff on a firm point under water. Hold it plumb. Take the level sight. Read the waterline up from the foot before you move the staff.',
    steps: [
      ['Height of instrument', '3.551mLGH'],
      ['Less the level sight', '2.000 m'],
      ['RL at the staff foot', '1.551mLGH'],
      ['Plus water above the foot', '0.125 m'],
    ],
  },
  gauge: {
    direction:
      'Select the graduation you surveyed on this plate. Enter the gauge reading as you saw it. The plate sits 15 mm low, so it reads 15 mm high. LevelSheet subtracts 15 mm.',
    steps: [
      ['Reading on the gauge', '1.691 m'],
      ['Plate correction', '− 0.015 m'],
    ],
  },
  tape: {
    direction:
      'Select a point you surveyed in this run. Measure straight down from the same staff contact to the water. Enter the drop as a positive distance.',
    steps: [
      ['RL at the contact', '1.985mLGH'],
      ['Less the tape drop', '0.309 m'],
    ],
  },
} as const

export function WaterExample({ method }: { method?: Row['method'] }) {
  const [selected, choose] = useState<Row['method']>('staff')
  const active = method ?? selected
  const { direction, steps } = examples[active]
  return (
    <div className="worked">
      {!method && (
        <div className="water-choice">
          <div role="group" aria-label="Compare water levels">
            {(Object.keys(methods) as Row['method'][]).map((key) => (
              <button key={key} type="button" aria-pressed={key === active} onClick={() => choose(key)}>
                {methods[key]}
              </button>
            ))}
          </div>
        </div>
      )}
      <figure aria-live="polite">
        <figcaption>Worked example at 09:15 AEST</figcaption>
        <InspectArt kind={active} />
        <p>{direction}</p>
        <dl aria-label="How LevelSheet calculates the water level">
          {steps.map(([label, v]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>Water level</dt>
            <dd>1.676mLGH</dd>
          </div>
        </dl>
      </figure>
    </div>
  )
}
