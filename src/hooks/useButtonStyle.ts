import type { CSSProperties } from 'react'
import { useTheme } from '../context/ThemeContext'
import { radius } from '../theme'

export type ButtonVariant = 'primary' | 'secondary' | 'danger'

/** Look of `Button`, for the links that must match it. Pair with the "ui-btn" class. */
export function useButtonStyle(variant: ButtonVariant = 'secondary'): CSSProperties {
  const { colors } = useTheme()
  const look = {
    primary: { background: colors.primaryButtonBg, color: colors.primaryButtonText, border: colors.primaryButtonBorder },
    secondary: { background: colors.bgCard, color: colors.textSecondary, border: colors.border },
    danger: { background: colors.dangerButtonBg, color: colors.white, border: colors.dangerButtonBg },
  }[variant]
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    minHeight: '44px',
    padding: '0 16px',
    borderRadius: radius.md,
    border: `1px solid ${look.border}`,
    background: look.background,
    color: look.color,
    fontSize: '13px',
    // Browsers reset the body's adjustment on buttons but not on links, which would look larger.
    fontSizeAdjust: 'none',
    fontWeight: variant === 'secondary' ? 500 : 600,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  }
}
