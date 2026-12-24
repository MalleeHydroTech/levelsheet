// Office CSVs use Australian calendar dates. Retain ISO dates for JSON, comparisons and native inputs.
export function officeDate(value: string) {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
}

export function registerDate(value: string): string | null {
  if (!value) return ''
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  const iso = parts ? [parts[3], parts[2].padStart(2, '0'), parts[1].padStart(2, '0')].join('-') : value
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const date = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null
}
