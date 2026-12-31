import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'

interface FilterPillsProps<T extends string | number> {
  /** Accessible name of the group. */
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** One-of-many filter above a list. Wraps to a second line when there is no room. */
export function FilterPills<T extends string | number>({ label, options, value, onChange }: FilterPillsProps<T>) {
  const { colors } = useTheme()
  const { isTouch } = useBreakpoint()
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            className="ui-btn"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            style={{
              background: active ? colors.bgActive : colors.bgCard,
              border: `1px solid ${active ? colors.accentGreenMuted : colors.border}`,
              borderRadius: radius.full,
              color: active ? colors.textPrimary : colors.textSecondary,
              fontSize: '13px',
              fontWeight: active ? 500 : 400,
              padding: '0 16px',
              cursor: 'pointer',
              minHeight: isTouch ? '44px' : '36px',
            }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
