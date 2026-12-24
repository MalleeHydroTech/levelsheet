import { z } from 'zod'
import { key, parseRegister, registerCSV, usable, type Register } from './register'

// Retain device-only marks, nominations and import provenance. Validate the same
// levels, station identities and instrument dates as an office CSV.
const text = z.string().max(200)
const local = z.boolean().optional()
const mark = z.object({
  type: z.enum(['BM', 'TBM', 'SSM', 'PSM']),
  name: text.trim().min(1),
  description: z.string().max(6000),
  primary: z.boolean(),
  blocked: z.boolean(),
  levels: z.object({ LGH: text, AHD: text, ASS: text }),
  other: text,
  otherName: text,
  local,
})
const station = z.object({
  number: text.trim().min(1),
  name: text,
  zero: text,
  local,
  marks: z.array(mark).max(10000),
})
const instrument = z.object({
  make: text,
  model: text,
  serial: text.trim().min(1),
  method: text,
  calibration: z.union([z.literal(''), z.iso.date()]),
  test: z.union([z.literal(''), z.iso.date()]),
  local,
})
function consistent(reg: Register) {
  if (reg.stations.reduce((n, s) => n + Math.max(s.marks.length, 1), reg.instruments.length) > 10000)
    return false
  try {
    const numbers = new Map(reg.stations.map((s) => [key(s.number), s]))
    if (numbers.size !== reg.stations.length) return false
    const nominations = new Set<string>()
    for (const [number, name] of reg.choices ?? []) {
      if (
        nominations.has(number) ||
        !numbers.get(number)?.marks.some((m) => key(m.name) === name && usable(m))
      )
        return false
      nominations.add(number)
    }
    for (const s of reg.stations)
      if (s.marks.filter((m) => m.primary).length > 1 || s.marks.some((m) => m.primary && !usable(m)))
        return false
    // A nomination must not mask an invalid primary or a prohibited mark.
    const csv = registerCSV({ ...reg, choices: [] })
    if (new Blob([csv]).size > 3 * 1024 * 1024) return false
    const parsed = parseRegister(csv)
    return parsed.stations.every((s, i) =>
      s.marks.every((m, k) => m.blocked === reg.stations[i].marks[k].blocked),
    )
  } catch {
    return false
  }
}
export const savedRegister = z
  .object({
    stations: z.array(station).max(10000),
    instruments: z.array(instrument).max(10000),
    choices: z
      .array(z.tuple([text, text]))
      .max(10000)
      .optional(),
    source: z.object({ file: z.string().max(255), importedAt: z.iso.datetime() }).optional(),
  })
  .refine(consistent, 'Check the station register in this backup.')
