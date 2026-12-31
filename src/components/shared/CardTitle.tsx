import { useTheme } from '../../context/ThemeContext'
import { InfoTip } from './InfoTip'

/** Title of a card, with an optional "i" explaining it. The card needs position: relative for the tooltip. */
export function CardTitle({ title, info }: { title: string; info?: string }) {
  const { colors } = useTheme()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <h2 style={{ fontSize: '16px', fontWeight: 600, color: colors.textPrimary, minWidth: 0 }}>{title}</h2>
      {info && <InfoTip label={title} text={info} />}
    </div>
  )
}
