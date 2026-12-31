import { radius, spacing } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { InfoTip } from './InfoTip'

interface StatCardProps {
  label: string
  value: string
  accent?: boolean
  sub?: React.ReactNode
  /**
   * Plain-language explanation shown in a tooltip next to the label. The parent of the cards needs
   * position: relative: the tooltip uses the whole line, because one card may be too narrow.
   */
  info?: string
  /** Custom icon; `null` hides the icon box; omitted keeps the up/down arrow. */
  icon?: React.ReactNode | null
  /** Largest font size of the value in px (default 36); it shrinks with the card. */
  valueSize?: number
  /** Tighter card, for two per line on phones. */
  compact?: boolean
  /** Characters the value must have room for. Pass the longest value of the line, so its cards use one size. */
  fitChars?: number
  /** Label on the left and value on the right, for a card that takes a whole line. */
  inline?: boolean
}

export function StatCard({ label, value, accent, sub, info, icon, valueSize = 36, compact, inline, fitChars = 15 }: StatCardProps) {
  const { colors, isDark } = useTheme()
  const showIcon = icon !== null
  // 11.5cqi fits "R$ 1.234.567,89" (15 characters); shorter values can be larger.
  const fit = (11.5 * 15) / Math.max(fitChars, value.length, 7)
  const iconBox = compact ? '24px' : '32px'

  return (
    <div style={{
      background: accent
        ? isDark
          ? `linear-gradient(145deg, rgba(36, 74, 50, 0.72) 0%, rgba(15, 35, 24, 0.5) 100%)`
          : `linear-gradient(145deg, rgba(216, 237, 223, 0.8) 0%, rgba(194, 224, 204, 0.6) 100%)`
        : colors.bgCard,
      border: `1px solid ${accent ? 'rgba(90,171,114,0.2)' : colors.cardBorder}`,
      boxShadow: colors.cardShadow,
      borderRadius: radius.lg,
      padding: compact ? '14px' : '20px',
      minWidth: 0,
      ...(inline && { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: `0 ${spacing.md}` }),
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm, minHeight: iconBox, marginBottom: inline ? 0 : compact ? spacing.sm : spacing.md }}>
        {showIcon && (
          <div style={{
            width: iconBox, height: iconBox, borderRadius: radius.sm, flexShrink: 0,
            background: accent ? 'rgba(90,171,114,0.2)' : colors.bgCardElevated,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {icon ?? (accent ? <ArrowUpIcon /> : <ArrowDownIcon />)}
          </div>
        )}
        <span style={{ fontSize: compact ? '14px' : '16px', color: colors.textSecondary, fontWeight: 600, minWidth: 0 }}>{label}</span>
        {info && <InfoTip label={label} text={info} />}
      </div>
      {/* cqi = 1% of this wrapper's width: a long amount shrinks instead of breaking in two lines. */}
      <div style={{ containerType: 'inline-size', ...(inline && { flex: 1, minWidth: 0, textAlign: 'right' }) }}>
      <div style={{
        fontSize: `clamp(11px, ${fit.toFixed(1)}cqi, ${valueSize}px)`, fontWeight: 700, color: colors.textPrimary,
        letterSpacing: '-0.03em', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums',
        overflowWrap: 'anywhere',
      }}>
        {value}
      </div>
      </div>
      {sub && <div style={{ marginTop: spacing.md, flexBasis: '100%' }}>{sub}</div>}
    </div>
  )
}

function ArrowUpIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M6 9.5V2.5M6 2.5L3 5.5M6 2.5l3 3" stroke="#5aab72" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}
function ArrowDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M6 2.5v7M6 9.5L3 6.5M6 9.5l3-3" stroke="#e05c5c" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}
