import { expect, test } from '@playwright/test'
import { parseRows, SpreadsheetError, type Cell, type ImportRow } from '../src/lib/importRows'
import { findRepeated, resolveRepeated, type RepeatChoice } from '../src/lib/repeatedRows'

// Pure modules: no page, no API. Everything else in e2e/ goes through the screen.
const HEADER: Cell[] = ['Descrição', 'Valor', 'Tipo', 'Data', 'Hora', 'Categoria']
interface Fields { name?: Cell; amount?: Cell; type?: Cell; date?: Cell; time?: Cell; category?: Cell }
const cells = (o: Fields = {}): Cell[] => {
  const f = { name: 'Uber', amount: 50, type: 'Despesa', date: '31/12/2026', time: '14:30', category: 'Transporte', ...o }
  return [f.name, f.amount, f.type, f.date, f.time, f.category]
}
const parseOne = (o: Fields) => parseRows([HEADER, cells(o)])
const utc = (iso: string) => new Date(iso)

test.describe('spreadsheet rows', () => {
  test('reads a row of the template', () => {
    expect(parseOne({})).toEqual({
      rows: [{ line: 2, name: 'Uber', amount: 50, type: 1, date: '2026-12-31T14:30:00.000Z', categoryName: 'Transporte' }],
      errors: [],
    })
  })

  test('finds the columns in any order, whatever the case and accents', () => {
    const { rows, errors } = parseRows([
      ['CATEGORIA', 'descricao', 'Válor', ' tipo ', 'DATA', 'hora', 'Extra'],
      ['Casa', 'Luz', 10, 'Despesa', '31/12/2026', null, 'x'],
    ])
    expect(errors).toEqual([])
    expect(rows).toEqual([{ line: 2, name: 'Luz', amount: 10, type: 1, date: '2026-12-31T00:00:00.000Z', categoryName: 'Casa' }])
  })

  test('works without the Hora column', () => {
    expect(parseRows([HEADER.filter((h) => h !== 'Hora'), ['Luz', 10, 'Despesa', '31/12/2026', 'Casa']]).rows).toHaveLength(1)
  })

  for (const [date, time, expected] of [
    ['1/2/2026', '9:05', '2026-02-01T09:05'],
    ['2026-12-31', '14:30:59', '2026-12-31T14:30'],
    [utc('2026-12-31T00:00:00Z'), utc('1899-12-31T14:29:59.999Z'), '2026-12-31T14:30'],
    ['31/12/2026 14:30', null, '2026-12-31T14:30'],
    [utc('2026-12-31T14:30:00Z'), '', '2026-12-31T14:30'],
    [utc('2026-12-31T14:30:00Z'), '08:00', '2026-12-31T08:00'],
    ['31/12/2026', null, '2026-12-31T00:00'],
  ] as [Cell, Cell, string][]) {
    test(`date ${String(date)} with time ${String(time)} is ${expected}`, () => {
      expect(parseOne({ date, time })).toMatchObject({ errors: [], rows: [{ date: `${expected}:00.000Z` }] })
    })
  }

  for (const [amount, expected] of [[50, 50], ['R$ 1.234,56', 1234.56], ['12.34', 12.34], [0.1 + 0.2, 0.3]] as [Cell, number][]) {
    test(`amount ${String(amount)} is ${expected}`, () => {
      expect(parseOne({ amount })).toMatchObject({ errors: [], rows: [{ amount: expected }] })
    })
  }

  test('accepts the type in any case and a numeric description', () => {
    expect(parseOne({ type: ' despesa ' }).rows[0].type).toBe(1)
    expect(parseOne({ type: 'RECEITA' }).rows[0].type).toBe(0)
    expect(parseOne({ name: 123 }).rows[0].name).toBe('123')
  })

  test('ignores blank rows without shifting the line numbers', () => {
    const { rows, errors } = parseRows([HEADER, [], [null, ' ', null], cells(), cells({ amount: 'abc' }), []])
    expect(rows.map((r) => r.line)).toEqual([4])
    expect(errors).toEqual([{ line: 5, message: 'Valor inválido' }])
  })

  for (const [fields, message] of [
    [{ name: ' ' }, 'Descrição vazia'],
    [{ name: 'a'.repeat(201) }, 'Descrição com mais de 200 caracteres'],
    [{ amount: null }, 'Valor vazio'],
    [{ amount: 'abc' }, 'Valor inválido'],
    [{ amount: 1.234 }, 'Valor inválido'],
    [{ amount: 0 }, 'Valor precisa ser maior que zero'],
    [{ amount: -5 }, 'Valor precisa ser maior que zero'],
    [{ amount: '-5' }, 'Valor precisa ser maior que zero'],
    [{ amount: 1e13 }, 'Valor acima do máximo permitido'],
    [{ type: 'Pix' }, 'Tipo precisa ser Receita ou Despesa'],
    [{ type: null }, 'Tipo precisa ser Receita ou Despesa'],
    [{ date: null }, 'Data vazia'],
    [{ date: '31/02/2026' }, 'Data inválida'],
    [{ date: '31/12/26' }, 'Data inválida'],
    [{ date: '31/12/1899' }, 'Data inválida'],
    [{ date: 46387 }, 'Data inválida'],
    [{ time: '25:00' }, 'Hora inválida'],
    [{ time: '14h' }, 'Hora inválida'],
    [{ category: '' }, 'Categoria vazia'],
    [{ category: 'a'.repeat(101) }, 'Categoria com mais de 100 caracteres'],
    [{ category: '', amount: null }, 'Valor vazio'],
  ] as [Fields, string][]) {
    test(`explains ${JSON.stringify(fields).slice(0, 40)}: ${message}`, () => {
      expect(parseOne(fields)).toEqual({ rows: [], errors: [{ line: 2, message }] })
    })
  }

  test('refuses a file that is not the template', () => {
    const refusal = (rows: Cell[][]) => {
      try {
        parseRows(rows)
      } catch (error) {
        expect(error).toBeInstanceOf(SpreadsheetError)
        return (error as Error).message
      }
      return null
    }
    expect(refusal([['Descrição', 'Tipo', 'Categoria'], ['a']])).toBe('Faltam colunas na planilha: Valor, Data. Baixe o modelo para ver o formato.')
    expect(refusal([[...HEADER, 'valor'], cells()])).toBe('A coluna Valor aparece mais de uma vez.')
    expect(refusal([HEADER, [], [null, '']])).toBe('A planilha não tem transações.')
    expect(refusal([])).toBe('A planilha não tem transações.')
    expect(refusal([HEADER, ...Array.from({ length: 5001 }, () => cells())])).toBe('A planilha tem mais de 5.000 linhas. Divida em arquivos menores.')
    expect(refusal([HEADER, ...Array.from({ length: 5000 }, () => cells())])).toBeNull()
  })
})

