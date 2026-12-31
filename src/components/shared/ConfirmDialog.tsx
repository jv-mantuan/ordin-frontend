import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from './Button'
import { Dialog } from './Dialog'

export interface ConfirmOptions {
  /** The question, e.g. "Excluir transação?" */
  title: string
  /** What happens if the user goes ahead. */
  text: string
  /** Names the action ("Excluir"), never "OK" or "Sim". */
  confirmLabel: string
  /** "Cancelar", unless that word is the action being confirmed. */
  cancelLabel?: string
  /** Red button, for what removes or cancels something. */
  danger?: boolean
}

/** Asks before an action. Open it with useConfirm(), never with the browser's confirm(). */
export function ConfirmDialog({ title, text, confirmLabel, cancelLabel = 'Cancelar', danger = false, onAnswer }: ConfirmOptions & { onAnswer: (yes: boolean) => void }) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const flex = isMobile ? 1 : undefined
  return (
    <Dialog
      role="alertdialog"
      title={title}
      maxWidth={420}
      onClose={() => onAnswer(false)}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          {/* Focus starts on the way out, so a stray Enter changes nothing. */}
          <Button autoFocus onClick={() => onAnswer(false)} style={{ flex }}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => onAnswer(true)} style={{ flex }}>{confirmLabel}</Button>
        </div>
      }
    >
      <p style={{ fontSize: '14px', lineHeight: 1.6, color: colors.textPrimary, paddingBottom: '18px', overflowWrap: 'anywhere' }}>{text}</p>
    </Dialog>
  )
}
