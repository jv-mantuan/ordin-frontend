import type { ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'

/** Label above a form control. */
export function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const { colors } = useTheme()
  return (
    <label style={{ display: 'block', marginBottom: '14px', minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: colors.textSecondary, marginBottom: '8px' }}>
        {label}
        {hint && <span aria-hidden="true" style={{ fontWeight: 400 }}> · {hint}</span>}
      </span>
      {children}
    </label>
  )
}
