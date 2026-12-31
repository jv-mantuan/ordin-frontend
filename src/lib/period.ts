import { todayISO } from './date'

export type PeriodPreset = 'all' | 'thisWeek' | 'thisMonth' | 'next30' | 'lastMonth' | 'custom'

export interface Period {
  preset: PeriodPreset
  /** Only used by 'custom': "YYYY-MM-DD" or ''. */
  from: string
  to: string
}

/** A date-only range for the API; both ends inclusive, either may be missing. */
export interface DateRange {
  from?: string
  to?: string
}

export const isInRange = (day: string, { from, to }: DateRange) => (!from || day >= from) && (!to || day <= to)

export const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: 'all', label: 'Todo o período' },
  { value: 'thisWeek', label: 'Esta semana' },
  { value: 'thisMonth', label: 'Este mês' },
  { value: 'next30', label: 'Próximos 30 dias' },
  { value: 'lastMonth', label: 'Mês passado' },
  { value: 'custom', label: 'Personalizado' },
]

export const REVERSED_PERIOD_MESSAGE = 'A data inicial precisa ser antes da final.'

/**
 * A date field reports every year typed on the way to 2026: 0002, 0020, 0202. Those are not a choice yet.
 * The upper limit leaves room for the exclusive end of the transactions API, one day later.
 */
export const MIN_DATE = '1900-01-01'
export const MAX_DATE = '9999-12-30'
export const UNFINISHED_DATE_MESSAGE = 'Digite o ano com 4 dígitos.'
/** The length check matters: "20266-01-01" sorts before MAX_DATE as text. */
export const isFullDate = (day: string) => day.length === 10 && day >= MIN_DATE && day <= MAX_DATE
export const hasUnfinishedDate = ({ preset, from, to }: Period) =>
  preset === 'custom' && [from, to].some((day) => day !== '' && !isFullDate(day))

/**
 * The range to send for a period, in the browser's local calendar. Returns null when the custom
 * period is reversed (not applied; the UI explains why).
 */
export function periodRange(period: Period, now: Date = new Date()): DateRange | null {
  const y = now.getFullYear()
  const m = now.getMonth()
  switch (period.preset) {
    case 'all':
      return {}
    case 'thisWeek': {
      // Monday to Sunday (Brazilian business week).
      const sinceMonday = (now.getDay() + 6) % 7
      const monday = new Date(y, m, now.getDate() - sinceMonday)
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
      return { from: todayISO(monday), to: todayISO(sunday) }
    }
    case 'thisMonth':
      return { from: todayISO(new Date(y, m, 1)), to: todayISO(new Date(y, m + 1, 0)) }
    case 'lastMonth':
      return { from: todayISO(new Date(y, m - 1, 1)), to: todayISO(new Date(y, m, 0)) }
    case 'next30':
      return { from: todayISO(now), to: todayISO(new Date(y, m, now.getDate() + 30)) }
    case 'custom': {
      const from = period.from || undefined
      const to = period.to || undefined
      if (from && to && from > to) return null
      return { from, to }
    }
  }
}
