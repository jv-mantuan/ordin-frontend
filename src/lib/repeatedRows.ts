import { MAX_AMOUNT } from '../schemas/service.schema'
import type { ImportRow } from './importRows'

/** Import all of them, one with the total, or only the first. */
export type RepeatChoice = 'separate' | 'sum' | 'one'

export interface RepeatedGroup {
  key: string
  /** Two or more, in the order of the file. */
  rows: ImportRow[]
  /** Null when it does not fit in one transaction. */
  total: number | null
}

const toCents = (amount: number) => Math.round(amount * 100)
const nameKey = (name: string) => name.trim().toLowerCase()

/** The same comparison as the API (import-plan.ts). */
const keyOf = (row: ImportRow) =>
  JSON.stringify([nameKey(row.name), nameKey(row.categoryName), row.date, row.type, toCents(row.amount)])

export function findRepeated(rows: ImportRow[]): RepeatedGroup[] {
  const groups = new Map<string, ImportRow[]>()
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row])
  return [...groups].filter(([, group]) => group.length > 1).map(([key, group]) => {
    const total = (toCents(group[0].amount) * group.length) / 100
    return { key, rows: group, total: total > MAX_AMOUNT ? null : total }
  })
}

/** Groups without a choice stay as they are. */
export function resolveRepeated(rows: ImportRow[], choices: ReadonlyMap<string, RepeatChoice>): ImportRow[] {
  const totals = new Map(findRepeated(rows).map((group) => [group.key, group.total]))
  const seen = new Set<string>()
  return rows.flatMap((row) => {
    const key = keyOf(row)
    const choice = choices.get(key) ?? 'separate'
    if (choice === 'separate' || !totals.has(key)) return [row]
    if (seen.has(key)) return []
    seen.add(key)
    return [choice === 'sum' ? { ...row, amount: totals.get(key) ?? row.amount } : row]
  })
}
