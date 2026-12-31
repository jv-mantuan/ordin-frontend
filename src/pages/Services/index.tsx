import { useCallback, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { Button } from '../../components/shared/Button'
import { FilterBar } from '../../components/shared/FilterBar'
import { FilterPills } from '../../components/shared/FilterPills'
import { Page } from '../../components/shared/Page'
import { ServiceSummaryCard } from '../../components/shared/ServiceSummaryCard'
import { ServiceList, type BusyRow, type RowAction } from '../../components/shared/ServiceList'
import { ServiceFormModal } from '../../components/shared/ServiceFormModal'
import { LoadMore } from '../../components/shared/LoadMore'
import { PeriodFilter } from '../../components/shared/PeriodFilter'
import {
  useCancelService,
  useCompleteService,
  useCompleteServicesByDate,
  useCreateService,
  useReopenService,
  useServicesInfinite,
  useServicesSummary,
  useUpdateService,
} from '../../hooks/useServices'
import { errorMessage } from '../../lib/apiError'
import { newDraft, type Draft } from '../../lib/createOnce'
import { todayISO } from '../../lib/date'
import { isInRange } from '../../lib/period'
import { useConfirm } from '../../hooks/useConfirm'
import { usePeriodFilter } from '../../hooks/usePeriodFilter'
import { useToday } from '../../hooks/useToday'
import type { ServiceDto, ServiceRequest, ServiceStatus } from '../../types/service'

type Filter = ServiceStatus | 'all'

const FILTERS: { value: Filter; label: string; empty: string }[] = [
  { value: 'scheduled', label: 'Agendados', empty: 'Nenhum serviço agendado. Cadastre um em "Novo serviço".' },
  { value: 'completed', label: 'Concluídos', empty: 'Nenhum serviço concluído ainda.' },
  { value: 'cancelled', label: 'Cancelados', empty: 'Nenhum serviço cancelado.' },
  { value: 'all', label: 'Todos', empty: 'Você ainda não cadastrou serviços.' },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function ServicesPage() {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const { confirm, confirmDialog } = useConfirm()
  const [filter, setFilter] = useState<Filter>('scheduled')
  const { range, periodProps } = usePeriodFilter()
  const [modal, setModal] = useState<{ service: ServiceDto } | { service: null; draft: Draft } | null>(null)
  const [busy, setBusy] = useState<BusyRow | null>(null)

  const createService = useCreateService()
  const updateService = useUpdateService()
  const completeService = useCompleteService()
  const cancelService = useCancelService()
  const reopenService = useReopenService()
  const completeByDate = useCompleteServicesByDate()

  const today = useToday()
  // Filter and order are applied by the API; switching the filter starts a fresh list (new query key).
  const list = useServicesInfinite(filter === 'all' ? undefined : filter, range)
  const services = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const { fetchNextPage } = list
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  // Every number comes from the API over all services, never from the pages loaded so far.
  const summary = useServicesSummary(today, range)
  const todayCount = summary.data?.todayScheduled ?? 0

  const runAction = async (
    s: ServiceDto,
    action: RowAction,
    fn: (id: string) => Promise<unknown>,
    success: string,
    fallback: string,
  ) => {
    setBusy({ id: s.id, action })
    try {
      await fn(s.id)
      toast.success(success)
    } catch (e) {
      toast.error(errorMessage(e, fallback))
    } finally {
      setBusy(null)
    }
  }

  const handleSubmit = async (data: ServiceRequest) => {
    if (!modal) return
    const editing = modal.service
    // A success message for something that is not on the list would look like a failure.
    const status = editing?.status ?? 'scheduled'
    const hidden = (filter !== 'all' && filter !== status) || !isInRange(data.date, range)
    const note = hidden ? ' Ele não aparece na lista por causa dos filtros.' : ''
    if (modal.service) {
      await updateService.mutateAsync({ id: modal.service.id, data })
      toast.success(`Serviço atualizado com sucesso!${note}`)
    } else {
      await createService.mutateAsync({ data, draft: modal.draft })
      toast.success(`Serviço criado com sucesso!${note}`)
    }
    setModal(null)
  }

  const handleCompleteToday = async () => {
    if (todayCount === 0) {
      toast.info('Nenhum serviço agendado para hoje.')
      return
    }
    const yes = await confirm({
      title: 'Concluir serviços de hoje?',
      text: todayCount === 1 ? 'O serviço agendado para hoje será concluído.' : `Os ${todayCount} serviços agendados para hoje serão concluídos.`,
      confirmLabel: 'Concluir',
      cancelLabel: 'Voltar',
    })
    if (!yes) return
    try {
      // The date is taken at click time: never trust a "today" captured before midnight.
      const { completed } = await completeByDate.mutateAsync(todayISO())
      if (completed === 0) toast.info('Nenhum serviço de hoje estava agendado.')
      else toast.success(plural(completed, 'serviço concluído', 'serviços concluídos'))
    } catch (e) {
      toast.error(errorMessage(e, 'Não foi possível concluir os serviços de hoje.'))
    }
  }

  const actions = (
    <>
      <Button variant="primary" onClick={() => setModal({ service: null, draft: newDraft(services.map((s) => s.id)) })} style={{ order: isMobile ? 0 : 1 }}>
        + Novo serviço
      </Button>
      <Button
        onClick={() => void handleCompleteToday()}
        disabled={todayCount === 0}
        busy={completeByDate.isPending}
        title={todayCount === 0 ? 'Nenhum serviço agendado para hoje' : undefined}
        style={{ color: todayCount ? colors.textPrimary : colors.textSecondary }}
      >
        {completeByDate.isPending ? 'Concluindo…' : 'Concluir serviços de hoje'}
        <span
          aria-label={`(${todayCount})`}
          style={{
            minWidth: '22px', height: '22px', padding: '0 6px', borderRadius: radius.full,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '12px', fontWeight: 600, fontVariantNumeric: 'tabular-nums',
            background: todayCount ? colors.incomeSubtle : colors.bgCardElevated,
            color: todayCount ? colors.accentGreenBright : colors.textSecondary,
          }}
        >
          {todayCount}
        </span>
      </Button>
    </>
  )

  return (
    <>
      <Page title="Serviços" actions={actions}>
          <ServiceSummaryCard metrics={summary.data ?? null} />
          {summary.isError && (
            <div role="alert" style={{ color: colors.expense, fontSize: '13px', margin: '-12px 0 20px' }}>
              Não foi possível carregar o resumo. Os valores acima aparecem quando a conexão voltar.
            </div>
          )}

          <FilterBar>
            <PeriodFilter {...periodProps} />
            <FilterPills label="Filtrar serviços" options={FILTERS} value={filter} onChange={setFilter} />
          </FilterBar>

          {list.isError && !list.data ? (
            <div role="alert" style={{ color: colors.expense, fontSize: '14px', padding: '24px 0' }}>
              Não foi possível carregar os serviços. Verifique sua conexão e recarregue a página.
            </div>
          ) : (
            <ServiceList
              services={services}
              today={today}
              isLoading={list.isLoading}
              emptyText={range.from || range.to ? 'Nenhum serviço neste período.' : FILTERS.find((f) => f.value === filter)!.empty}
              busy={busy}
              onEdit={(s) => setModal({ service: s })}
              onComplete={(s) => void runAction(s, 'complete', completeService.mutateAsync, 'Serviço concluído!', 'Não foi possível concluir o serviço.')}
              onReopen={(s) => void runAction(s, 'reopen', reopenService.mutateAsync, 'Serviço reaberto.', 'Não foi possível reabrir o serviço.')}
              onCancel={async (s) => {
                const yes = await confirm({
                  title: 'Cancelar serviço?',
                  text: `"${s.name}" irá para Cancelados. Você pode reabri-lo depois.`,
                  confirmLabel: 'Cancelar serviço',
                  cancelLabel: 'Voltar',
                  danger: true,
                })
                if (!yes) return
                void runAction(s, 'cancel', cancelService.mutateAsync, 'Serviço cancelado.', 'Não foi possível cancelar o serviço.')
              }}
            />
          )}
          {list.data && (
            <LoadMore
              hasNextPage={!!list.hasNextPage}
              isFetching={list.isFetchingNextPage}
              hasError={list.isFetchNextPageError}
              onLoadMore={loadMore}
            />
          )}
      </Page>

      {confirmDialog}
      {modal && (
        <ServiceFormModal
          service={modal.service}
          isSaving={createService.isPending || updateService.isPending}
          onClose={() => setModal(null)}
          onSubmit={handleSubmit}
        />
      )}

      <style>{`
        .svc-row:hover td { background: ${colors.bgCardElevated}; }
      `}</style>
    </>
  )
}
