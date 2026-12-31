import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRecentTransactions, useTransactionsSummary } from '../../hooks/useTransactions'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useElementWidth } from '../../hooks/useElementWidth'
import { Button } from '../../components/shared/Button'
import { IconButton } from '../../components/shared/IconButton'
import { Page } from '../../components/shared/Page'
import { SplitBar } from '../../components/shared/SplitBar'
import { StatCard } from '../../components/shared/StatCard'
import { BarChart, type DayTotals } from '../../components/shared/BarChart'
import { DonutChart, type DonutSegment } from '../../components/shared/DonutChart'
import { TransactionTable } from '../../components/shared/TransactionTable'
import { radius, spacing } from '../../theme'
import { useTheme } from '../../context/ThemeContext'

const SEGMENT_COLORS = ['#5aab72', '#2f6b47', '#8fd39d', '#1f4730', '#6fbf83', '#b4e6bf']

/** Short explanations behind each "i". Keep in sync with the summary computed by the API. */
const INFO = {
  income: 'Soma de tudo que entrou neste mês.',
  expense: 'Soma de tudo que saiu neste mês.',
  balance: 'Receitas menos despesas do mês. Não acumula meses anteriores.',
  byDay: 'Quanto entrou e saiu em cada dia com lançamento.',
  byCategory: 'Como as despesas do mês se dividem entre as categorias.',
}

/** Below this content width the three totals no longer fit side by side. */
const THREE_CARDS_WIDTH = 580

/** "novembro de 2026" → "Novembro de 2026" (only the first letter, unlike CSS capitalize). */
function monthTitle(date: Date) {
  const text = date.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

/** The question behind the balance: how much of what came in is already spent. */
function SpentShare({ income, expense }: { income: number; expense: number }) {
  const { colors } = useTheme()
  const over = expense > income
  // Rounded down, so it only reads 100% when everything was spent. In whole cents: 29 / 100 * 100 is 28.99…
  const share = Math.floor((Math.round(expense * 100) * 100) / Math.round(income * 100))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <SplitBar whole={income} parts={[{ value: expense, color: colors.expense }, { value: income - expense, color: colors.pendingFill }]} />
      <span style={{ fontSize: '13px', color: colors.textSecondary }}>
        {over ? 'Despesas acima das receitas' : `${share}% das receitas gastas`}
      </span>
    </div>
  )
}

function ChartNote({ title, text }: { title: string; text: string }) {
  const { colors } = useTheme()
  return (
    <div style={{ background: colors.bgCard, border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow, borderRadius: radius.lg, padding: '16px 20px' }}>
      <h2 style={{ fontSize: '16px', fontWeight: 600, color: colors.textPrimary }}>{title}</h2>
      <p style={{ fontSize: '13px', color: colors.textSecondary, marginTop: '4px' }}>{text}</p>
    </div>
  )
}

