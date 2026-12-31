import type { ImportRow } from '../lib/importRows'

export interface ImportRequest {
  /** Only tells what would happen; nothing is saved. */
  dryRun: boolean
  rows: ImportRow[]
}

export interface ImportSkip {
  /** Row number in the spreadsheet. */
  line: number
  reason: 'duplicate' | 'limit' | 'category_limit' | 'invalid'
  /** In Portuguese, ready to show. */
  message: string
}

export interface ImportResult {
  imported: number
  newCategories: string[]
  skipped: ImportSkip[]
}
