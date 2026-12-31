import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { CardTitle } from './CardTitle'

export interface DonutSegment {
  label: string
  value: number
  color: string
}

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

function formatLegendValue(value: number): string {
  const compact = value >= 1000 ? ({ notation: 'compact', maximumFractionDigits: 1 } as const) : {}
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', ...compact }).format(value)
}

export function DonutChart({ segments, info }: DonutChartProps) {
  const { colors } = useTheme()
  const total = segments.reduce((s, d) => s + d.value, 0)
  const cx = 114, cy = 114, outerR = 88, innerR = 58

  const paths = segments.reduce<(DonutSegment & { start: number; end: number })[]>((acc, seg) => {
    const start = acc.length > 0 ? acc[acc.length - 1].end : 0
    const end = start + (seg.value / total) * 360
    return [...acc, { ...seg, start, end }]
  }, [])

  const totalFormatted = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)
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

        {/* The legend drops below the ring when both do not fit side by side. */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '16px 24px', flex: 1 }}>
          <div style={{ flex: '0 1 184px' }}>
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
              <text x={cx} y={cy - 12} textAnchor="middle" fontSize="14" fill={colors.textSecondary}>Total</text>
              <text x={cx} y={cy + 20} textAnchor="middle" fontSize={totalSize} fontWeight="700" fill={colors.textPrimary}>
                {totalFormatted}
              </text>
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
    </div>
  )
}
