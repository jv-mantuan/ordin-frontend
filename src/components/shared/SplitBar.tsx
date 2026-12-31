import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'

interface SplitBarProps {
  /** The amount that fills the whole bar. */
  whole: number
  parts: { value: number; color: string }[]
}

/** How an amount splits into parts. Decorative: always say the same in text next to it. */
export function SplitBar({ whole, parts }: SplitBarProps) {
  const { colors } = useTheme()
  const share = (value: number) => (whole > 0 ? Math.min(100, Math.max(0, (value / whole) * 100)) : 0)
  return (
    <div
      aria-hidden="true"
      style={{ display: 'flex', gap: '2px', height: '8px', borderRadius: radius.full, background: colors.bgCardElevated, overflow: 'hidden' }}
    >
      {parts.filter((p) => share(p.value) > 0).map((p) => (
        <div key={p.color} style={{ width: `${share(p.value)}%`, background: p.color }} />
      ))}
    </div>
  )
}
