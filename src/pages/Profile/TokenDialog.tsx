import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MCP_URL } from '../../api/aiAccess'
import { Button } from '../../components/shared/Button'
import { Dialog } from '../../components/shared/Dialog'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { radius, spacing } from '../../theme'

/** Longer than the gap of a double press. */
const SETTLE_MS = 500

/** Without the token on purpose: this goes in the conversation. */
const MUSE_TEXT = `Crie um conector personalizado para este servidor MCP:
Nome: Ordin
Transporte: streamable HTTP remoto
URL: ${MCP_URL}
Autenticação: cabeçalho Authorization: Bearer <token>
Peça o token pelo campo seguro de credenciais, não pelo chat.
Antes de confirmar qualquer alteração ou exclusão, mostre o resumo e espere meu sim.`

/** Shows a new token, the only time it can be seen: neither Esc nor a press outside closes it. */
export function TokenDialog({ token, onClose }: { token: string; onClose: () => void }) {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  // "Fechar" appears where "Criar token" was: the second half of a double press would lose the token.
  const [settling, setSettling] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettling(false), SETTLE_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const text = { fontSize: '14px', lineHeight: 1.6, color: colors.textSecondary }
  return (
    <Dialog
      title="Token criado"
      maxWidth={520}
      onClose={() => {}}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button disabled={settling} onClick={onClose} style={{ flex: isMobile ? 1 : undefined }}>Fechar</Button>
        </div>
      }
    >
      <p style={{ ...text, color: colors.textPrimary, marginBottom: spacing.md }}>
        Copie o token agora: depois de fechar, não dá para vê-lo de novo.
      </p>
      <CopyField text={token} copyLabel="Copiar token" autoFocus />
      <p style={{ ...text, marginTop: spacing.md }}>
        Cole o token só no campo seguro de credenciais da IA, nunca na conversa. Quem tiver o token acessa seus dados.
      </p>

      <Instructions title="No Muse">
        <p style={{ ...text, marginBottom: spacing.sm }}>Envie este texto na conversa. O Muse pede o token em seguida.</p>
        <CopyField text={MUSE_TEXT} copyLabel="Copiar texto" />
      </Instructions>
      <Instructions title="Em outras IAs">
        <p style={{ ...text, marginBottom: spacing.sm }}>
          Crie um conector MCP com este endereço e o cabeçalho{' '}
          <span style={{ color: colors.textPrimary, overflowWrap: 'anywhere' }}>{'Authorization: Bearer <token>'}</span>.
        </p>
        <CopyField text={MCP_URL} copyLabel="Copiar endereço" />
      </Instructions>
    </Dialog>
  )
}

function Instructions({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme()
  return (
    <section style={{ marginTop: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm, borderTop: `1px solid ${colors.border}` }}>
      <h3 style={{ marginBottom: spacing.xs, fontSize: '14px', fontWeight: 600, color: colors.textPrimary }}>{title}</h3>
      {children}
    </section>
  )
}

/** A text to take elsewhere. If the browser refuses to copy, it is left selected for the person to do it. */
function CopyField({ text, copyLabel, autoFocus }: { text: string; copyLabel: string; autoFocus?: boolean }) {
  const { colors } = useTheme()
  const textRef = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)

  const copy = async () => {
    try {
      // `clipboard` does not exist outside HTTPS: that lands in the catch too.
      await navigator.clipboard.writeText(text)
      setResult('copied')
    } catch {
      if (textRef.current) window.getSelection()?.selectAllChildren(textRef.current)
      setResult('failed')
    }
  }

  return (
    <div>
      <div
        ref={textRef}
        style={{
          padding: '10px 14px',
          background: colors.bgSurface,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          fontSize: '14px',
          color: colors.textPrimary,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {text}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm }}>
        <Button autoFocus={autoFocus} variant={autoFocus ? 'primary' : 'secondary'} onClick={() => void copy()} style={{ flexShrink: 0 }}>{copyLabel}</Button>
        <span role="status" style={{ minWidth: 0, fontSize: '13px', color: result === 'failed' ? colors.expense : colors.textSecondary }}>
          {result === 'copied' && 'Copiado'}
          {result === 'failed' && 'Não foi possível copiar. O texto está selecionado: copie-o você mesmo.'}
        </span>
      </div>
    </div>
  )
}
