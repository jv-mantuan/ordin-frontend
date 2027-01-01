import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'react-toastify'
import { Button } from '../../components/shared/Button'
import { CardTitle } from '../../components/shared/CardTitle'
import { useTheme } from '../../context/ThemeContext'
import { useAccessKeys, useRevokeAccessKey } from '../../hooks/useAiAccess'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useConfirm } from '../../hooks/useConfirm'
import { useSingleRun } from '../../hooks/useSingleRun'
import { useToday } from '../../hooks/useToday'
import { errorMessage } from '../../lib/apiError'
import { formatLocalDate, todayISO } from '../../lib/date'
import { radius, spacing } from '../../theme'
import type { AccessKeyDto } from '../../types/aiAccess'
import { AiActionsList } from './AiActionsList'
import { CreateKeyDialog } from './CreateKeyDialog'
import { TokenDialog } from './TokenDialog'

const LOST_ANSWER =
  'A conexão caiu e não sabemos se o token foi criado. Se ele aparecer na lista, revogue-o e crie outro: ' +
  'o código dele não pode mais ser visto.'

const accessOf = (key: AccessKeyDto) =>
  key.canManageUsers ? 'consultar, registrar e gerir usuários' : key.canWrite ? 'consultar e registrar' : 'só consultar'

const isExpired = (key: AccessKeyDto) => Date.parse(key.expiresAt) <= Date.now()

function lastUse({ lastUsedAt }: AccessKeyDto, today: string) {
  if (!lastUsedAt) return 'nunca usado'
  return todayISO(new Date(lastUsedAt)) === today ? 'usado hoje' : `usado em ${formatLocalDate(lastUsedAt)}`
}

/** Tokens that connect AI assistants to the account, and what those assistants did. */
export function AiAccessSection() {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const keys = useAccessKeys()
  const [creating, setCreating] = useState(false)
  /** Only here while its dialog is open: the API never sends it again. */
  const [token, setToken] = useState<string | null>(null)
  const [answerLost, setAnswerLost] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  // For when the button just pressed goes away with its row.
  const keepFocus = () => sectionRef.current?.focus({ preventScroll: true })

  const retryKeys = async () => {
    if ((await keys.refetch()).isSuccess) keepFocus()
  }

  const showToken = (created: string) => {
    // The form closes first, which returns the focus to "Criar token": the next dialog notes it to do the same.
    flushSync(() => setCreating(false))
    setToken(created)
  }

  const message = { fontSize: '14px', color: colors.textSecondary }
  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label="Conectar uma IA"
      style={{
        width: '100%',
        maxWidth: isMobile ? '100%' : '480px',
        marginTop: isMobile ? '14px' : '20px',
        background: colors.bgCard,
        border: `1px solid ${colors.cardBorder}`,
        boxShadow: colors.cardShadow,
        borderRadius: radius.lg,
        padding: isMobile ? spacing.lg : spacing.xl,
      }}
    >
      <CardTitle title="Conectar uma IA" />
      <p style={{ marginTop: spacing.sm, fontSize: '14px', lineHeight: 1.6, color: colors.textSecondary }}>
        Converse com sua IA para consultar e registrar no Ordin. O que ela consultar, inclusive nomes de clientes, é
        enviado à empresa responsável por ela.
      </p>

      <div style={{ margin: `${spacing.lg} 0` }}>
        {answerLost && (
          <p role="alert" style={{ marginBottom: spacing.md, fontSize: '13px', lineHeight: 1.5, color: colors.expense }}>{LOST_ANSWER}</p>
        )}
        {keys.isError && keys.data && (
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }}>
            <p role="alert" style={{ flex: 1, minWidth: 0, fontSize: '13px', lineHeight: 1.5, color: colors.expense }}>
              Não foi possível atualizar a lista de tokens.
            </p>
            <Button busy={keys.isFetching} onClick={() => void retryKeys()}>{keys.isFetching ? 'Carregando…' : 'Tentar de novo'}</Button>
          </div>
        )}
        {keys.data ? (
          keys.data.length > 0 ? (
            <ul aria-label="Tokens" style={{ listStyle: 'none' }}>
              {keys.data.map((key) => <KeyRow key={key.id} accessKey={key} onRevoked={keepFocus} />)}
            </ul>
          ) : (
            <p style={message}>Nenhum token ainda. Crie um para cada IA que quiser conectar.</p>
          )
        ) : keys.isError ? (
          <p role="alert" style={{ ...message, color: colors.expense }}>
            Não foi possível carregar os tokens. Verifique sua conexão e recarregue a página.
          </p>
        ) : (
          <p role="status" style={message}>Carregando tokens…</p>
        )}
      </div>

      <Button
        variant="primary"
        onClick={() => { setAnswerLost(false); setCreating(true) }}
        style={{ width: isMobile ? '100%' : undefined }}
      >
        Criar token
      </Button>

      <AiActionsList onUndone={keepFocus} />

      {creating && (
        <CreateKeyDialog
          onClose={() => setCreating(false)}
          onCreated={showToken}
          onAnswerLost={() => { setCreating(false); setAnswerLost(true) }}
        />
      )}
      {token && <TokenDialog token={token} onClose={() => setToken(null)} />}
    </section>
  )
}

function KeyRow({ accessKey: key, onRevoked }: { accessKey: AccessKeyDto; onRevoked: () => void }) {
  const { colors } = useTheme()
  const today = useToday()
  const revokeKey = useRevokeAccessKey()
  const { confirm, confirmDialog } = useConfirm()
  const expired = isExpired(key)

  const revoke = useSingleRun(async () => {
    const yes = await confirm({
      title: 'Revogar token?',
      text: `A IA que usa "${key.name}" perde o acesso ao Ordin na hora. Não é possível reativar o token.`,
      confirmLabel: 'Revogar',
      danger: true,
    })
    if (!yes) return
    try {
      await revokeKey.mutateAsync(key.id)
      toast.success('Token revogado.')
      onRevoked()
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível revogar o token.'))
    }
  })

  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: spacing.md, padding: `${spacing.md} 0`, borderTop: `1px solid ${colors.border}` }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: '13px', color: colors.textSecondary, overflowWrap: 'anywhere' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: colors.textPrimary }}>
          {key.name}{' '}
          <span style={{ fontWeight: 400, color: colors.textSecondary, whiteSpace: 'nowrap' }}>····{key.hint}</span>
        </div>
        <div>{accessOf(key)}</div>
        <div>
          <span style={{ color: expired ? colors.expense : undefined }}>
            {expired ? 'Venceu' : 'Vence'} em {formatLocalDate(key.expiresAt)}
          </span>
          {' · '}<span style={{ whiteSpace: 'nowrap' }}>{lastUse(key, today)}</span>
        </div>
      </div>
      <Button aria-label={`Revogar ${key.name}`} busy={revokeKey.isPending} onClick={() => void revoke()}>
        {revokeKey.isPending ? 'Revogando…' : 'Revogar'}
      </Button>
      {confirmDialog}
    </li>
  )
}
