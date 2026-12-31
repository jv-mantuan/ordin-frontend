import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'

interface SwitchPillProps {
  checked: boolean
  onChange: (next: boolean) => void
  /** Visible text. */
  text: string
  /** Accessible name; must contain `text`. */
  label: string
  disabled?: boolean
  title?: string
}

/** On/off control with its name inside, for several side by side on phones. On: filled, with a check. */
export function SwitchPill({ checked, onChange, text, label, disabled = false, title }: SwitchPillProps) {
  const { colors } = useTheme()
  const active = checked && !disabled
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="ui-btn"
      style={{
        minWidth: 0,
        minHeight: '44px',
        padding: '0 6px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        borderRadius: radius.md,
        border: `1px ${disabled ? 'dashed' : 'solid'} ${active ? colors.primaryButtonBorder : colors.border}`,
        background: active ? colors.primaryButtonBg : 'transparent',
        color: active ? colors.primaryButtonText : colors.textSecondary,
        fontSize: '13px',
        fontWeight: checked ? 600 : 500,
        whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer',
        // Locked is not faded: it still has to be read. The dashed border tells it apart.
        opacity: disabled ? 1 : undefined,
      }}
    >
      {checked && (
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
          <path d="M2 6.5l2.6 2.6L10 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {text}
    </button>
  )
}