export function DashboardPage() {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const navigate = useNavigate()

  const [currentDate, setCurrentDate] = useState(() => new Date())
  const handlePrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))

  // Every number is computed by the API for the whole month (independent of any list page).
  const summary = useTransactionsSummary(currentDate)
  const recentQuery = useRecentTransactions(currentDate, 5)
  const recent = recentQuery.data ?? []
  // Only when there is nothing to show: a failed background refresh keeps the last loaded numbers.
  const summaryFailed = summary.isError && !summary.data
  const recentFailed = recentQuery.isError && !recentQuery.data
  const retrying = summary.isFetching || recentQuery.isFetching
  const retry = () => {
    if (summaryFailed) void summary.refetch()
    if (recentFailed) void recentQuery.refetch()
  }
  /** "—" until the summary loads: R$ 0,00 would read as a real total. */
  const money = (value: number) => (summary.data ? formatCurrency(value) : '—')

  const { totalIncome, totalExpense, balance, donutSegments, days } = useMemo(() => {
    const s = summary.data
    const byDay = new Map<string, DayTotals>()
    const dayOf = (day: string) => byDay.get(day) ?? byDay.set(day, { day, income: 0, expense: 0 }).get(day)!
    for (const { day, total } of s?.incomeByDay ?? []) dayOf(day).income = total
    for (const { day, total } of s?.expenseByDay ?? []) dayOf(day).expense = total
    const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
    const donutSegments: DonutSegment[] = (s?.expenseByCategory ?? []).map(({ categoryName, total }, i) => ({
      label: categoryName,
      value: total,
      color: SEGMENT_COLORS[i % SEGMENT_COLORS.length],
    }))
    return {
      totalIncome: s?.income ?? 0,
      totalExpense: s?.expense ?? 0,
      balance: s?.balance ?? 0,
      donutSegments,
      days,
    }
  }, [summary.data])

  const [contentRef, contentWidth] = useElementWidth<HTMLDivElement>()
  // Three cards do not fit in one line: income and expense share it, and the balance closes the sum below.
  const compact = contentWidth > 0 && contentWidth < THREE_CARDS_WIDTH
  const monthName = currentDate.toLocaleString('pt-BR', { month: 'long' })
  const valueSize = compact ? 22 : isMobile ? 28 : 36
  // On phones the values grow or shrink together, by the longest of the two that share a line.
  const longest = Math.max(money(totalIncome).length, money(totalExpense).length)
  // From tens of millions on, half a phone is too narrow to read the amount in one line.
  const oneColumn = compact && longest > 16
  const fitChars = compact ? longest : undefined
  const cardGap = isMobile ? '14px' : '20px'

  return (
    <Page title="Dashboard" actions={<Button variant="primary" onClick={() => navigate('/transacoes')}>+ Nova transação</Button>}>
        {/* On phones the month takes the width of the cards, with the arrows at the edges. */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'center', gap: '12px',
          marginBottom: isMobile ? '14px' : '24px',
          ...(isMobile && { background: colors.bgCard, border: `1px solid ${colors.cardBorder}`, borderRadius: radius.md }),
        }}>
          <IconButton label="Mês anterior" bordered={!isMobile} onClick={handlePrevMonth} style={{ borderRadius: isMobile ? radius.md : radius.full }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </IconButton>
          {/* Fixed min width so the arrows barely move between months; never wraps. */}
          <div aria-live="polite" style={{ fontSize: isMobile ? '16px' : '18px', fontWeight: 600, color: colors.textPrimary, minWidth: isMobile ? 0 : '190px', whiteSpace: 'nowrap', textAlign: 'center', letterSpacing: '-0.01em' }}>
            {monthTitle(currentDate)}
          </div>
          <IconButton label="Próximo mês" bordered={!isMobile} onClick={handleNextMonth} style={{ borderRadius: isMobile ? radius.md : radius.full }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </IconButton>
        </div>

        <div key={currentDate.toISOString()} className="animate-fade">
          {(summaryFailed || recentFailed) && (
            <div
              role="alert"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.md,
                background: colors.expenseSubtle,
                border: `1px solid ${colors.expense}`,
                borderRadius: radius.md,
                padding: '10px 16px',
                marginBottom: isMobile ? '14px' : '22px',
                fontSize: '14px',
                color: colors.textPrimary,
              }}
            >
              <span>
                {summaryFailed
                  ? 'Não foi possível carregar o resumo do mês. Verifique sua conexão.'
                  : 'Não foi possível carregar as últimas transações. Verifique sua conexão.'}
              </span>
              <Button onClick={retry} busy={retrying}>{retrying ? 'Carregando…' : 'Tentar de novo'}</Button>
            </div>
          )}
          <div ref={contentRef} style={{ display: 'flex', flexDirection: 'column', gap: cardGap }}>
            <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${oneColumn ? 1 : compact ? 2 : 3}, minmax(0, 1fr))`, gap: compact ? '10px' : cardGap }}>
              <StatCard label="Receitas" info={INFO.income} value={money(totalIncome)} accent valueSize={valueSize} compact={compact} fitChars={fitChars} />
              <StatCard label="Despesas" info={INFO.expense} value={money(totalExpense)} valueSize={valueSize} compact={compact} fitChars={fitChars} />
              <div style={{ gridColumn: compact ? '1 / -1' : undefined, display: 'grid', minWidth: 0 }}>
                <StatCard
                  label="Saldo" info={INFO.balance} value={money(balance)} icon={null} valueSize={compact ? 28 : valueSize} compact={compact} inline={compact}
                  sub={totalIncome > 0 && <SpentShare income={totalIncome} expense={totalExpense} />}
                />
              </div>
            </div>

            {/* A chart with nothing to draw is replaced by a short card that says why. */}
            {summary.data && days.length === 0 && (
              <ChartNote title={`Sem lançamentos em ${monthName}`} text="Os gráficos aparecem quando você lançar a primeira transação do mês." />
            )}
            {days.length > 0 && (
              // Side by side while each chart keeps a readable width; stacked otherwise. Same height in a row.
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: cardGap }}>
                <div style={{ flex: '1.4 1 min(100%, 440px)', minWidth: 0 }}>
                  <BarChart title="Receitas e despesas por dia" info={INFO.byDay} days={days} />
                </div>
                <div style={{ flex: '1 1 min(100%, 380px)', minWidth: 0 }}>
                  {donutSegments.length > 0
                    ? <DonutChart segments={donutSegments} info={INFO.byCategory} />
                    : <ChartNote title={`Sem despesas em ${monthName}`} text="O gráfico por categoria aparece quando você lançar a primeira despesa do mês." />}
                </div>
              </div>
            )}

            {/* Recent transactions */}
            {!recentFailed && <div style={{
              background: colors.bgCard,
              border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow,
              borderRadius: radius.lg,
              overflow: 'hidden',
            }}>
              <h2 style={{ padding: '16px', borderBottom: `1px solid ${colors.border}`, fontSize: '16px', fontWeight: 600, color: colors.textPrimary }}>
                Últimas Transações
              </h2>
              <TransactionTable transactions={recent} isLoading={recentQuery.isLoading} />
            </div>}
          </div>
        </div>
    </Page>
  )
}
