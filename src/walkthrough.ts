import type { Picture } from './Illustrations'
import { fmt, mm } from './data'
import { reduceSurvey } from './engine'
import type { Survey } from './model'

// Each action has its own drawing. Both sights at the change share one field-book row.
type Step = {
  title: string
  kind: Picture
  action: string
  sight: 'bs' | 'is' | 'fs'
  row: number
}
export const lesson = [
  {
    title: 'Start on BM1',
    kind: 'start',
    row: 0,
    sight: 'bs',
    action:
      'Check the datum and the reduced level (RL) of BM1. Rest the staff on the brass pin. Enter the backsight.',
  },
  {
    title: 'Sight the gauge plate',
    kind: 'plate',
    row: 1,
    sight: 'is',
    action:
      'Rest the staff on the folded ear at the 2 m graduation. Take an intermediate sight. Check the misclose before you adjust the plate.',
  },
  {
    title: 'Take the foresight',
    kind: 'foresight',
    row: 2,
    sight: 'fs',
    action:
      'Select Change. Take a foresight on the post cap. Leave the staff on that spot while you move the level.',
  },
  {
    title: 'Take the backsight',
    kind: 'backsight',
    row: 2,
    sight: 'bs',
    action:
      'Set up the level again. Take a backsight on the same spot. LevelSheet puts both sights on one row.',
  },
  {
    title: 'Check the change',
    kind: 'repeat',
    row: 3,
    sight: 'is',
    action:
      'Select Recheck. Return the staff to the same folded ear. Take another intermediate sight. Compare the two reduced levels.',
  },
  {
    title: 'Measure the water level',
    kind: 'staff',
    row: 4,
    sight: 'is',
    action:
      'Select Submerged. From a safe position, hold the staff upright on firm rock. Take the sight. Keep the staff still. At 10:42 AEST, the water is 0.080 m above the foot. LevelSheet adds this depth to the foot RL.',
  },
  {
    title: 'Identify the sensing point',
    kind: 'ctr',
    row: 5,
    sight: 'is',
    action:
      'Sight the staff on the rim of the BU07 cap. Record the drop to the outlet centre. The estimated drop here is 40 mm. LevelSheet subtracts it from the rim RL.',
  },
  {
    title: 'Close on BM1',
    kind: 'return',
    row: 6,
    sight: 'fs',
    action:
      'Take the closing foresight on the same brass pin. The misclose is within the 4 mm limit. After closure, the crew raised the plate 15 mm. A check sight of 2.563 m from setup 2 gave 2.000mGD.',
  },
] as const satisfies ReadonlyArray<Step>

const sights = { bs: 'Backsight', is: 'Intermediate sight', fs: 'Foresight' }
export function workedStep(full: Survey, step: Step) {
  const rows = full.rows.slice(0, step.row + 1)
  const current = rows[step.row]
  if (current.role === 'change' && step.sight === 'fs') rows[step.row] = { ...current, bs: '' }
  const s = reduceSurvey({ ...full, rows })
  const latest = s.rows.at(-1)!
  const result =
    step.sight === 'bs'
      ? 'Height of instrument'
      : step.kind === 'return'
        ? 'Misclose'
        : step.kind === 'staff'
          ? 'Water level'
          : step.kind === 'ctr'
            ? 'Estimated CTR'
            : 'Reduced level'
  const value =
    step.kind === 'return' ? mm(s.misclose) : fmt(step.sight === 'bs' ? latest.hi : latest.levels.LGH) + 'mGD'
  const reading = current[step.sight] + ' m'
  const sight = sights[step.sight]
  return { rows, s, result, value, sight, reading }
}
