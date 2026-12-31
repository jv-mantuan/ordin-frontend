import { useState } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useElementWidth } from '../../hooks/useElementWidth'
import { CardTitle } from './CardTitle'
import { ChartTooltip } from './ChartTooltip'

export interface DonutSegment {
  label: string
  value: number
  color: string
}

/** Below this the total in the middle gets too small to read. */
const RING_MIN = 184
/** About as tall as a legend of ten categories: larger would only make the card taller. */
const RING_MAX = 300
/** Width a legend line needs for a long name and its value, plus the gap to the ring. */
const LEGEND_ROOM = 304

/** Degrees below which a slice is too thin to hit: a small expense next to the rent is thinner than a pixel. */
const MIN_REACH = 1.5

interface DonutChartProps {
  segments: DonutSegment[]
  /** Short explanation behind the "i" next to the title. */
  info?: string
}

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

function segmentPath(
  cx: number, cy: number,
  outerR: number, innerR: number,
  startAngle: number, endAngle: number,
): string {
  // A full 360° arc starts and ends on the same point, which SVG draws as nothing:
  // stop just short of a full turn so a single category still shows a complete ring.
  if (endAngle - startAngle >= 359.99) endAngle = startAngle + 359.99
  const [ox1, oy1] = polar(cx, cy, outerR, startAngle)
  const [ox2, oy2] = polar(cx, cy, outerR, endAngle)
  const [ix1, iy1] = polar(cx, cy, innerR, startAngle)
  const [ix2, iy2] = polar(cx, cy, innerR, endAngle)
  const large = endAngle - startAngle > 180 ? 1 : 0

  return [
    `M ${ox1} ${oy1}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${ox2} ${oy2}`,
    `L ${ix2} ${iy2}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${ix1} ${iy1}`,
    'Z',
  ].join(' ')
}

/**
 * Where the mouse finds each slice: the slice itself, except for the ones too thin to hit. Those come last
 * (the slices are sorted) and split the end of the ring evenly, with some room from the slice before them.
 * That slice gives less than half of itself, so the middle of every slice wide enough to hit is its own.
 */
function hitAreas(slices: { start: number; end: number }[]): { start: number; end: number }[] {
  const firstThin = slices.findIndex(({ start, end }) => end - start < MIN_REACH)
  if (firstThin < 0) return slices
  const thin = slices.length - firstThin
  const before = slices[firstThin - 1]
  const spare = before ? (before.end - before.start) * 0.4 : 0
  const room = 360 - slices[firstThin].start
  const reach = Math.max(room, Math.min(thin * MIN_REACH, room + spare)) / thin
  const thinStart = 360 - reach * thin
  return slices.map(({ start, end }, i) => {
    if (i >= firstThin) return { start: thinStart + (i - firstThin) * reach, end: thinStart + (i - firstThin + 1) * reach }
    return { start, end: i === firstThin - 1 ? thinStart : end }
  })
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

/** "35,6%"; a share that would round to zero reads "menos de 0,1%". */
function formatShare(share: number): string {
  const format = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(value)
  return share < 0.0005 ? `menos de ${format(0.001)}` : format(share)
}

function formatLegendValue(value: number): string {
  const compact = value >= 1000 ? ({ notation: 'compact', maximumFractionDigits: 1 } as const) : {}
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', ...compact }).format(value)
}

export function DonutChart({ segments, info }: DonutChartProps) {
  const { colors } = useTheme()
  const [chartRef, width] = useElementWidth<HTMLDivElement>()
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null)
  const hovered = hover ? segments[hover.index] : undefined
  const total = segments.reduce((s, d) => s + d.value, 0)
  const cx = 114, cy = 114, outerR = 88, innerR = 58

  const paths = segments.reduce<(DonutSegment & { start: number; end: number })[]>((acc, seg) => {
    const start = acc.length > 0 ? acc[acc.length - 1].end : 0
    const end = start + (seg.value / total) * 360
    return [...acc, { ...seg, start, end }]
  }, [])

  const followMouse = (e: React.PointerEvent<SVGElement>, index: number) => {
    if (e.pointerType !== 'mouse') return
    const box = e.currentTarget.closest('[data-chart]')!.getBoundingClientRect()
    setHover({ index, x: e.clientX - box.left, y: e.clientY - box.top })
  }

  const totalFormatted = formatCurrency(total)
  // Keeps long totals inside the hole of the ring (about 104 units wide).
  const totalSize = Math.min(20, 104 / (totalFormatted.length * 0.56))

  return (
    <div style={{
      position: 'relative',
      background: colors.bgCard,
      border: `1px solid ${colors.cardBorder}`,
      boxShadow: colors.cardShadow,
      borderRadius: radius.lg,
      padding: '20px',
      minWidth: 0,
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{ marginBottom: '20px' }}>
        <CardTitle title="Despesas por Categoria" info={info} />
      </div>

      {/* The legend drops below the ring when both do not fit side by side. cqi = 1% of this wrapper's width. */}
      <div ref={chartRef} data-chart style={{ position: 'relative', containerType: 'inline-size', flex: 1, display: 'grid' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '16px clamp(24px, 5cqi, 48px)' }}>
          <div style={{ flex: `0 1 clamp(${RING_MIN}px, 100cqi - ${LEGEND_ROOM}px, ${RING_MAX}px)` }}>
            <svg viewBox="24 24 180 180" style={{ display: 'block', width: '100%' }}>
              {paths.map((seg, i) => (
                <path
                  data-donut-segment
                  key={i}
                  d={segmentPath(cx, cy, outerR, innerR, seg.start, seg.end)}
                  fill={seg.color}
                  stroke={colors.bgCard}
                  strokeWidth={3}
                />
              ))}
              <text x={cx} y={cy - 12} textAnchor="middle" fontSize="12" fill={colors.textSecondary}>Total</text>
              <text x={cx} y={cy + 20} textAnchor="middle" fontSize={totalSize} fontWeight="700" fill={colors.textPrimary}>
                {totalFormatted}
              </text>
              {hitAreas(paths).map(({ start, end }, i) => (
                <path
                  key={i}
                  d={segmentPath(cx, cy, outerR, innerR, start, end)}
                  fill="transparent"
                  onPointerEnter={(e) => followMouse(e, i)}
                  onPointerMove={(e) => followMouse(e, i)}
                  onPointerLeave={() => setHover(null)}
                />
              ))}
            </svg>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 184px', maxWidth: '420px', minWidth: 0 }}>
            {/* By position: names are not ids. */}
            {segments.map((seg, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <div style={{ width: '11px', height: '11px', borderRadius: '50%', background: seg.color, flexShrink: 0 }} />
                  <span title={seg.label} style={{ fontSize: '13px', color: colors.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{seg.label}</span>
                </div>
                <span style={{ fontSize: '14px', color: colors.textPrimary, fontWeight: 600, flexShrink: 0 }}>
                  {formatLegendValue(seg.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
        {hover && hovered && (
          <ChartTooltip pointer={hover} width={width}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', fontWeight: 600, color: colors.textPrimary }}>
              <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: hovered.color, flexShrink: 0 }} />
              {hovered.label}
            </div>
            <div style={{ color: colors.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
              {formatCurrency(hovered.value)} ({formatShare(hovered.value / total)})
            </div>
          </ChartTooltip>
        )}
      </div>
    </div>
  )
}
