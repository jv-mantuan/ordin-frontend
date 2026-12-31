import { Link } from 'react-router-dom'
import { StatusMessage } from '../../components/shared/StatusMessage'
import { Spinner } from '../../components/shared/Spinner'
import { TopBar } from '../../components/shared/TopBar'
import { useAccess } from '../../hooks/useAccess'
import { useBreakpoint } from '../../hooks/useBreakpoint'

/** Shown in place of a screen the user has no permission for. The menu, profile and "Sair" stay available. */
export function NoAccessPage() {
  const { isMobile, isTablet } = useBreakpoint()
  const { home, isFetching, refetch } = useAccess()
  const pagePadding = isMobile ? '16px' : isTablet ? '24px' : '30px'

  return (
    <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: pagePadding, paddingBottom: isMobile ? '80px' : pagePadding }}>
      <TopBar title="Sem acesso" />
      {home ? (
        <StatusMessage
          title="Você não tem acesso a esta tela"
          text="Para usá-la, peça a permissão a um administrador do Ordin."
        >
          <Link to={home} className="status-action">Ir para {home === '/' ? 'o Dashboard' : 'Serviços'}</Link>
        </StatusMessage>
      ) : (
        <StatusMessage
          title="Sua conta ainda não tem acesso a nenhuma tela"
          text="Peça a um administrador do Ordin para liberar suas permissões e verifique de novo."
        >
          <button type="button" className="status-action" disabled={isFetching} aria-busy={isFetching} onClick={() => void refetch()}>
            {isFetching ? <><Spinner />Verificando…</> : 'Verificar de novo'}
          </button>
        </StatusMessage>
      )}
    </main>
  )
}
