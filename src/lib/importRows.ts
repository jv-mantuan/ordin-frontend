import { MAX_AMOUNT } from '../schemas/service.schema'
import type { TransactionType } from '../types/transaction'
import { formatDateBR, toInstant } from './date'
import { parseAmount } from './money'
import { isFullDate } from './period'

/** What a cell of a spreadsheet can hold. Dates come as UTC instants. */
export type Cell = string | number | boolean | Date | null

/** A valid row, as the import API expects it. */
export interface ImportRow {
  /** Row number in the spreadsheet. */
  line: number
  name: string
  amount: number
  type: TransactionType
  /** ISO instant (see toInstant). */
  date: string
  categoryName: string
}

export interface LineIssue {
  line: number
  message: string
}

/** The whole file was refused. The message is shown to the person. */
export class SpreadsheetError extends Error {}

const MAX_ROWS = 5000
const COLUMNS = ['Descrição', 'Valor', 'Tipo', 'Data', 'Hora', 'Categoria'] as const
type Column = (typeof COLUMNS)[number]

const isBlank = (cell: Cell | undefined) => cell === null || cell === undefined || (typeof cell === 'string' && cell.trim() === '')
const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** Stops at the first problem of a row. */
class RowError extends Error {}
const fail = (message: string): never => { throw new RowError(message) }

/** Checks the rows of a spreadsheet whose first row is the header. */
export function parseRows(cells: Cell[][]): { rows: ImportRow[]; errors: LineIssue[] } {
  const filled = cells.map((row, i) => ({ row, line: i + 1 })).filter(({ row }) => !row.every(isBlank))
  if (filled.length === 0) throw new SpreadsheetError('A planilha não tem transações.')
  const positions = findColumns(cells[0])
  const data = filled.filter(({ line }) => line > 1)
  if (data.length === 0) throw new SpreadsheetError('A planilha não tem transações.')
  if (data.length > MAX_ROWS) throw new SpreadsheetError('A planilha tem mais de 5.000 linhas. Divida em arquivos menores.')

  const rows: ImportRow[] = []
  const errors: LineIssue[] = []
  for (const { row, line } of data) {
    const cell = (column: Column) => row[positions.get(column) ?? -1] ?? null
    try {
      // In the order of the template, so the first problem reported is the leftmost one.
      rows.push({
        line,
        name: readText(cell('Descrição'), 'Descrição', 200),
        amount: readAmount(cell('Valor')),
        type: readType(cell('Tipo')),
        date: readInstant(cell('Data'), cell('Hora')),
        categoryName: readText(cell('Categoria'), 'Categoria', 100),
      })
    } catch (error) {
      if (!(error instanceof RowError)) throw error
      errors.push({ line, message: error.message })
    }
  }
  return { rows, errors }
}

function findColumns(header: Cell[]): Map<Column, number> {
  const titles = header.map((cell) => withoutAccents(String(cell ?? '')))
  const positions = new Map<Column, number>()
  for (const column of COLUMNS) {
    const title = withoutAccents(column)
    const position = titles.indexOf(title)
    if (position === -1) continue
    if (titles.lastIndexOf(title) !== position) throw new SpreadsheetError(`A coluna ${column} aparece mais de uma vez.`)
    positions.set(column, position)
  }
  const missing = COLUMNS.filter((column) => column !== 'Hora' && !positions.has(column))
  if (missing.length > 0) {
    throw new SpreadsheetError(`Faltam colunas na planilha: ${missing.join(', ')}. Baixe o modelo para ver o formato.`)
  }
  return positions
}

function readText(cell: Cell, column: Column, max: number): string {
  const text = (cell instanceof Date ? formatDateBR(cell.toISOString().slice(0, 10)) : String(cell ?? '')).trim()
  if (!text) fail(`${column} vazia`)
  if (text.length > max) fail(`${column} com mais de ${max} caracteres`)
  return text
}

function readAmount(cell: Cell): number {
  if (isBlank(cell)) fail('Valor vazio')
  let amount = Number.NaN
  if (typeof cell === 'number') {
    // Formulas leave noise far below the cent (0.30000000000000004).
    const rounded = Math.round(cell * 100) / 100
    if (Math.abs(rounded - cell) < 1e-6) amount = rounded
  } else if (typeof cell === 'string') {
    const [, minus, digits] = /^\s*([-−]?)(.*)$/s.exec(cell) ?? []
    amount = parseAmount(digits ?? '') * (minus ? -1 : 1)
  }
  if (Number.isNaN(amount)) fail('Valor inválido')
  if (amount <= 0) fail('Valor precisa ser maior que zero')
  if (amount > MAX_AMOUNT) fail('Valor acima do máximo permitido')
  return amount
}

function readType(cell: Cell): TransactionType {
  const text = withoutAccents(String(cell ?? ''))
  if (text === 'receita') return 0
  if (text === 'despesa') return 1
  return fail('Tipo precisa ser Receita ou Despesa')
}

/** Date cells are fractions of a day: 14:30 may arrive as 14:29:59.999. */
const toIso = (date: Date) => new Date(Math.round(date.getTime() / 1000) * 1000).toISOString()

/** The time column wins; without it, a time written in the date cell is used. */
function readInstant(dateCell: Cell, timeCell: Cell): string {
  if (isBlank(dateCell)) fail('Data vazia')
  const { day, time } = readDate(dateCell)
  return toInstant(day, isBlank(timeCell) ? time : readTime(timeCell))
}

function readDate(cell: Cell): { day: string; time: string } {
  let day = ''
  let time = ''
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    day = toIso(cell).slice(0, 10)
    time = toIso(cell).slice(11, 16)
  } else if (typeof cell === 'string') {
    const [, date, rest] = /^(\S+)(?:[\sT]+(\S+))?$/.exec(cell.trim().replace(/^(\d{4}-\d{2}-\d{2})T/, '$1 ')) ?? []
    const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date ?? '')
    day = br ? `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}` : (date ?? '')
    if (rest) time = readTime(rest)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isFullDate(day) || !isCalendarDay(day)) fail('Data inválida')
  return { day, time }
}

/** JavaScript turns February 31st into March 3rd. */
function isCalendarDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day)
}

function readTime(cell: Cell): string {
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) return toIso(cell).slice(11, 16)
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.exec(typeof cell === 'string' ? cell.trim() : '')
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : fail('Hora inválida')
}