test.describe('repeated rows', () => {
  const row = (line: number, o: Partial<ImportRow> = {}): ImportRow =>
    ({ line, name: 'Diarista', amount: 50, type: 1, date: '2026-12-31T14:30:00.000Z', categoryName: 'Casa', ...o })
  const rows = [row(7), row(8, { name: ' diarista ' }), row(9, { categoryName: 'CASA' }), row(10, { date: '2026-12-31T14:31:00.000Z' })]
  const resolve = (choice: RepeatChoice) => resolveRepeated(rows, new Map([[findRepeated(rows)[0].key, choice]]))

  test('are grouped with their total; another time is another transaction', () => {
    const groups = findRepeated(rows)
    expect(groups).toHaveLength(1)
    expect(groups[0].rows.map((r) => r.line)).toEqual([7, 8, 9])
    expect(groups[0].total).toBe(150)
  })

  test('follow the choice of the person', () => {
    expect(resolve('separate')).toEqual(rows)
    expect(resolve('sum')).toEqual([{ ...rows[0], amount: 150 }, rows[3]])
    expect(resolve('one')).toEqual([rows[0], rows[3]])
    expect(resolveRepeated(rows, new Map())).toEqual(rows)
  })

  test('add up in cents, and have no total above the maximum', () => {
    expect(findRepeated([1, 2, 3].map((line) => row(line, { amount: 0.1 })))[0].total).toBe(0.3)
    expect(findRepeated([1, 2].map((line) => row(line, { amount: 9_999_999_999_999 })))[0].total).toBeNull()
  })
})
