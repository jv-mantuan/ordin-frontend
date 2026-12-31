import type { DateRange } from './period'

/**
 * Transactions are calendar days stored as UTC midnight (the form sends "YYYY-MM-DD" as a UTC date),
 * so months and days must be cut in UTC too. Local boundaries would push the 1st into the previous month.
 */
export const TRANSACTION_TIME_ZONE = 'UTC'

/** The calendar month shown for `date` (its local year/month), as UTC instants: `from` inclusive, `to` exclusive. */
export function monthRange(date: Date): { from: string; to: string } {
  const from = new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1))
  const to = new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 1))
  return { from: from.toISOString(), to: to.toISOString() }
}

/**
 * A range of calendar days (both ends inclusive) as the instants the transactions API expects:
 * `from` inclusive, `to` exclusive, so the last day is fully included.
 */
export function transactionRange({ from, to }: DateRange): DateRange {
  const dayMs = 86_400_000
  return {
    ...(from && { from: new Date(Date.parse(from)).toISOString() }),
    ...(to && { to: new Date(Date.parse(to) + dayMs).toISOString() }),
  }
}
