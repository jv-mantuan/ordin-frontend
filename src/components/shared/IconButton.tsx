import type { ButtonHTMLAttributes } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name, also shown as the native tooltip. */
  label: string
  bordered?: boolean
}

/** Icon-only button: 44px on touch screens, 36px with a mouse. */
export function IconButton({ label, bordered = false, style, children, ...rest }: IconButtonProps) {
  const { colors } = useTheme()
  const { isTouch } = useBreakpoint()
  const size = isTouch ? '44px' : '36px'
  return (
    <button
      type="button"
      className="ui-btn"
      aria-label={label}
      title={label}
      {...rest}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        border: bordered ? `1px solid ${colors.border}` : 'none',
        background: bordered ? colors.bgCard : 'transparent',
        color: colors.textSecondary,
        cursor: 'pointer',
        ...style,
      }}
    >
      {children}
    </button>
  )
}
