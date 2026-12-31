import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from './Button'
import { IconButton } from './IconButton'

/** The years a transaction can have (see MIN_DATE and MAX_DATE). */
const MIN_YEAR = 1900
const MAX_YEAR = 9999

const MONTHS = Array.from({ length: 12 }, (_, month) => {
  const name = new Date(2026, month, 1).toLocaleString('pt-BR', { month: 'long' })
  return { month, name, short: name.charAt(0).toUpperCase() + name.slice(1, 3) }
})

/** "novembro de 2026" → "Novembro de 2026" (only the first letter, unlike CSS capitalize). */
function monthTitle(date: Date) {
  const text = date.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

interface MonthPickerProps {
  value: Date
  /** Gets the first day of the chosen month. */
  onChange: (month: Date) => void
}

/** The name of the month in use: a button that opens the months of a year, to jump without the arrows. */
export function MonthPicker({ value, onChange }: MonthPickerProps) {
  const { colors, isDark } = useTheme()
  const { isMobile, isTouch } = useBreakpoint()
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(value.getFullYear())
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const today = new Date()
  const isMonth = (date: Date, month: number) => date.getFullYear() === year && date.getMonth() === month

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const toggle = () => {
    // Always opens at the month in use, whatever year was being looked at before.
    setYear(value.getFullYear())
    setOpen((current) => !current)
  }
  const choose = (month: Date) => {
    // Rendered before the focus moves: a screen reader would otherwise read the old month.
    flushSync(() => {
      onChange(month)
      setOpen(false)
    })
    buttonRef.current?.focus()
  }

  return (
    <div
      ref={wrapRef}
      // Leaving with Tab closes it; a press on something that takes no focus has no relatedTarget.
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
      // On phones the panel takes the width of the bar around it, which is the positioned ancestor.
      style={{ position: isMobile ? undefined : 'relative' }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="ui-btn"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Escolher mês e ano"
        onClick={toggle}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          // Fixed min width so the arrows barely move between months; never wraps.
          minWidth: isMobile ? 0 : '220px', minHeight: isTouch ? '44px' : '36px', padding: '0 12px',
          background: open ? colors.bgActive : 'transparent', border: 'none', borderRadius: radius.md,
          color: colors.textPrimary, fontFamily: 'inherit', fontSize: isMobile ? '16px' : '18px', fontWeight: 600,
          letterSpacing: '-0.01em', whiteSpace: 'nowrap', cursor: 'pointer',
        }}
      >
        <span aria-live="polite">{monthTitle(value)}</span>
        <Chevron points={open ? '6 15 12 9 18 15' : '6 9 12 15 18 9'} size={14} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute', top: 'calc(100% + 6px)', zIndex: 20, pointerEvents: 'none',
            ...(isMobile ? { left: 0, right: 0 } : { left: '50%', width: '300px', marginLeft: '-150px' }),
            // On a short page the panel ends below the content: without this room, the BottomNav would cover its end.
            paddingBottom: isMobile ? 'calc(76px + env(safe-area-inset-bottom))' : 0,
          }}
        >
          <div
            id={panelId}
            role="group"
            aria-label="Escolher mês e ano"
            style={{
              pointerEvents: 'auto', background: colors.floatBg, border: `1px solid ${colors.border}`, borderRadius: radius.lg, padding: '12px',
              boxShadow: isDark
                ? '0 1px 2px rgba(0,0,0,0.3), 0 12px 32px rgba(0,0,0,0.38)'
                : '0 1px 2px rgba(15,26,20,0.06), 0 12px 32px rgba(15,26,20,0.12)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <IconButton label="Ano anterior" disabled={year <= MIN_YEAR} onClick={() => setYear(year - 1)}>
                <Chevron points="15 18 9 12 15 6" />
              </IconButton>
              <span aria-live="polite" style={{ fontSize: '16px', fontWeight: 600, color: colors.textPrimary, fontVariantNumeric: 'tabular-nums' }}>{year}</span>
              <IconButton label="Próximo ano" disabled={year >= MAX_YEAR} onClick={() => setYear(year + 1)}>
                <Chevron points="9 18 15 12 9 6" />
              </IconButton>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
              {MONTHS.map(({ month, name, short }) => {
                const selected = isMonth(value, month)
                const current = isMonth(today, month)
                return (
                  <button
                    key={month}
                    type="button"
                    className="ui-btn"
                    aria-label={`${name} de ${year}`}
                    aria-pressed={selected}
                    aria-current={current ? 'date' : undefined}
                    onClick={() => choose(new Date(year, month, 1))}
                    style={{
                      minHeight: isTouch ? '44px' : '36px', borderRadius: radius.md, fontFamily: 'inherit', fontSize: '14px', cursor: 'pointer',
                      border: `1px solid ${current ? colors.accentGreenBright : 'transparent'}`,
                      background: selected ? colors.primaryButtonBg : 'transparent',
                      color: selected ? colors.primaryButtonText : colors.textPrimary,
                      fontWeight: selected || current ? 600 : 400,
                    }}
                  >
                    {short}
                  </button>
                )
              })}
            </div>
            <Button onClick={() => choose(new Date(today.getFullYear(), today.getMonth(), 1))} style={{ width: '100%', marginTop: '10px' }}>
              Ir para o mês atual
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Chevron({ points, size = 18 }: { points: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={points} />
    </svg>
  )
}
