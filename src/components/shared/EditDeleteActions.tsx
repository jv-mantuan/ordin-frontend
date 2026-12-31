import { useTheme } from '../../context/ThemeContext'
import { IconButton } from './IconButton'

interface EditDeleteActionsProps {
  /** Name of the row, so each button says what it acts on. */
  name: string
  onEdit?: () => void
  onDelete?: () => void
}

/** The edit and delete icons at the end of a list row. */
export function EditDeleteActions({ name, onEdit, onDelete }: EditDeleteActionsProps) {
  const { colors } = useTheme()
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
      {onEdit && (
        <IconButton label={`Editar ${name}`} onClick={onEdit}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
          </svg>
        </IconButton>
      )}
      {onDelete && (
        <IconButton label={`Excluir ${name}`} onClick={onDelete} style={{ color: colors.expense }}>
          <svg width="17" height="17" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1.5 3h9M4 3V2h4v1M5 5.5v3M7 5.5v3M2.5 3l.5 7h6l.5-7" />
          </svg>
        </IconButton>
      )}
    </div>
  )
}
