import type { ButtonHTMLAttributes } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { Spinner } from './Spinner'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger'
  /** While its action runs: spinner, arrow cursor, not clickable. */
  busy?: boolean
}

/** Text button for page and form actions. Hover, active and focus states come from .ui-btn (index.css). */
export function Button({ variant = 'secondary', busy = false, disabled, style, children, ...rest }: ButtonProps) {
  const { colors } = useTheme()
  const look = {
    primary: { background: colors.primaryButtonBg, color: colors.primaryButtonText, border: colors.primaryButtonBorder },
    secondary: { background: colors.bgCard, color: colors.textSecondary, border: colors.border },
    danger: { background: colors.dangerButtonBg, color: colors.white, border: colors.dangerButtonBg },
  }[variant]
  return (
    <button
      type="button"
      className="ui-btn"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy}
      style={{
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
        fontWeight: variant === 'secondary' ? 500 : 600,
        whiteSpace: 'nowrap',
        cursor: disabled || busy ? 'default' : 'pointer',
        ...style,
      }}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}
