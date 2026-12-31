import { Link } from 'react-router-dom'
import { StatusMessage } from '../../components/shared/StatusMessage'
import { Spinner } from '../../components/shared/Spinner'
import { Page } from '../../components/shared/Page'
import { useAccess } from '../../hooks/useAccess'

/** Shown in place of a screen the user has no permission for. The menu, profile and "Sair" stay available. */
export function NoAccessPage() {
  const { home, isFetching, refetch } = useAccess()

  return (
    <Page title="Sem acesso">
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
    </Page>
  )
}
