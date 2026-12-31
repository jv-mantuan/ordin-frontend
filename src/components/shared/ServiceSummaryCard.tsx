import type { ReactNode } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { formatBRL } from '../../lib/money'
import { SERVICE_METRIC_INFO, type ServiceMetrics } from '../../lib/serviceMetrics'
import { InfoTip } from './InfoTip'
import { SplitBar } from './SplitBar'

interface ServiceSummaryCardProps {
  /** null while loading or after an error: every value shows "—" and the bars stay empty. */
  metrics: ServiceMetrics | null
}

/**
 * The five service metrics as a statement: the total on top, then where it stands (received or still to
 * receive) and where it goes (expenses or net). Names on the left, amounts lined up on the right.
 */
export function ServiceSummaryCard({ metrics }: ServiceSummaryCardProps) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const money = (v: number | undefined) => (v === undefined ? '—' : formatBRL(v))

  const total = metrics?.total ?? 0
  const received = metrics ? Math.max(metrics.total - metrics.receivable, 0) : undefined

  return (
    <section
      aria-label="Resumo dos serviços"
      style={{
        position: 'relative',
        background: colors.bgCard,
        border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow,
        borderRadius: radius.lg,
        padding: isMobile ? '16px' : '20px',
        marginBottom: '24px',
      }}
    >
      <Label metric="total" />
      <div style={{
        fontSize: isMobile ? '30px' : '36px', fontWeight: 700, color: colors.textPrimary,
        letterSpacing: '-0.03em', lineHeight: 1.1, marginTop: '4px', fontVariantNumeric: 'tabular-nums',
      }}>
        {money(metrics?.total)}
      </div>
      {/* Not part of the bars below: it counts concluded services, paid or not. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', marginTop: '6px' }}>
        <Label metric="consolidated" />
        <Amount>{money(metrics?.consolidated)}</Amount>
      </div>

      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
        gap: isMobile ? '16px' : '20px 40px', marginTop: '16px', paddingTop: '16px', borderTop: `1px solid ${colors.border}`,
      }}>
        <div>
          <GroupTitle>Recebimento</GroupTitle>
          <SplitBar whole={total} parts={[{ value: received ?? 0, color: colors.income }, { value: metrics?.receivable ?? 0, color: colors.pendingFill }]} />
          <Row swatch={colors.income} text="Recebido" value={money(received)} />
          <Row swatch={colors.pendingFill} metric="receivable" value={money(metrics?.receivable)} />
        </div>
        <div>
          <GroupTitle>Para onde vai</GroupTitle>
          <SplitBar whole={total} parts={[{ value: metrics?.expenses ?? 0, color: colors.expense }, { value: metrics?.netForecast ?? 0, color: colors.pendingFill }]} />
          <Row swatch={colors.expense} metric="expenses" value={money(metrics?.expenses)} />
          <Row swatch={colors.pendingFill} metric="netForecast" value={money(metrics?.netForecast)} strong />
        </div>
      </div>
    </section>
  )
}

function GroupTitle({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  return <h2 style={{ fontSize: '14px', fontWeight: 600, color: colors.textPrimary, marginBottom: '8px' }}>{children}</h2>
}

function Label({ metric, text }: { metric?: keyof ServiceMetrics; text?: string }) {
  const { colors } = useTheme()
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: colors.textSecondary }}>
      {metric ? SERVICE_METRIC_INFO[metric].label : text}
      {metric && <InfoTip label={SERVICE_METRIC_INFO[metric].label} text={SERVICE_METRIC_INFO[metric].info} />}
    </span>
  )
}

function Amount({ children, strong }: { children: string; strong?: boolean }) {
  const { colors } = useTheme()
  return (
    <span style={{ fontSize: strong ? '16px' : '14px', fontWeight: strong ? 700 : 600, color: colors.textPrimary, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      {children}
    </span>
  )
}

function Row({ swatch, value, strong, ...label }: { swatch: string; value: string; strong?: boolean; metric?: keyof ServiceMetrics; text?: string }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', minHeight: '36px' }}>
      <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '2px', background: swatch, flexShrink: 0 }} />
      <Label {...label} />
      {/* A very large amount drops to its own line, still on the right. */}
      <span style={{ marginLeft: 'auto' }}><Amount strong={strong}>{value}</Amount></span>
    </div>
  )
}
