import type { ReactNode } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useElementWidth } from '../../hooks/useElementWidth'

interface ChartTooltipProps {
  /** Where the mouse is, measured from the chart's positioned container. */
  pointer: { x: number; y: number }
  /** Width of that container: the box never leaves it. */
  width: number
  /** Lowest place for the top of the box. */
  maxTop?: number
  children: ReactNode
}

/** The box that follows the mouse over a chart. */
export function ChartTooltip({ pointer, width, maxTop = Infinity, children }: ChartTooltipProps) {
  const { colors } = useTheme()
  const [ref, contentWidth] = useElementWidth<HTMLDivElement>()
  // The measured width leaves out the 1px borders.
  const ownWidth = contentWidth + 2
  return (
    <div
      ref={ref}
      data-tooltip
      style={{
        position: 'absolute',
        // To the right of the pointer; to the left only when it would leave the chart.
        left: pointer.x + 14 + ownWidth <= width ? pointer.x + 14 : Math.max(0, pointer.x - 14 - ownWidth),
        top: Math.min(Math.max(0, pointer.y - 36), maxTop),
        width: 'max-content',
        maxWidth: `min(260px, ${width}px)`,
        overflowWrap: 'anywhere',
        pointerEvents: 'none',
        background: colors.floatBg,
        border: `1px solid ${colors.border}`,
        boxShadow: colors.cardShadow,
        borderRadius: radius.md,
        padding: '8px 12px',
        fontSize: '13px',
      }}
    >
      {children}
    </div>
  )
}
