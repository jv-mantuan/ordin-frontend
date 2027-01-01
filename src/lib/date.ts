const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Today as "YYYY-MM-DD" in the browser's local time zone.
 * Not toISOString(): after 21:00 in UTC−3 that is already tomorrow.
 */
export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** "2026-11-14" → "14/11/2026", by string split (no Date parsing, no time zone shift). */
export function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/**
 * Transactions store the clock time as if it were UTC, like their days (see TRANSACTION_TIME_ZONE):
 * 14:30 is 14:30Z whatever the time zone of the browser. 00:00 stands for "no time".
 */
export function toInstant(day: string, time: string): string {
  return new Date(`${day}T${time || '00:00'}:00.000Z`).toISOString()
}

/** The "HH:MM" of a transaction, or '' when it has no time. */
export function timeOf(instant: string | Date): string {
  const time = new Date(instant).toISOString().slice(11, 16)
  return time === '00:00' ? '' : time
}

/** "31/12/2026 14:30", or only the date when there is no time. */
export function formatTransactionDate(instant: string | Date): string {
  const day = formatDateBR(new Date(instant).toISOString().slice(0, 10))
  const time = timeOf(instant)
  return time ? `${day} ${time}` : day
}

/** "31/12/2026" in the person's time zone, for a real instant (not a transaction date). */
export const formatLocalDate = (instant: string): string => formatDateBR(todayISO(new Date(instant)))

/** "31/12/2026 14:30" in the person's time zone, for a real instant (not a transaction date). */
export function formatLocalDateTime(instant: string): string {
  const date = new Date(instant)
  return `${formatLocalDate(instant)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
