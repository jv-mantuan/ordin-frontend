import { useState } from 'react'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { formatDateBR } from '../../lib/date'
import { hasUnfinishedDate, MAX_DATE, PERIOD_OPTIONS, REVERSED_PERIOD_MESSAGE, UNFINISHED_DATE_MESSAGE, type DateRange, type Period, type PeriodPreset } from '../../lib/period'

interface PeriodFilterProps {
  value: Period
  /** The days in use, to show what a ready-made period means. */
  range: DateRange
  onChange: (period: Period) => void
  /** The custom range is reversed (from after to): show why it is not applied. */
  invalid: boolean
}

// Mid gray-green, readable on both themes (an image cannot take a theme color).
const icon = (paths: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#5aab72" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`)}")`
const CALENDAR = icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>')
const CHEVRON = icon('<path d="M6 9l6 6 6-6"/>')

/** Period picker: presets in a native select (good on phones), plus from/to dates for "Personalizado". */
export function PeriodFilter({ value, range, onChange, invalid }: PeriodFilterProps) {
  const { colors } = useTheme()
  const { isMobile, isTouch } = useBreakpoint()
  // Every year is unfinished while being typed, so it is only pointed out after leaving the field.
  const [leftUnfinished, setLeftUnfinished] = useState(false)
  const unfinished = leftUnfinished && hasUnfinishedDate(value)
  const message = invalid ? REVERSED_PERIOD_MESSAGE : unfinished ? UNFINISHED_DATE_MESSAGE : null
  const changeDate = (dates: Partial<Period>) => {
    setLeftUnfinished(false)
    onChange({ ...value, ...dates })
  }
  const filtering = value.preset !== 'all'
  // A custom period already shows its own dates.
  const showRange = value.preset !== 'custom' && range.from && range.to

  // The border color is a variable so that :hover can replace it.
  const border = (color: string) => ({ '--period-border': color }) as React.CSSProperties
  const control: React.CSSProperties = {
    ...border(message ? colors.expense : colors.border),
    minHeight: isTouch ? '44px' : '36px',
    padding: '0 12px',
    borderRadius: radius.md,
    background: colors.bgCard,
    color: colors.textPrimary,
    fontSize: '13px',
    fontFamily: 'inherit',
    width: '100%',
    minWidth: 0,
  }
  const label: React.CSSProperties = { fontSize: '12px', color: colors.textSecondary }

  // `max` keeps the year at four digits while typing.
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '10px' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: isMobile ? '1 1 100%' : undefined }}>
          <span style={{ ...label, fontVariantNumeric: 'tabular-nums' }}>
            Período{showRange && `: ${formatDateBR(range.from!)} a ${formatDateBR(range.to!)}`}
          </span>
          <select
            className="period-control"
            value={value.preset}
            onChange={(e) => onChange({ ...value, preset: e.target.value as PeriodPreset })}
            style={{
              ...control,
              // The first thing to reach for above the list: larger than the options beside it, and lit while filtering.
              minHeight: '44px',
              minWidth: '230px',
              padding: '0 40px 0 42px',
              fontSize: '14px',
              fontWeight: 600,
              appearance: 'none',
              // Same border as FilterPills.
              ...border(filtering ? colors.accentGreenMuted : colors.border),
              background: `${CALENDAR} 14px center / 18px no-repeat, ${CHEVRON} right 14px center / 16px no-repeat, ${filtering ? colors.bgActive : colors.bgCard}`,
              cursor: 'pointer',
            }}
          >
            {PERIOD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {value.preset === 'custom' && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: isMobile ? '1 1 0' : undefined, minWidth: 0 }}>
              <span style={label}>De</span>
              <input
                type="date"
                className="period-control"
                max={MAX_DATE}
                value={value.from}
                onChange={(e) => changeDate({ from: e.target.value })}
                onBlur={() => setLeftUnfinished(hasUnfinishedDate(value))}
                aria-invalid={message !== null}
                style={control}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: isMobile ? '1 1 0' : undefined, minWidth: 0 }}>
              <span style={label}>Até</span>
              <input
                type="date"
                className="period-control"
                max={MAX_DATE}
                value={value.to}
                onChange={(e) => changeDate({ to: e.target.value })}
                onBlur={() => setLeftUnfinished(hasUnfinishedDate(value))}
                aria-invalid={message !== null}
                style={control}
              />
            </label>
          </>
        )}
      </div>
      {message && (
        <span role="alert" style={{ fontSize: '12px', color: colors.expense }}>
          {message}
        </span>
      )}
      <style>{`
        .period-control { border: 1px solid var(--period-border); }
        .period-control:focus-visible { outline: 2px solid ${colors.accentGreenBright}; outline-offset: 1px; }
        .period-control:not([aria-invalid="true"]):hover { border-color: ${colors.accentGreenMuted}; }
      `}</style>
    </div>
  )
}
