import { useCallback, useId } from 'react'
import { toast } from 'react-toastify'
import { Button } from '../../components/shared/Button'
import { CardTitle } from '../../components/shared/CardTitle'
import { LoadMore } from '../../components/shared/LoadMore'
import { useTheme } from '../../context/ThemeContext'
import { useAiActionsInfinite, useUndoAiAction } from '../../hooks/useAiAccess'
import { useConfirm } from '../../hooks/useConfirm'
import { useSingleRun } from '../../hooks/useSingleRun'
import { errorMessage } from '../../lib/apiError'
import { formatLocalDateTime } from '../../lib/date'
import { spacing } from '../../theme'
import type { AiActionDto } from '../../types/aiAccess'
import { OutdatedNotice } from './OutdatedNotice'

const isCreation = ({ kind }: AiActionDto) => kind.startsWith('create_') || kind === 'import_transactions'

/** What the assistants did, latest first, each with a way back. `keepFocus` is for when the pressed button goes away. */
export function AiActionsList({ keepFocus }: { keepFocus: () => void }) {
  const { colors } = useTheme()
  const list = useAiActionsInfinite()
  const actions = list.data?.pages.flatMap((p) => p.items) ?? []
  const { fetchNextPage } = list
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const retry = async () => {
    if ((await list.refetch()).isSuccess) keepFocus()
  }

  const message = { fontSize: '14px', lineHeight: 1.6, color: colors.textSecondary }
  return (
    <div style={{ marginTop: spacing.xl, paddingTop: spacing.xl, borderTop: `1px solid ${colors.border}` }}>
      <div style={{ marginBottom: spacing.sm }}><CardTitle title="Últimas ações da IA" /></div>
      {list.data ? (
        <>
          {list.isRefetchError && (
            <OutdatedNotice
              text="Não foi possível atualizar as ações da IA."
              isFetching={list.isFetching}
              onRetry={() => void retry()}
            />
          )}
          <p style={message}>
            {actions.length > 0
              ? 'Você pode desfazer cada uma por 30 dias.'
              : 'Nenhuma ação ainda. O que a IA criar, alterar ou excluir aparece aqui, e você pode desfazer por 30 dias.'}
          </p>
          {actions.length > 0 && (
            <ul aria-label="Últimas ações da IA" style={{ listStyle: 'none', marginTop: spacing.md }}>
              {actions.map((action) => <ActionRow key={action.id} action={action} keepFocus={keepFocus} />)}
            </ul>
          )}
          <LoadMore
            hasNextPage={list.hasNextPage}
            isFetching={list.isFetchingNextPage}
            hasError={list.isFetchNextPageError}
            onLoadMore={loadMore}
          />
        </>
      ) : list.isError ? (
        <p role="alert" style={{ ...message, color: colors.expense }}>
          Não foi possível carregar as ações. Verifique sua conexão e recarregue a página.
        </p>
      ) : (
        <p role="status" style={message}>Carregando ações…</p>
      )}
    </div>
  )
}

function ActionRow({ action, keepFocus }: { action: AiActionDto; keepFocus: () => void }) {
  const { colors } = useTheme()
  const summaryId = useId()
  const undoAction = useUndoAiAction()
  const { confirm, confirmDialog } = useConfirm()

  const undo = useSingleRun(async () => {
    const yes = await confirm({
      title: 'Desfazer esta ação?',
      // The consequence first: on a phone, a long summary goes past the end of the dialog.
      text: `${
        isCreation(action) ? 'O que ela criou será excluído' : 'Os dados voltam a ser como eram antes dela'
      }, e não dá para refazer. Ação: ${action.summary}`,
      danger: isCreation(action),
      confirmLabel: 'Desfazer',
    })
    if (!yes) return
    try {
      await undoAction.mutateAsync(action.id)
      toast.success('Ação desfeita.')
      keepFocus()
    } catch (error) {
      toast.error(errorMessage(error, 'Não foi possível desfazer a ação.'))
    }
  })

  return (
    <li style={{ padding: `${spacing.md} 0`, borderTop: `1px solid ${colors.border}` }}>
      <div id={summaryId} style={{ fontSize: '14px', color: colors.textPrimary, overflowWrap: 'anywhere' }}>{action.summary}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: `${spacing.xs} ${spacing.md}`, marginTop: spacing.xs }}>
        <div style={{ flex: '1 1 180px', minWidth: 0, fontSize: '13px', color: colors.textSecondary, overflowWrap: 'anywhere' }}>
          <div>{formatLocalDateTime(action.doneAt)} · {action.keyName}</div>
          {action.undoneAt && <div>Desfeita em {formatLocalDateTime(action.undoneAt)}</div>}
        </div>
        {action.canUndo && (
          <Button aria-describedby={summaryId} busy={undoAction.isPending} onClick={() => void undo()}>
            {undoAction.isPending ? 'Desfazendo…' : 'Desfazer'}
          </Button>
        )}
      </div>
      {confirmDialog}
    </li>
  )
}
