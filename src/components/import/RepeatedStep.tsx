import { useState } from 'react'
import type { RepeatChoice, RepeatedGroup } from '../../lib/repeatedRows'
import { formatTransactionDate } from '../../lib/date'
import { formatBRL } from '../../lib/money'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from '../shared/Button'
import { Dialog } from '../shared/Dialog'

const lineList = new Intl.ListFormat('pt-BR')

interface RepeatedStepProps {
  groups: RepeatedGroup[]
  onCancel: () => void
  onContinue: (choices: Map<string, RepeatChoice>) => void
}

/** Asks what equal rows mean. Nothing is preselected: a wrong guess would change the person's totals. */
export function RepeatedStep({ groups, onCancel, onContinue }: RepeatedStepProps) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const [choices, setChoices] = useState<ReadonlyMap<string, RepeatChoice>>(new Map())
  const flex = isMobile ? 1 : undefined
  const firstChoice = groups.map((group) => choices.get(group.key)).find((choice) => choice !== undefined)

  const choose = (key: string, choice: RepeatChoice) => setChoices((current) => new Map(current).set(key, choice))
  const applyToAll = () => {
    if (!firstChoice) return
    // A total above the maximum cannot be chosen: that group keeps waiting for its own answer.
    setChoices((current) => new Map(groups.flatMap((group) => {
      const choice = firstChoice === 'sum' && group.total === null ? current.get(group.key) : firstChoice
      return choice ? [[group.key, choice]] : []
    })))
  }

  return (
    <Dialog
      title="Há registros repetidos na planilha"
      maxWidth={520}
      onClose={onCancel}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <Button autoFocus onClick={onCancel} style={{ flex }}>Cancelar</Button>
          <Button variant="primary" disabled={choices.size < groups.length} onClick={() => onContinue(new Map(choices))} style={{ flex }}>Continuar</Button>
        </div>
      }
    >
      <p style={{ fontSize: '14px', lineHeight: 1.6, color: colors.textSecondary, marginBottom: '16px' }}>
        Estas linhas têm os mesmos dados. Escolha o que fazer com elas.
      </p>
      {groups.map((group, i) => (
        <RepeatedFieldset
          key={group.key}
          group={group}
          divided={i > 0}
          choice={choices.get(group.key)}
          onChoose={(choice) => choose(group.key, choice)}
        />
      ))}
      {groups.length > 1 && (
        <Button onClick={applyToAll} disabled={!firstChoice} style={{ width: isMobile ? '100%' : undefined, marginBottom: '16px' }}>
          Aplicar a mesma escolha a todos
        </Button>
      )}
    </Dialog>
  )
}

interface RepeatedFieldsetProps {
  group: RepeatedGroup
  divided: boolean
  choice: RepeatChoice | undefined
  onChoose: (choice: RepeatChoice) => void
}

function RepeatedFieldset({ group: { key, rows, total }, divided, choice, onChoose }: RepeatedFieldsetProps) {
  const { colors } = useTheme()
  const [row] = rows
  const options: { value: RepeatChoice; label: string; disabled?: boolean }[] = [
    { value: 'separate', label: `Enviar as ${rows.length} separadamente` },
    total === null
      ? { value: 'sum', label: 'Somar em uma só (passa do valor máximo)', disabled: true }
      : { value: 'sum', label: `Somar em uma só, de ${formatBRL(total)}` },
    { value: 'one', label: `Manter só uma, de ${formatBRL(row.amount)}` },
  ]
  const details: React.CSSProperties = { fontSize: '13px', lineHeight: 1.6, color: colors.textSecondary, overflowWrap: 'anywhere' }

  return (
    <fieldset style={{ border: 'none', minWidth: 0, margin: 0, padding: divided ? '16px 0' : '0 0 16px', borderTop: divided ? `1px solid ${colors.border}` : 'none' }}>
      <legend style={{ float: 'left', width: '100%', padding: 0, fontSize: '14px', fontWeight: 600, color: colors.textPrimary, overflowWrap: 'anywhere' }}>
        {row.name}
      </legend>
      <div style={{ ...details, clear: 'both' }}>
        {row.type === 1 ? 'Despesa' : 'Receita'} em {row.categoryName}, {formatTransactionDate(row.date)}
      </div>
      <div style={{ ...details, marginBottom: '6px' }}>
        {rows.length} linhas de {formatBRL(row.amount)} (linhas {lineList.format(rows.map(({ line }) => String(line)))})
      </div>
      {options.map(({ value, label, disabled }) => (
        <label
          key={value}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            minHeight: '44px',
            fontSize: '14px',
            color: disabled ? colors.textSecondary : colors.textPrimary,
            cursor: disabled ? 'default' : 'pointer',
          }}
        >
          <input
            type="radio"
            name={key}
            checked={choice === value}
            disabled={disabled}
            onChange={() => onChoose(value)}
            style={{ width: '18px', height: '18px', flexShrink: 0, margin: 0, accentColor: colors.accentGreenBright, cursor: 'inherit' }}
          />
          {label}
        </label>
      ))}
    </fieldset>
  )
}
