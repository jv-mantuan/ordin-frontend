import { useId, useState } from 'react'
import { FilterPills } from '../../components/shared/FilterPills'
import { FormDialog } from '../../components/shared/FormDialog'
import { FormField } from '../../components/shared/FormField'
import { Switch } from '../../components/shared/Switch'
import { useTheme } from '../../context/ThemeContext'
import { useAccess } from '../../hooks/useAccess'
import { useCreateAccessKey } from '../../hooks/useAiAccess'
import { useInputStyle } from '../../hooks/useInputStyle'
import { useSingleRun } from '../../hooks/useSingleRun'
import { errorMessage, isUnanswered } from '../../lib/apiError'
import type { KeyLifetime } from '../../types/aiAccess'

const MAX_NAME_LENGTH = 50
const LIFETIMES: { value: KeyLifetime; label: string }[] = [
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
  { value: 365, label: '1 ano' },
]

interface CreateKeyDialogProps {
  onClose: () => void
  onCreated: (token: string) => void
  /** The token may or may not exist, and sending again would create another. */
  onAnswerLost: () => void
}

export function CreateKeyDialog({ onClose, onCreated, onAnswerLost }: CreateKeyDialogProps) {
  const { colors } = useTheme()
  const inputStyle = useInputStyle()
  const { can } = useAccess()
  const createKey = useCreateAccessKey()
  const [name, setName] = useState('')
  const [canWrite, setCanWrite] = useState(true)
  const [canManageUsers, setCanManageUsers] = useState(false)
  const [expiresInDays, setExpiresInDays] = useState<KeyLifetime>(90)
  const [error, setError] = useState<string | null>(null)

  const save = useSingleRun(async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Dê um nome ao token')
      return
    }
    setError(null)
    try {
      await createKey.mutateAsync({
        // The permission may have been lost with the form open, and the switch with it.
        data: { name: trimmed, canWrite, canManageUsers: canManageUsers && can('master'), expiresInDays },
        onCreated: (key) => onCreated(key.token),
      })
    } catch (e) {
      if (isUnanswered(e)) onAnswerLost()
      else setError(errorMessage(e, 'Não foi possível criar o token'))
    }
  })

  return (
    <FormDialog
      title="Criar token"
      maxWidth={440}
      error={error}
      isSaving={createKey.isPending}
      saveLabel="Criar token"
      savingLabel="Criando…"
      onClose={onClose}
      onSave={() => void save()}
    >
      <FormField label="Nome">
        <input
          autoFocus
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => { setName(e.target.value); setError(null) }}
          placeholder="Ex.: Muse do celular"
          autoComplete="off"
          style={inputStyle}
        />
      </FormField>

      <SwitchRow
        label="Registrar e alterar"
        description="Criar, alterar e excluir o que você pedir. Desligado, a IA só consulta."
        checked={canWrite}
        onChange={(on) => { setCanWrite(on); if (!on) setCanManageUsers(false) }}
      />
      {can('master') && (
        <SwitchRow
          label="Gerir usuários"
          description="Ver os usuários e mudar permissões. Os nomes e e-mails deles serão enviados à empresa da IA."
          checked={canManageUsers}
          disabled={!canWrite}
          onChange={setCanManageUsers}
        />
      )}

      <div style={{ padding: '6px 0 16px' }}>
        <div style={{ fontSize: '12px', fontWeight: 500, color: colors.textSecondary, marginBottom: '8px' }}>Validade</div>
        <FilterPills label="Validade" options={LIFETIMES} value={expiresInDays} onChange={setExpiresInDays} />
      </div>
    </FormDialog>
  )
}

interface SwitchRowProps {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}

function SwitchRow({ label, description, ...control }: SwitchRowProps) {
  const { colors } = useTheme()
  const descriptionId = useId()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '14px', fontWeight: 500, color: colors.textPrimary }}>{label}</div>
        <div id={descriptionId} style={{ fontSize: '13px', lineHeight: 1.5, color: colors.textSecondary }}>{description}</div>
      </div>
      <Switch label={label} aria-describedby={descriptionId} {...control} />
    </div>
  )
}
