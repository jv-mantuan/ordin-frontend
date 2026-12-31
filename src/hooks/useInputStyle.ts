import type { CSSProperties } from 'react'
import { useTheme } from '../context/ThemeContext'
import { radius } from '../theme'

/** Look of every text field, date and select inside a FormDialog. The focus ring comes from index.css. */
export function useInputStyle(): CSSProperties {
  const { colors } = useTheme()
  return {
    width: '100%',
    background: colors.bgSurface,
    border: `1px solid ${colors.border}`,
    borderRadius: radius.md,
    color: colors.textPrimary,
    fontSize: '14px',
    padding: '10px 14px',
    minHeight: '44px',
    fontFamily: 'inherit',
  }
}
