import { useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { formatBRL, parseAmount } from '../../lib/money'
import { todayISO } from '../../lib/date'
import { MAX_DATE, MIN_DATE } from '../../lib/period'
import { serviceSchema } from '../../schemas/service.schema'
import { useSingleRun } from '../../hooks/useSingleRun'
import { useInputStyle } from '../../hooks/useInputStyle'
import { FormDialog } from './FormDialog'
import { FormField } from './FormField'
import { MoneyInput } from './MoneyInput'
import type { ServiceDto, ServiceRequest } from '../../types/service'

interface ServiceFormModalProps {
  /** The service being edited, or null to create a new one. */
  service: ServiceDto | null
  isSaving: boolean
  onClose: () => void
  /** Resolves when saved; rejects with an Error whose message is shown in the form. */
  onSubmit: (data: ServiceRequest) => Promise<void>
}

interface FormState {
  name: string
  clientName: string
  date: string
  amount: string
  receivedAmount: string
  expenses: string
  notes: string
}

const toForm = (s: ServiceDto | null): FormState =>
  s
    ? {
        name: s.name,
        clientName: s.clientName ?? '',
        date: s.date,
        amount: formatBRL(s.amount),
        receivedAmount: s.receivedAmount ? formatBRL(s.receivedAmount) : '',
        expenses: s.expenses ? formatBRL(s.expenses) : '',
        notes: s.notes ?? '',
      }
    : { name: '', clientName: '', date: todayISO(), amount: '', receivedAmount: '', expenses: '', notes: '' }

/** Blank optional amounts mean zero. */
const parseOptional = (v: string) => (v.trim() === '' ? 0 : parseAmount(v))

export function ServiceFormModal({ service, isSaving, onClose, onSubmit }: ServiceFormModalProps) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const input = useInputStyle()
  const [form, setForm] = useState<FormState>(() => toForm(service))
  const [error, setError] = useState<string | null>(null)

  const setValue = (key: keyof FormState) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (error) setError(null)
  }
  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(key)(e.target.value)

  const amount = parseAmount(form.amount)
  const received = parseOptional(form.receivedAmount)
  const receivable = Number.isFinite(amount) && Number.isFinite(received) ? Math.max(amount - received, 0) : null

  const save = useSingleRun(async () => {
    const parsed = serviceSchema.safeParse({
      name: form.name.trim(),
      clientName: form.clientName.trim(),
      date: form.date,
      amount,
      receivedAmount: received,
      expenses: parseOptional(form.expenses),
      notes: form.notes.trim(),
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Dados inválidos')
      return
    }
    const d = parsed.data
    try {
      await onSubmit({ ...d, clientName: d.clientName || null, notes: d.notes || null })
    } catch (e) {
      // The API client rejects with a plain { message, requestId }, not an Error.
      const message = typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : ''
      setError(message || 'Não foi possível salvar o serviço')
    }
  })

  const twoCols: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
    columnGap: '12px',
  }
  const threeCols: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))',
    columnGap: '12px',
  }

  return (
    <FormDialog
      title={service ? 'Editar serviço' : 'Novo serviço'}
      maxWidth={560}
      error={error}
      isSaving={isSaving}
      closeLabel="Fechar"
      onClose={onClose}
      onSave={() => void save()}
    >
        <FormField label="Nome">
          <input autoFocus value={form.name} onChange={set('name')} placeholder="Ex.: Corte e escova" maxLength={200} style={input} />
        </FormField>

        <div style={twoCols}>
          <FormField label="Cliente" hint="opcional">
            <input value={form.clientName} onChange={set('clientName')} placeholder="Nome do cliente" maxLength={150} style={input} />
          </FormField>
          <FormField label="Data">
            <input type="date" min={MIN_DATE} max={MAX_DATE} value={form.date} onChange={set('date')} style={input} />
          </FormField>
        </div>

        <div style={threeCols}>
          <FormField label="Valor">
            <MoneyInput value={form.amount} onChange={setValue('amount')} style={input} />
          </FormField>
          <FormField label="Já recebido">
            <MoneyInput value={form.receivedAmount} onChange={setValue('receivedAmount')} style={input} />
          </FormField>
          <FormField label="Gastos">
            <MoneyInput value={form.expenses} onChange={setValue('expenses')} style={input} />
          </FormField>
        </div>

        <div style={{ fontSize: '13px', color: colors.textSecondary, margin: '-2px 0 14px', fontVariantNumeric: 'tabular-nums' }}>
          {receivable === null ? 'Informe o valor para ver quanto falta receber.' : `A receber: ${formatBRL(receivable)}`}
        </div>

        <FormField label="Anotações" hint="opcional">
          <textarea
            value={form.notes}
            onChange={set('notes')}
            placeholder="Detalhes combinados, endereço, materiais…"
            maxLength={2000}
            rows={3}
            style={{ ...input, resize: 'vertical', lineHeight: 1.5, minHeight: '84px' }}
          />
        </FormField>

    </FormDialog>
  )
}
