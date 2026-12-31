import type { TransactionWithCategoryNameDto } from '../../types/transaction'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useElementWidth } from '../../hooks/useElementWidth'
import { EditDeleteActions } from './EditDeleteActions'

interface TransactionTableProps {
  transactions: TransactionWithCategoryNameDto[]
  isLoading?: boolean
  emptyTitle?: string
  onEdit?: (transaction: TransactionWithCategoryNameDto) => void
  onDelete?: (id: string) => void
}

/** Below this the columns do not fit and each transaction becomes a two-line item. */
const TABLE_MIN_WIDTH = 820

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}
function formatDate(dateValue: string | Date) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(dateValue))
}

export function TransactionTable({ transactions, isLoading, emptyTitle = 'Nenhuma transação neste período', onEdit, onDelete }: TransactionTableProps) {
  const { colors } = useTheme()
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const hasActions = !!(onEdit || onDelete)

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px' }}>
        {[1, 2, 3].map((n) => (
          <div key={n} style={{ height: '52px', background: colors.bgCardElevated, borderRadius: radius.sm, opacity: 0.5 }} />
        ))}
      </div>
    )
  }

  if (transactions.length === 0) {
    return (
      <div style={{ padding: '48px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: colors.bgCardElevated, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textSecondary }}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
        </div>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 600, color: colors.textPrimary, marginBottom: '6px' }}>{emptyTitle}</div>
          <div style={{ fontSize: '13px', color: colors.textSecondary, maxWidth: '280px', margin: '0 auto', lineHeight: 1.5 }}>
            Para lançar uma, use o botão <b>+ Nova transação</b>.
          </div>
        </div>
      </div>
    )
  }

  const actions = (tx: TransactionWithCategoryNameDto) => (
    <EditDeleteActions
      name={tx.name}
      onEdit={onEdit && (() => onEdit(tx))}
      onDelete={onDelete && (() => { if (tx.id) onDelete(tx.id) })}
    />
  )
  const amount = (tx: TransactionWithCategoryNameDto) => `${tx.type === 1 ? '- ' : '+ '}${formatCurrency(tx.amount)}`
  const tone = (tx: TransactionWithCategoryNameDto) => (tx.type === 0 ? colors.income : colors.expense)
  const pill: React.CSSProperties = {
    display: 'inline-block', maxWidth: '100%', padding: '2px 9px', borderRadius: radius.full, fontSize: '12px',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'middle',
  }
  const category = (tx: TransactionWithCategoryNameDto) => (
    <span title={tx.categoryName ?? undefined} style={{ ...pill, background: colors.bgCardElevated, border: `1px solid ${colors.border}`, color: colors.textSecondary }}>
      {tx.categoryName ?? '—'}
    </span>
  )
  const type = (tx: TransactionWithCategoryNameDto) => (
    <span style={{ ...pill, color: tone(tx), background: tx.type === 0 ? colors.incomeSubtle : colors.expenseSubtle, fontWeight: 500 }}>
      {tx.type === 0 ? 'Receita' : 'Despesa'}
    </span>
  )

  /* ── Narrow: name and amount on the first line, details and actions on the second ── */
  if (width < TABLE_MIN_WIDTH) {
    return (
      <div ref={ref}>
        {transactions.map((tx, i) => (
          <div key={tx.id ?? i} style={{ padding: hasActions ? '12px 6px 4px 16px' : '12px 16px', borderTop: i > 0 ? `1px solid ${colors.border}` : 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingRight: hasActions ? '10px' : 0 }}>
              <div style={{ minWidth: 0, fontSize: '14px', fontWeight: 500, color: colors.textPrimary, overflowWrap: 'anywhere' }}>{tx.name}</div>
              <div style={{ flexShrink: 0, fontSize: '14px', fontWeight: 600, color: tone(tx), fontVariantNumeric: 'tabular-nums' }}>{amount(tx)}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: hasActions ? 0 : '6px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 8px', minWidth: 0 }}>
                {category(tx)}
                {type(tx)}
                <span style={{ fontSize: '12px', color: colors.textSecondary }}>{formatDate(tx.date)}</span>
              </div>
              {hasActions && actions(tx)}
            </div>
          </div>
        ))}
      </div>
    )
  }

  /* ── Table ── */
  const cell: React.CSSProperties = {
    padding: hasActions ? '8px 16px' : '12px 16px',
    fontSize: '14px',
    color: colors.textSecondary,
    borderBottom: `1px solid ${colors.border}`,
    whiteSpace: 'nowrap',
  }
  const head: React.CSSProperties = { ...cell, padding: '12px 16px', fontWeight: 500, fontSize: '12px', textAlign: 'left' }

  return (
    <div ref={ref}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={head}>Categoria</th>
            <th style={head}>Descrição</th>
            <th style={head}>Tipo</th>
            <th style={head}>Data</th>
            <th style={{ ...head, textAlign: 'right' }}>Valor</th>
            {hasActions && <th style={head}><span className="visually-hidden">Ações</span></th>}
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx, i) => (
            <tr key={tx.id ?? i}>
              <td style={{ ...cell, maxWidth: '210px' }}>{category(tx)}</td>
              {/* Takes the leftover width and wraps, so the amount and the actions always fit. */}
              <td style={{ ...cell, width: '100%', minWidth: '160px', whiteSpace: 'normal', overflowWrap: 'anywhere', color: colors.textPrimary, fontWeight: 500 }}>{tx.name}</td>
              <td style={cell}>{type(tx)}</td>
              <td style={cell}>{formatDate(tx.date)}</td>
              <td style={{ ...cell, textAlign: 'right', color: tone(tx), fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{amount(tx)}</td>
              {hasActions && <td style={{ ...cell, paddingLeft: 0 }}>{actions(tx)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
