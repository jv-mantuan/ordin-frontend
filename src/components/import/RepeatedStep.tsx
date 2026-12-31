import { useState } from 'react'
import type { RepeatChoice, RepeatedGroup } from '../../lib/repeatedRows'
import { formatTransactionDate } from '../../lib/date'
import { formatBRL } from '../../lib/money'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from '../shared/Button'

const lineList = new Intl.ListFormat('pt-BR')

export type RepeatChoices = ReadonlyMap<string, RepeatChoice>

export interface OpenGroup extends RepeatedGroup {
  /** How many of its rows are already in the app. */
  known: number
}

/** With part of the group in the app, the total would count that part twice. */
const canSum = ({ total, known }: OpenGroup) => total !== null && known === 0

interface RepeatedStepProps {
  groups: OpenGroup[]
  choices: RepeatChoices
  onChange: (choices: RepeatChoices) => void
}

/** Asks what equal rows mean. Nothing is preselected: a wrong guess would change the person's totals. */
export function RepeatedStep({ groups, choices, onChange }: RepeatedStepProps) {
  const { isMobile } = useBreakpoint()
  const [latest, setLatest] = useState<RepeatChoice>()

  const choose = (key: string, choice: RepeatChoice) => {
    setLatest(choice)
    onChange(new Map(choices).set(key, choice))
  }
  const applyToAll = () => {
    if (!latest) return
    // A group that cannot be summed keeps its own answer, or keeps waiting for one.
    onChange(new Map(groups.flatMap((group) => {
      const choice = latest === 'sum' && !canSum(group) ? choices.get(group.key) : latest
      return choice ? [[group.key, choice]] : []
    })))
  }

  return (
    <>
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
        <Button onClick={applyToAll} disabled={!latest} style={{ width: isMobile ? '100%' : undefined, marginBottom: '16px' }}>
          Aplicar a mesma escolha a todos
        </Button>
      )}
    </>
  )
}

interface RepeatedFieldsetProps {
  group: OpenGroup
  divided: boolean
  choice: RepeatChoice | undefined
  onChoose: (choice: RepeatChoice) => void
}

function RepeatedFieldset({ group, divided, choice, onChoose }: RepeatedFieldsetProps) {
  const { colors } = useTheme()
  const { key, rows, total, known } = group
  const [row] = rows
  const options: { value: RepeatChoice; label: string; disabled?: boolean }[] = [
    { value: 'separate', label: `Enviar as ${rows.length} separadamente` },
    canSum(group) && total !== null
      ? { value: 'sum', label: `Somar em uma só, de ${formatBRL(total)}` }
      : {
          value: 'sum',
          label: `Somar em uma só (${known === 0 ? 'passa do valor máximo' : known === 1 ? '1 já existe no app' : `${known} já existem no app`})`,
          disabled: true,
        },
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
