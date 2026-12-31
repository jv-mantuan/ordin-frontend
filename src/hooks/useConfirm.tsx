import { useCallback, useState, type ReactNode } from 'react'
import { ConfirmDialog, type ConfirmOptions } from '../components/shared/ConfirmDialog'

/**
 * The app's own confirmation, used like the browser's:
 *   const { confirm, confirmDialog } = useConfirm()
 *   if (!(await confirm({ title, text, confirmLabel }))) return
 * Render `confirmDialog` anywhere in the component.
 */
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; confirmDialog: ReactNode } {
  const [pending, setPending] = useState<{ options: ConfirmOptions; resolve: (yes: boolean) => void } | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ options, resolve })),
    [],
  )

  const confirmDialog = pending && (
    <ConfirmDialog
      {...pending.options}
      onAnswer={(yes) => {
        setPending(null)
        pending.resolve(yes)
      }}
    />
  )
  return { confirm, confirmDialog }
}
