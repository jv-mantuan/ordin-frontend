import type { ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { radius, spacing } from '../../theme'

/** Full-area message with one way forward (no access, connection failure). */
export function StatusMessage({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  const { colors } = useTheme()
  return (
    <section
      style={{
        width: '100%',
        maxWidth: '480px',
        background: colors.bgCard,
        border: `1px solid ${colors.cardBorder}`,
        boxShadow: colors.cardShadow,
        borderRadius: radius.xl,
        padding: spacing.xl,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: spacing.sm,
      }}
    >
      <h2 style={{ fontSize: '16px', fontWeight: 600, color: colors.textPrimary, letterSpacing: '-0.02em' }}>{title}</h2>
      <p style={{ fontSize: '14px', lineHeight: 1.7, color: colors.textSecondary }}>{text}</p>
      {children && <div style={{ marginTop: spacing.sm, display: 'flex', gap: spacing.sm, flexWrap: 'wrap' }}>{children}</div>}
      <style>{`
        .status-action {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          min-height: 44px; padding: 0 16px; border-radius: ${radius.md};
          background: ${colors.primaryButtonBg}; border: 1px solid ${colors.primaryButtonBorder}; color: ${colors.primaryButtonText};
          font-size: 13px; font-weight: 600; text-decoration: none; cursor: pointer;
          transition: opacity 0.15s ease, transform 0.1s ease;
        }
        .status-action:hover:not(:disabled) { opacity: 0.88; }
        .status-action:active:not(:disabled) { transform: scale(0.97); }
        .status-action:focus-visible { outline: 2px solid ${colors.accentGreenBright}; outline-offset: 2px; }
        .status-action:disabled { opacity: 0.7; cursor: default; }
      `}</style>
    </section>
  )
}
