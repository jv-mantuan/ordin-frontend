import type { ReactNode } from 'react'
import type { LineIssue } from '../../lib/importRows'
import type { ImportResult } from '../../types/transactionImport'
import { useTheme } from '../../context/ThemeContext'

/** A file with thousands of bad rows usually has one mistake repeated: the first ones explain it. */
const MAX_ISSUES = 50

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

interface ImportSummaryProps {
  result: ImportResult
  /** Rows refused before reaching the API. */
  errors: LineIssue[]
  /** False: what will happen. True: what happened. */
  done: boolean
}

/** What an import does, one fact per line, with the numbers aligned. */
export function ImportSummary({ result: { imported, newCategories, skipped }, errors, done }: ImportSummaryProps) {
  const { colors } = useTheme()
  const known = skipped.filter((skip) => skip.reason === 'duplicate').length
  const leftOut = new Map<string, number>()
  for (const { reason, message } of skipped) {
    if (reason === 'limit' || reason === 'category_limit') leftOut.set(message, (leftOut.get(message) ?? 0) + 1)
  }
  const issues = [...errors, ...skipped.filter((skip) => skip.reason === 'invalid')].sort((a, b) => a.line - b.line)

  return (
    <div style={{ paddingBottom: '16px', fontSize: '14px', color: colors.textPrimary }}>
      {imported > 0 ? (
        <Fact count={imported} strong>
          {done
            ? plural(imported, 'transação importada', 'transações importadas')
            : plural(imported, 'transação será importada', 'transações serão importadas')}
        </Fact>
      ) : (
        <p style={{ fontWeight: 600, padding: '6px 0' }}>{done ? 'Nada foi importado.' : 'Nada a importar.'}</p>
      )}
      {newCategories.length > 0 && (
        <Fact count={newCategories.length}>
          {plural(newCategories.length, 'categoria nova', 'categorias novas')}: {newCategories.join(', ')}
        </Fact>
      )}
      {known > 0 && (
        <Fact count={known}>
          {done
            ? plural(known, 'já existia e foi ignorada', 'já existiam e foram ignoradas')
            : plural(known, 'já existe e será ignorada', 'já existem e serão ignoradas')}
        </Fact>
      )}
      {[...leftOut].map(([message, count]) => (
        <Fact key={message} count={count}>
          {done ? plural(count, 'ficou de fora', 'ficaram de fora') : plural(count, 'fica de fora', 'ficam de fora')}: {message}
        </Fact>
      ))}
      {issues.length > 0 && (
        <>
          <Fact count={issues.length} color={colors.expense}>{plural(issues.length, 'linha com erro', 'linhas com erro')}</Fact>
          <ul style={{ listStyle: 'none', margin: 0, padding: '0 0 0 52px', fontSize: '13px', lineHeight: 1.7, color: colors.textSecondary }}>
            {issues.slice(0, MAX_ISSUES).map(({ line, message }) => (
              <li key={line}>Linha {line}: {message.replace(/\.$/, '')}</li>
            ))}
            {issues.length > MAX_ISSUES && <li>E mais {issues.length - MAX_ISSUES}.</li>}
          </ul>
        </>
      )}
    </div>
  )
}

function Fact({ count, strong = false, color, children }: { count: number; strong?: boolean; color?: string; children: ReactNode }) {
  return (
    <p style={{ display: 'flex', gap: '12px', padding: '6px 0', lineHeight: 1.5, color, fontWeight: strong ? 600 : 400 }}>
      <span style={{ width: '40px', flexShrink: 0, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{count}</span>{' '}
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{children}</span>
    </p>
  )
}
