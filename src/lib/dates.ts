// All dates are ISO strings (yyyy-mm-dd) in local calendar terms. Math is done in UTC to avoid DST bugs.

export function todayISO(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const toUTC = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const fromUTC = (dt: Date) => dt.toISOString().slice(0, 10)

export const addDays = (iso: string, n: number) => {
  const dt = toUTC(iso)
  dt.setUTCDate(dt.getUTCDate() + n)
  return fromUTC(dt)
}

export const addMonths = (iso: string, n: number) => {
  const dt = toUTC(iso)
  dt.setUTCDate(1)
  dt.setUTCMonth(dt.getUTCMonth() + n)
  return fromUTC(dt)
}

/** 0 = Monday … 6 = Sunday (the workbook's week starts Monday). */
export const weekdayMon0 = (iso: string) => (toUTC(iso).getUTCDay() + 6) % 7

export const startOfWeek = (iso: string) => addDays(iso, -weekdayMon0(iso))
export const startOfMonth = (iso: string) => iso.slice(0, 8) + '01'

export function monthGrid(monthISO: string): string[] {
  const first = startOfMonth(monthISO)
  const start = startOfWeek(first)
  const days: string[] = []
  for (let i = 0; i < 42; i++) days.push(addDays(start, i))
  // trim a trailing all-next-month week
  return days.slice(35).every((d) => d.slice(0, 7) !== first.slice(0, 7)) ? days.slice(0, 35) : days
}

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  toUTC(iso).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })

export const fmtWeekday = (iso: string) => fmt(iso, { weekday: 'long' })
export const fmtWeekdayShort = (iso: string) => fmt(iso, { weekday: 'short' })
export const fmtMonthDay = (iso: string) => fmt(iso, { month: 'short', day: 'numeric' })
export const fmtLong = (iso: string) => fmt(iso, { weekday: 'long', month: 'long', day: 'numeric' })
export const fmtMonthYear = (iso: string) => fmt(iso, { month: 'long', year: 'numeric' })
export const dayNum = (iso: string) => Number(iso.slice(8, 10))

export function relativeLabel(iso: string, today: string): string | undefined {
  const diff = Math.round((toUTC(iso).getTime() - toUTC(today).getTime()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return undefined
}
