import { SpreadsheetError, type Cell } from './importRows'

const MAX_BYTES = 5 * 1024 * 1024

/**
 * The cells of the first sheet; index 0 is row 1. The libraries are only downloaded here, when a file is chosen.
 */
export async function readSpreadsheet(file: File): Promise<Cell[][]> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension !== 'xlsx' && extension !== 'csv') throw new SpreadsheetError('Use um arquivo .xlsx ou .csv.')
  if (file.size > MAX_BYTES) throw new SpreadsheetError('O arquivo passa de 5 MB.')
  return extension === 'csv' ? readCsv(file) : readXlsx(file)
}

async function readXlsx(file: File): Promise<Cell[][]> {
  const { readSheet } = await import('read-excel-file/browser')
  try {
    return await readSheet(file)
  } catch {
    throw new SpreadsheetError('Não foi possível ler o arquivo. Confira se ele abre no Excel.')
  }
}

async function readCsv(file: File): Promise<Cell[][]> {
  const { default: Papa } = await import('papaparse')
  // One kind of line ending: Papa Parse picks one for the whole file, and rows ending in another would be merged.
  const text = decode(await file.arrayBuffer()).replace(/\r\n?/g, '\n')
  // From the header alone: commas in prices and descriptions would mislead a guess over the whole file.
  const titles = (delimiter: string) => Papa.parse<string[]>(text, { delimiter, preview: 1 }).data[0]?.length ?? 0
  const delimiter = titles(',') > titles(';') ? ',' : ';'
  const { data, errors } = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false })
  // The rows after a misplaced quote end up inside its cell: they would be left out without a word.
  const misplaced = errors.find((error) => error.type === 'Quotes')
  if (misplaced) {
    throw new SpreadsheetError(`Há aspas fora do lugar na linha ${(misplaced.row ?? 0) + 1}. Corrija a linha e escolha o arquivo de novo.`)
  }
  return data
}

/** Excel in Portuguese saves "CSV" as Windows-1252, which is almost never valid UTF-8. */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
