import { useTheme } from '../../context/ThemeContext'

interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  /** Accessible name; the visible text sits next to the switch. */
  label: string
  disabled?: boolean
  title?: string
  /** Id of a text that explains what it does. */
  'aria-describedby'?: string
}

/** On/off control with a 44px touch target around a compact track. */
export function Switch({ checked, onChange, label, disabled = false, title, 'aria-describedby': describedBy }: SwitchProps) {
  const { colors } = useTheme()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="ordin-switch"
      style={{
        width: '52px',
        height: '44px',
        padding: 0,
        border: 'none',
        background: 'transparent',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'default' : 'pointer',
        flexShrink: 0,
      }}
    >
      <span
        className="ordin-switch-track"
        style={{
          width: '40px',
          height: '24px',
          borderRadius: '9999px',
          padding: '2px',
          background: checked ? colors.accentGreen : colors.bgCardElevated,
          border: `1px solid ${checked ? colors.accentGreen : colors.textMuted}`,
          display: 'block',
        }}
      >
        <span
          className="ordin-switch-thumb"
          style={{
            display: 'block',
            width: '18px',
            height: '18px',
            borderRadius: '50%',
            background: checked ? colors.white : colors.textSecondary,
            transform: checked ? 'translateX(16px)' : 'none',
          }}
        />
      </span>
      <style>{`
        .ordin-switch-thumb { transition: transform 0.15s ease; }
        .ordin-switch:hover:not(:disabled) .ordin-switch-track { opacity: 0.85; }
        .ordin-switch:active:not(:disabled) .ordin-switch-track { transform: scale(0.96); }
        .ordin-switch:focus-visible { outline: none; }
        .ordin-switch:focus-visible .ordin-switch-track { outline: 2px solid ${colors.accentGreenBright}; outline-offset: 2px; }
        .ordin-switch:disabled .ordin-switch-track { opacity: 0.5; }
        @media (prefers-reduced-motion: reduce) { .ordin-switch-thumb { transition: none; } }
      `}</style>
    </button>
  )
}
