import type { ButtonHTMLAttributes } from 'react'
import { useButtonStyle, type ButtonVariant } from '../../hooks/useButtonStyle'
import { Spinner } from './Spinner'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  /** While its action runs: spinner, arrow cursor, not clickable. */
  busy?: boolean
}

/** Text button for page and form actions. Hover, active and focus states come from .ui-btn (index.css). */
export function Button({ variant = 'secondary', busy = false, disabled, style, children, ...rest }: ButtonProps) {
  const look = useButtonStyle(variant)
  return (
    <button
      type="button"
      className="ui-btn"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy}
      style={{ ...look, cursor: disabled || busy ? 'default' : 'pointer', ...style }}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}
