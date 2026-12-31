import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'

interface DialogProps {
  title: string
  maxWidth: number
  /** "alertdialog" for a question that needs an answer. */
  role?: 'dialog' | 'alertdialog'
  /** Esc or a press outside. */
  onClose: () => void
  /** The buttons (and the error, in forms). Always visible. */
  footer: ReactNode
  children: ReactNode
}

/**
 * Frame of every dialog: centered, or a sheet that rises from the bottom on phones.
 * Only the content scrolls, so the title and the buttons stay visible on short screens.
 * Rendered in <body>: a transformed ancestor would otherwise trap position: fixed.
 */
export function Dialog({ title, maxWidth, role = 'dialog', onClose, footer, children }: DialogProps) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const titleId = useId()
  const contentId = useId()
  const ref = useRef<HTMLDivElement>(null)
  // Read before the dialog's own autoFocus runs: the control that opened it.
  const [opener] = useState(() => document.activeElement)
  const pressedOutside = useRef(false)
  const inline = isMobile ? '16px' : '24px'

  // The app behind cannot be reached by keyboard, pointer or screen reader while the dialog is open.
  useEffect(() => {
    const app = document.getElementById('root')
    const node = ref.current
    if (app) app.inert = true
    return () => {
      if (app) app.inert = false
      // Still connected = StrictMode's rehearsal, not a real close.
      if (!node?.isConnected && opener instanceof HTMLElement) opener.focus()
    }
  }, [opener])

  // On the document: pressing a text of the dialog, or a button that gets disabled, takes the focus out of it.
  const onEscape = useEffectEvent((e: KeyboardEvent) => { if (e.key === 'Escape') onClose() })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onEscape(e)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return createPortal(
    <div
      ref={ref}
      // Closes on the click, not on the press: on touch, the click of the same tap would land on whatever is
      // behind. It must also start outside, or selecting text and letting go out here would close the form.
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget }}
      onClick={(e) => { if (e.target === e.currentTarget && pressedOutside.current) onClose() }}
      style={{
        position: 'fixed',
        inset: 0,
        background: colors.scrim,
        display: 'flex',
        alignItems: isMobile ? 'flex-end' : 'center',
        justifyContent: 'center',
        padding: isMobile ? 0 : '24px',
        // Above the BottomNav (50), which would otherwise cover the buttons.
        zIndex: 100,
      }}
    >
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={role === 'alertdialog' ? contentId : undefined}
        className={isMobile ? 'ui-sheet' : undefined}
        style={{
          width: '100%',
          maxWidth: isMobile ? '100%' : `${maxWidth}px`,
          maxHeight: isMobile ? '92dvh' : '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: colors.dialogBg,
          backdropFilter: colors.glassBlur,
          WebkitBackdropFilter: colors.glassBlur,
          border: `1px solid ${colors.border}`,
          borderRadius: isMobile ? `${radius.xl} ${radius.xl} 0 0` : radius.xl,
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.12), 0 24px 80px rgba(0, 0, 0, 0.32)',
        }}
      >
        <h2
          id={titleId}
          style={{ flexShrink: 0, padding: `20px ${inline} 14px`, fontSize: '18px', fontWeight: 600, color: colors.textPrimary, letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}
        >
          {title}
        </h2>
        <div id={contentId} style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: `2px ${inline}` }}>{children}</div>
        <div
          style={{
            flexShrink: 0,
            padding: `12px ${inline}`,
            paddingBottom: isMobile ? 'calc(16px + env(safe-area-inset-bottom))' : '20px',
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          {footer}
        </div>
      </div>
    </div>,
    document.body,
  )
}
