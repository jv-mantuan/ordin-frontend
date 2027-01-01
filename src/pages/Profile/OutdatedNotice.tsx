import { Button } from '../../components/shared/Button'
import { useTheme } from '../../context/ThemeContext'
import { spacing } from '../../theme'

interface OutdatedNoticeProps {
  text: string
  isFetching: boolean
  onRetry: () => void
}

/** Above a list that stayed on screen after a refresh failed. */
export function OutdatedNotice({ text, isFetching, onRetry }: OutdatedNoticeProps) {
  const { colors } = useTheme()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }}>
      <p role="alert" style={{ flex: 1, minWidth: 0, fontSize: '13px', lineHeight: 1.5, color: colors.expense }}>{text}</p>
      <Button busy={isFetching} onClick={onRetry}>{isFetching ? 'Carregando…' : 'Tentar de novo'}</Button>
    </div>
  )
}
