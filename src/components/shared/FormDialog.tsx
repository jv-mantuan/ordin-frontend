import { useId, type ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface FormDialogProps {
  title: string
  maxWidth: number
  error: string | null
  isSaving: boolean
  /** "Cancelar", unless that word already means something else on the screen. */
  closeLabel?: string
  saveLabel?: string
  savingLabel?: string
  onClose: () => void
  onSave: () => void
  children: ReactNode
}

/** Create/edit form. The error and the buttons stay visible while the fields scroll. */
export function FormDialog({ title, maxWidth, error, isSaving, closeLabel = 'Cancelar', saveLabel = 'Salvar', savingLabel = 'Salvando…', onClose, onSave, children }: FormDialogProps) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const formId = useId()
  const close = () => { if (!isSaving) onClose() }

  return (
    <Dialog
      title={title}
      maxWidth={maxWidth}
      onClose={close}
      footer={
        <>
          <div role="alert" style={{ fontSize: '13px', color: colors.expense, marginBottom: error ? '10px' : 0 }}>{error}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button onClick={close} disabled={isSaving} style={{ flex: isMobile ? 1 : undefined }}>{closeLabel}</Button>
            <Button variant="primary" type="submit" form={formId} busy={isSaving} style={{ flex: isMobile ? 1.5 : undefined }}>
              {isSaving ? savingLabel : saveLabel}
            </Button>
          </div>
        </>
      }
    >
      {/* A real form, so Enter in a field saves (and phones offer it on the keyboard). */}
      <form id={formId} noValidate onSubmit={(e) => { e.preventDefault(); onSave() }}>{children}</form>
    </Dialog>
  )
}
