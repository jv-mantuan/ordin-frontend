import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const TEMPLATE = 'public/modelo-transacoes.xlsx'
const SAMPLE = 'e2e/files/importacao.xlsx'

/** Runs the reader in the browser, where it needs File, workers and TextDecoder, then checks the rows. */
async function read(page: Page, name: string, bytes: Buffer) {
  return page.evaluate(
    async ({ name, base64 }) => {
      const { readSpreadsheet } = await import(/* @vite-ignore */ '/src/lib/readSpreadsheet.ts' as string)
      const { parseRows } = await import(/* @vite-ignore */ '/src/lib/importRows.ts' as string)
      const file = new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name)
      try {
        const cells: unknown[][] = await readSpreadsheet(file)
        return { cells: JSON.parse(JSON.stringify(cells)), ...parseRows(cells) }
      } catch (error) {
        return { refused: (error as Error).message }
      }
    },
    { name, base64: bytes.toString('base64') },
  )
}

test.beforeEach(async ({ page }) => {
  await page.goto('/transacoes')
  await expect(page.getByRole('heading', { name: 'Transações' })).toBeVisible()
})

test('reads the first sheet of an xlsx, keeping the row numbers of Excel', async ({ page }) => {
  const result = await read(page, 'importacao.xlsx', readFileSync(SAMPLE))
  expect(result.refused).toBeUndefined()
  expect(result.rows).toEqual([
    { line: 2, name: 'Mercado', amount: 50, type: 1, date: '2026-12-31T14:30:00.000Z', categoryName: 'Casa' },
  ])
  // Row 3 is blank.
  expect(result.errors).toEqual([{ line: 4, message: 'Valor inválido' }])
})

test('the template has the expected columns and nothing to import', async ({ page }) => {
  const { refused } = await read(page, 'modelo.xlsx', readFileSync(TEMPLATE))
  expect(refused).toBe('A planilha não tem transações.')
})

test('reads csv files as Excel and other apps save them', async ({ page }) => {
  const text = (separator: string) =>
    [
      ['Descrição', 'Valor', 'Tipo', 'Data', 'Hora', 'Categoria'],
      ['Pão', '4.50', 'Despesa', '31/12/2026', '14:30', 'Alimentação'],
      [],
      ['Luz', 'abc', 'Despesa', '31/12/2026', '', 'Casa'],
    ].map((row) => row.join(separator)).join('\r\n')
  const files = {
    'utf-8 and semicolons': Buffer.from(text(';')),
    'utf-8 and commas': Buffer.from(text(',')),
    'byte order mark': Buffer.from(`\uFEFF${text(';')}`),
    'Windows-1252': Buffer.from(text(';'), 'latin1'),
  }
  for (const [kind, bytes] of Object.entries(files)) {
    const result = await read(page, 'gastos.CSV', bytes)
    expect(result.rows, kind).toEqual([
      { line: 2, name: 'Pão', amount: 4.5, type: 1, date: '2026-12-31T14:30:00.000Z', categoryName: 'Alimentação' },
    ])
    expect(result.errors, kind).toEqual([{ line: 4, message: 'Valor inválido' }])
  }
})

test('keeps a separator that is inside quotes', async ({ page }) => {
  const csv = 'Descrição;Valor;Tipo;Data;Categoria\n"Mercado; feira";"1.234,50";Despesa;31/12/2026;Casa'
  const { rows } = await read(page, 'a.csv', Buffer.from(csv))
  expect(rows).toMatchObject([{ name: 'Mercado; feira', amount: 1234.5 }])
})

test('finds the separator in short files full of commas', async ({ page }) => {
  const csv = 'Descrição;Valor;Tipo;Data;Hora;Categoria\r\nPão, leite;50,00;Despesa;31/12/2026;14:30;Casa\r\nPão, ovo;5,00;Despesa;31/12/2026;14:30;Casa\r\n'
  const { refused, rows } = await read(page, 'a.csv', Buffer.from(csv))
  expect(refused).toBeUndefined()
  expect(rows).toMatchObject([{ name: 'Pão, leite', amount: 50 }, { name: 'Pão, ovo', amount: 5 }])
})

test('reads every row of a file with mixed line endings', async ({ page }) => {
  const row = (name: string) => `${name};50,00;Despesa;31/12/2026;Casa`
  const csv = `Descrição;Valor;Tipo;Data;Categoria\r\n${row('A')}\n${row('B')}\n${row('C')}`
  const { rows, errors } = await read(page, 'a.csv', Buffer.from(csv))
  expect(errors).toEqual([])
  expect(rows).toMatchObject([{ line: 2, name: 'A', categoryName: 'Casa' }, { line: 3, name: 'B' }, { line: 4, name: 'C' }])
})

test('refuses misplaced quotes, which would hide the rows after them', async ({ page }) => {
  const row = (name: string) => `${name};50,00;Despesa;31/12/2026;Casa`
  const refusal = async (...names: string[]) =>
    (await read(page, 'a.csv', Buffer.from(['Descrição;Valor;Tipo;Data;Categoria', ...names.map(row)].join('\n')))).refused
  const message = 'Há aspas fora do lugar na linha 3. Corrija a linha e escolha o arquivo de novo.'
  expect(await refusal('Pão', '"Bar" do Zé', 'Luz')).toBe(message)
  expect(await refusal('Pão', '"Bar do Zé', 'Luz')).toBe(message)
  expect(await refusal('Pão', '"Bar ""do"" Zé"', 'TV 32"')).toBeUndefined()
})

test('explains why a file cannot be read', async ({ page }) => {
  const refusal = async (name: string, bytes: Buffer) => (await read(page, name, bytes)).refused
  expect(await refusal('a.xls', Buffer.from('x'))).toBe('Use um arquivo .xlsx ou .csv.')
  expect(await refusal('a.pdf', Buffer.from('x'))).toBe('Use um arquivo .xlsx ou .csv.')
  expect(await refusal('a.csv', Buffer.alloc(5 * 1024 * 1024 + 1, 'a'))).toBe('O arquivo passa de 5 MB.')
  expect(await refusal('a.xlsx', Buffer.from('não é um zip'))).toBe('Não foi possível ler o arquivo. Confira se ele abre no Excel.')
  expect(await refusal('vazio.csv', Buffer.alloc(0))).toBe('A planilha não tem transações.')
})
