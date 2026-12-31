import { useState } from 'react'
import { hasUnfinishedDate, periodRange, type Period } from '../lib/period'
import { useToday } from './useToday'

/**
 * State of a `PeriodFilter`. `range` is what goes to the API. A custom period that is reversed or still
 * being typed is not applied, so the screen keeps the last valid one.
 */
export function usePeriodFilter() {
  const [period, setPeriod] = useState<Period>({ preset: 'all', from: '', to: '' })
  const [applied, setApplied] = useState(period)
  // Ready-made periods follow the calendar: "Este mês" changes by itself on a page left open overnight.
  const now = new Date(`${useToday()}T00:00:00`)
  const range = periodRange(applied, now) ?? {}

  const onChange = (next: Period) => {
    setPeriod(next)
    if (!hasUnfinishedDate(next) && periodRange(next)) setApplied(next)
  }

  const invalid = !hasUnfinishedDate(period) && periodRange(period) === null
  return { range, periodProps: { value: period, range, onChange, invalid } }
}
