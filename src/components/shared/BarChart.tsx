import { useState } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useElementWidth } from '../../hooks/useElementWidth'
import { CardTitle } from './CardTitle'

export interface DayTotals {
  /** "YYYY-MM-DD" */
  day: string
  income: number
  expense: number
}

interface BarChartProps {
  title: string
  /** Short explanation behind the "i" next to the title. */
  info?: string
  /** Oldest first. */
  days: DayTotals[]
}

const AXIS_WIDTH = 72
/** Room a "dd/mm" label needs so it never touches the next one. */
const LABEL_WIDTH = 48
/** Half of a drawn "dd/mm", with some slack: the first and last stay this far from the edges, or they would be cut. */
const LABEL_HALF = 18
/** Space above the bars for the values of the chosen day. */
const TAG_HEIGHT = 22
/** Generous width of one character of an 11px value, to know what fits before drawing it. */
const CHAR_WIDTH = 6.5

/**
 * Income and expense of each day, side by side on one scale. Income is always the left bar, so the pair
 * reads without telling green from red. The days share the width available: no sideways scroll.
 *
 * On touch screens the values sit on top of the bars: all of them while they fit, otherwise those of the
 * day tapped. With a mouse they follow the pointer while it is on a bar.
 */
export function BarChart({ title, info, days }: BarChartProps) {
  const { colors } = useTheme()
  const { isMobile, isTouch } = useBreakpoint()
  const [plotRef, width] = useElementWidth<HTMLDivElement>()
  const [activeDay, setActiveDay] = useState<string | null>(null)
  /** Where the mouse is over the plot; null when the day was tapped. */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  const [tipRef, tipWidth] = useElementWidth<HTMLDivElement>()

  const count = Math.max(1, days.length)
  const values = days.flatMap((d) => [d.income, d.expense])
  const highest = Math.max(0, ...values)
  const step = niceStep(highest / 5)
  const ticks = Array.from({ length: Math.max(1, Math.ceil(highest / step)) + 1 }, (_, n) => n * step)

  // Upright values need 12px per bar. With all of them written, the axis would only repeat them.
  const allValues = isTouch && width / count >= 28
  const axisWidth = allValues ? 0 : AXIS_WIDTH
  const slot = Math.max(0, width - axisWidth) / count
  const gap = slot > 16 ? 2 : 1
  const barWidth = Math.max(0, Math.min(allValues ? 56 : 24, (slot * 0.8 - gap) / 2))
  const longest = Math.max(...values.map((v) => formatCurrency(v).length), 0) * CHAR_WIDTH
  const upright = allValues && longest > barWidth
  const top = !allValues ? TAG_HEIGHT + 4 : upright ? longest + 10 : 20
  const plotHeight = (isMobile ? 226 : 276) - top
  const baseline = top + plotHeight
  // At least 2px: next to a salary, a small expense would vanish.
  const heightOf = (value: number) => (value > 0 ? Math.max(2, (value / ticks[ticks.length - 1]) * plotHeight) : 0)
  const pairWidth = barWidth * 2 + gap
  /** Extra reach on each side of a pair, never into the next day. */
  const reach = Math.max(0, Math.min(4, (slot - pairWidth) / 2))
  const labelEvery = Math.max(1, Math.ceil(LABEL_WIDTH / Math.max(slot, 1)))

  const activeIndex = allValues ? -1 : days.findIndex((d) => d.day === activeDay)
  const active = activeIndex >= 0 ? days[activeIndex] : undefined

  const followMouse = (e: React.PointerEvent<SVGElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    setPointer({ x: e.clientX - box.left, y: e.clientY - box.top })
  }

  const series = [
    { key: 'income', label: 'Receitas', color: colors.chartIncome },
    { key: 'expense', label: 'Despesas', color: colors.chartExpense },
  ] as const

  return (
    <div
      style={{
        position: 'relative',
        background: colors.bgCard,
        border: `1px solid ${colors.cardBorder}`,
        boxShadow: colors.cardShadow,
        borderRadius: radius.lg,
        padding: '20px',
        height: '100%',
        minWidth: 0,
      }}
    >
      <CardTitle title={title} info={info} />

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 14px', margin: '8px 0 12px', fontSize: '13px', color: colors.textSecondary }}>
        {series.map(({ key, label, color }) => (
          <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '2px', background: color, flexShrink: 0 }} />
            {label}
          </span>
        ))}
        {/* The day may have no date below it when there is no room for all of them. */}
        {active && !pointer
          ? <span style={{ marginLeft: 'auto', fontWeight: 600, color: colors.textPrimary }}>{formatDay(active.day)}</span>
          : isTouch && !allValues && <span style={{ marginLeft: 'auto' }}>Toque em um dia</span>}
      </div>

      <div ref={plotRef} style={{ position: 'relative', height: `${baseline + 24}px`, minWidth: 0 }}>
        {width > 0 && (
          <svg
            aria-hidden="true"
            width={width}
            height={baseline + 24}
            style={{ display: 'block' }}
          >
            {!allValues && ticks.map((value) => {
              const y = baseline - (value / ticks[ticks.length - 1]) * plotHeight
              return (
                <g key={value}>
                  <line x1={axisWidth} y1={y} x2={width} y2={y} stroke={colors.border} strokeWidth={1} />
                  <text x={axisWidth - 8} y={y + 4} textAnchor="end" fontSize="11" fill={colors.textSecondary}>
                    {formatTick(value)}
                  </text>
                </g>
              )
            })}

            {days.map((d, i) => {
              const left = axisWidth + slot * i
              const center = left + slot / 2
              const hitHeight = Math.max(24, heightOf(Math.max(d.income, d.expense)))
              return (
                <g key={d.day} data-day={d.day} onPointerUp={(e) => { if (e.pointerType !== 'mouse') { setPointer(null); setActiveDay(d.day) } }}>
                  {/* Marks the day tapped, when its thin bars are lost among many. */}
                  {i === activeIndex && !pointer && <rect x={center - pairWidth / 2 - reach} y={top} width={pairWidth + reach * 2} height={plotHeight} rx={3} fill={colors.textPrimary} opacity={0.08} />}
                  {series.map(({ key, color }, n) => {
                    const x = n === 0 ? center - gap / 2 - barWidth : center + gap / 2
                    const labelX = x + barWidth / 2
                    const labelY = baseline - heightOf(d[key]) - 6
                    return (
                      <g key={key}>
                        <path data-bar={key} d={barPath(x, baseline, barWidth, heightOf(d[key]))} fill={color} />
                        {allValues && d[key] > 0 && (
                          <text
                            data-value={key}
                            x={labelX} y={labelY} fontSize="11" fontWeight="600" fill={colors.textPrimary}
                            {...(upright
                              ? { transform: `rotate(-90 ${labelX} ${labelY})`, dominantBaseline: 'central' }
                              : { textAnchor: 'middle' })}
                          >
                            {formatCurrency(d[key])}
                          </text>
                        )}
                      </g>
                    )
                  })}
                  {i % labelEvery === 0 && (
                    <text x={Math.max(LABEL_HALF, Math.min(center, width - LABEL_HALF))} y={baseline + 18} textAnchor="middle" fontSize="11" fill={colors.textSecondary}>
                      {formatDay(d.day)}
                    </text>
                  )}
                  {/* A finger needs the whole column; a mouse has to be on the bars. */}
                  <rect
                    x={left} y={0} width={slot} height={baseline + 24} fill="transparent"
                  />
                  {/* One area over both bars, as tall as the taller; at least 24px, or tiny bars could not be reached. */}
                  <rect
                    data-hit={d.day}
                    x={center - pairWidth / 2 - reach} y={baseline - hitHeight}
                    width={pairWidth + reach * 2} height={hitHeight} fill="transparent"
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setActiveDay(d.day); followMouse(e) } }}
                    onPointerMove={(e) => { if (e.pointerType === 'mouse') followMouse(e) }}
                    onPointerLeave={(e) => { if (e.pointerType === 'mouse') { setActiveDay(null); setPointer(null) } }}
                  />
                </g>
              )
            })}

            {/* Last, so it is drawn over the neighboring bars. */}
            {active && !pointer && (
              <DayValues
                values={series.filter(({ key }) => active[key] > 0).map(({ key, color }) => ({ key, color, text: formatCurrency(active[key]), y: baseline - heightOf(active[key]) }))}
                center={axisWidth + slot * (activeIndex + 0.5)}
                min={axisWidth}
                max={width}
              />
            )}
          </svg>
        )}
        {active && pointer && (
          <div
            ref={tipRef}
            data-tooltip
            style={{
              position: 'absolute',
              // To the right of the pointer; to the left only when it would leave the chart.
              left: pointer.x + 14 + tipWidth + 2 <= width ? pointer.x + 14 : Math.max(0, pointer.x - 14 - tipWidth - 2),
              top: Math.min(Math.max(0, pointer.y - 36), baseline - 72),
              pointerEvents: 'none',
              background: colors.floatBg,
              border: `1px solid ${colors.border}`,
              boxShadow: colors.cardShadow,
              borderRadius: radius.md,
              padding: '8px 12px',
              fontSize: '13px',
              whiteSpace: 'nowrap',
            }}
          >
            <div style={{ fontWeight: 600, color: colors.textPrimary, marginBottom: '2px' }}>{formatDay(active.day)}</div>
            {series.map(({ key, label, color }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: colors.textSecondary }}>
                <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '2px', background: color }} />
                {label}
                <span style={{ marginLeft: 'auto', paddingLeft: '12px', fontWeight: 600, color: colors.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(active[key])}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <table className="visually-hidden">
        <caption>{title}</caption>
        <thead><tr><th>Dia</th><th>Receitas</th><th>Despesas</th></tr></thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}><th scope="row">{formatDay(d.day)}</th><td>{formatCurrency(d.income)}</td><td>{formatCurrency(d.expense)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface DayValuesProps {
  values: { key: string; color: string; text: string; y: number }[]
  center: number
  min: number
  max: number
}

/** The values of one day, each above its bar: income to the left of the center, expense to the right. */
function DayValues({ values, center, min, max }: DayValuesProps) {
  const { colors } = useTheme()
  const widths = values.map((v) => v.text.length * CHAR_WIDTH + 14)
  const total = widths.reduce((sum, w) => sum + w, 0) + 2 * (values.length - 1)
  // Near the edges the pair slides inwards instead of being cut.
  const ideal = values.length === 2 ? center - widths[0] - 1 : center - total / 2
  const start = Math.max(min, Math.min(ideal, max - total))
  // At different heights they cannot touch, so each one stays right above its own bar.
  const apart = values.length === 2 && Math.abs(values[0].y - values[1].y) >= TAG_HEIGHT
  return (
    <g pointerEvents="none">
      {values.map((v, i) => {
        const x = apart
          ? Math.max(min, Math.min(center - widths[i] / 2, max - widths[i]))
          : start + (i === 0 ? 0 : widths[0] + 2)
        const y = v.y - TAG_HEIGHT - 2
        return (
          <g key={v.key} data-value={v.key}>
            <rect x={x} y={y} width={widths[i]} height={TAG_HEIGHT - 2} rx={5} fill={colors.floatBg} stroke={v.color} />
            <text x={x + widths[i] / 2} y={y + 14} textAnchor="middle" fontSize="11" fontWeight="600" fill={colors.textPrimary}>{v.text}</text>
          </g>
        )
      })}
    </g>
  )
}

/** A bar standing on the baseline, rounded only at the top. */
function barPath(x: number, baseline: number, width: number, height: number): string {
  if (height <= 0 || width <= 0) return ''
  const r = Math.min(4, width / 2, height)
  return `M ${x} ${baseline} V ${baseline - height + r} Q ${x} ${baseline - height} ${x + r} ${baseline - height} H ${x + width - r} Q ${x + width} ${baseline - height} ${x + width} ${baseline - height + r} V ${baseline} Z`
}

/** Rounds up to 1, 2, 2.5 or 5 times a power of ten, so the axis reads 0, 10, 20… */
function niceStep(raw: number): number {
  if (raw <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((n) => n * power >= raw) ?? 10) * power
}

const formatDay = (day: string) => day.split('-').slice(1).reverse().join('/')

/** "R$ 50 mil", "R$ 200", "R$ 0,50" */
const formatTick = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    ...(value >= 1000
      ? { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 2 }
      : { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }),
  }).format(value)

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
