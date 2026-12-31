import { useCallback, useMemo, useRef, useState } from 'react'
import { ImportDialog } from '../../components/import/ImportDialog'
import { useTransactionsInfinite, useCreateTransaction, useUpdateTransaction, useDeleteTransaction } from '../../hooks/useTransactions'
import { LoadMore } from '../../components/shared/LoadMore'
import { useCategories } from '../../hooks/useCategories'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useButtonStyle } from '../../hooks/useButtonStyle'
import { useConfirm } from '../../hooks/useConfirm'
import { useInputStyle } from '../../hooks/useInputStyle'
import { useSingleRun } from '../../hooks/useSingleRun'
import { usePeriodFilter } from '../../hooks/usePeriodFilter'
import { Button } from '../../components/shared/Button'
import { FilterBar } from '../../components/shared/FilterBar'
import { FilterPills } from '../../components/shared/FilterPills'
import { FormDialog } from '../../components/shared/FormDialog'
import { FormField } from '../../components/shared/FormField'
import { Page } from '../../components/shared/Page'
import { PeriodFilter } from '../../components/shared/PeriodFilter'
import { MoneyInput } from '../../components/shared/MoneyInput'
import { TransactionTable } from '../../components/shared/TransactionTable'
import type { TransactionType } from '../../types/transaction'
import { radius } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { transactionSchema } from '../../schemas/transaction.schema'
import { formatBRL, parseAmount } from '../../lib/money'
import { timeOf, toInstant, todayISO } from '../../lib/date'
import { MAX_DATE, MIN_DATE } from '../../lib/period'
import { transactionRange } from '../../lib/month'
import { transactionsApi } from '../../api/transactions'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import type { TransactionWithCategoryNameDto } from '../../types/transaction'

type Filter = 'all' | TransactionType

export function TransactionsPage() {
  const { colors } = useTheme()
  const { isMobile } = useBreakpoint()
  const inputStyle = useInputStyle()
  const linkStyle = useButtonStyle()
  const { confirm, confirmDialog } = useConfirm()
  const [filter, setFilter] = useState<Filter>('all')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    amount: '',
    type: '0',
    date: '',
    time: '',
    categoryId: '',
  })
  const { range, periodProps } = usePeriodFilter()
  // Both filters are applied by the API; changing one starts a fresh list (new query key).
  const list = useTransactionsInfinite({ ...(filter !== 'all' && { type: filter }), ...transactionRange(range) })
  const transactions = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const isLoading = list.isLoading
  const { fetchNextPage } = list
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const { data: categories = [] } = useCategories()
  const createTransaction = useCreateTransaction()
  const updateTransaction = useUpdateTransaction()
  const deleteTransaction = useDeleteTransaction()
  const queryClient = useQueryClient()
  const timeInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [importFile, setImportFile] = useState<File | null>(null)




  const tabs: { label: string; value: Filter }[] = [
    { label: 'Todos', value: 'all' },
    { label: 'Receitas', value: 0 },
    { label: 'Despesas', value: 1 },
  ]

  const openCreateModal = () => {
    setEditingId(null)
    setFormError(null)
    setFormData({
      name: '',
      amount: '',
      type: '0',
      date: todayISO(),
      time: '',
      categoryId: categories[0]?.id ?? '',
    })
    setIsCreateModalOpen(true)
  }

  const handleEdit = (tx: TransactionWithCategoryNameDto) => {
    setEditingId(tx.id || null)
    setFormError(null)
    setFormData({
      name: tx.name,
      amount: formatBRL(Number(tx.amount)),
      type: String(tx.type),
      date: new Date(tx.date).toISOString().split('T')[0], // Extracting YYYY-MM-DD
      time: timeOf(tx.date),
      categoryId: tx.categoryId || '',
    })
    setIsCreateModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    const name = transactions.find((tx) => tx.id === id)?.name ?? ''
    const yes = await confirm({
      title: 'Excluir transação?',
      text: `"${name}" sairá da lista e dos totais. Não é possível desfazer.`,
      confirmLabel: 'Excluir',
      danger: true,
    })
    if (yes) {
      try {
        await deleteTransaction.mutateAsync(id)
        toast.success('Transação removida com sucesso!')
      } catch {
        toast.error('Erro ao remover transação.')
      }
    }
  }

  const closeCreateModal = () => {
    if (createTransaction.isPending || updateTransaction.isPending) return
    setIsCreateModalOpen(false)
    setFormError(null)
    setEditingId(null)
  }

  const handleSaveTransaction = useSingleRun(async () => {
    // A half-typed time reaches the state as '', the same as a blank one: only the field knows.
    if (timeInput.current?.validity.badInput) {
      setFormError('Complete a hora ou deixe em branco.')
      return
    }

    const parsed = transactionSchema.safeParse({
      name: formData.name.trim(),
      amount: parseAmount(formData.amount),
      type: Number(formData.type),
      date: formData.date,
      time: formData.time,
      categoryId: formData.categoryId,
    })

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Dados inválidos')
      return
    }

    try {
      const { date, time, ...fields } = parsed.data
      const payload = { ...fields, type: fields.type as TransactionType, date: new Date(toInstant(date, time)) }

      // A success message for something that is not on the list would look like a failure.
      const hidden = (filter !== 'all' && filter !== payload.type) || (!!range.from && date < range.from) || (!!range.to && date > range.to)
      const note = hidden ? ' Ela não aparece na lista por causa dos filtros.' : ''

      if (editingId) {
        await updateTransaction.mutateAsync({ id: editingId, data: payload })
        toast.success(`Transação atualizada com sucesso!${note}`)
      } else {
        await createTransaction.mutateAsync(payload)
        toast.success(`Transação criada com sucesso!${note}`)
      }
      closeCreateModal()
    } catch (error) {
      const { message = 'Não foi possível salvar a transação', status } = (error ?? {}) as { message?: string; status?: number }
      // The API answered, so nothing was saved. Without an answer (or with one from the gateway) it may have been.
      if (status !== undefined && status < 502) {
        setFormError(message)
        return
      }

      const payloadDate = new Date(toInstant(parsed.data.date, parsed.data.time)).getTime()
      // Look exactly at the saved instant, not at the latest page: a backdated entry may sit behind
      // hundreds of newer ones.
      const window = { from: new Date(payloadDate).toISOString(), to: new Date(payloadDate + 1).toISOString() }

      try {
        const refreshed = await transactionsApi.getPage({ ...window, limit: 100 }).then((response) => response.data.data.items)
        // An equal transaction that was already on the list is another one, not this save.
        const wasSaved = refreshed.some((transaction) => (
          (editingId ? transaction.id === editingId : !transactions.some((known) => known.id === transaction.id))
          && transaction.name === parsed.data.name
          && Number(transaction.amount) === parsed.data.amount
          && transaction.type === parsed.data.type
          && transaction.categoryId === parsed.data.categoryId
          && new Date(transaction.date).getTime() === payloadDate
        ))

        if (wasSaved) {
          await queryClient.invalidateQueries({ queryKey: ['transactions'] })
          closeCreateModal()
          return
        }
      } catch {
        // Keep the original error message when the recovery check also fails.
      }

      setFormError(message)
    }
  })

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    cursor: 'pointer',
    paddingRight: '36px',
    appearance: 'none',
    WebkitAppearance: 'none',
    MozAppearance: 'none',
    backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23809088' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 14px center',
    backgroundSize: '16px',
  }

  const saving = createTransaction.isPending || updateTransaction.isPending
  const twoCols: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
    columnGap: '12px',
  }

  const createButton = <Button variant="primary" onClick={openCreateModal}>+ Nova transação</Button>
  const spreadsheetActions = (
    <div style={{ display: 'flex', gap: isMobile ? '10px' : '8px' }}>
      <a className="ui-btn" href="/modelo-transacoes.xlsx" download style={{ ...linkStyle, flex: isMobile ? 1 : undefined, textDecoration: 'none' }}>
        Baixar modelo
      </a>
      <Button onClick={() => fileInput.current?.click()} style={{ flex: isMobile ? 1 : undefined }}>Importar planilha</Button>
    </div>
  )

  return (
    <>
      <Page title="Transações" actions={isMobile ? <>{createButton}{spreadsheetActions}</> : <>{spreadsheetActions}{createButton}</>}>
        <FilterBar>
          <PeriodFilter {...periodProps} />
          <FilterPills label="Filtrar transações" options={tabs} value={filter} onChange={setFilter} />
        </FilterBar>

        {list.isError && !list.data ? (
          <div role="alert" style={{ color: colors.expense, fontSize: '14px', padding: '24px 0' }}>
            Não foi possível carregar as transações. Verifique sua conexão e recarregue a página.
          </div>
        ) : (
          <div style={{
            background: colors.bgCard,
            border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow,
            borderRadius: radius.lg,
            overflow: 'hidden',
          }}>
            <TransactionTable
              transactions={transactions}
              isLoading={isLoading}
              emptyTitle={range.from || range.to ? undefined : 'Nenhuma transação encontrada'}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          </div>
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

      <input
        ref={fileInput}
        type="file"
        accept=".xlsx,.csv"
        hidden
        onChange={(event) => {
          setImportFile(event.target.files?.[0] ?? null)
          // Otherwise choosing the same file, now corrected, would not fire this again.
          event.target.value = ''
        }}
      />
      {importFile && <ImportDialog file={importFile} onClose={() => setImportFile(null)} />}
      {confirmDialog}
      {isCreateModalOpen && (
        <FormDialog
          title={editingId ? 'Editar transação' : 'Nova transação'}
          maxWidth={460}
          error={formError}
          isSaving={saving}
          onClose={closeCreateModal}
          onSave={() => void handleSaveTransaction()}
        >
            <FormField label="Descrição">
              <input
                autoFocus
                value={formData.name}
                onChange={(event) => {
                  setFormData((current) => ({ ...current, name: event.target.value }))
                  if (formError) setFormError(null)
                }}
                placeholder="Ex.: Supermercado"
                style={inputStyle}
              />
            </FormField>

            <div style={twoCols}>
              <FormField label="Valor">
                <MoneyInput
                  value={formData.amount}
                  onChange={(amount) => {
                    setFormData((current) => ({ ...current, amount }))
                    if (formError) setFormError(null)
                  }}
                  style={inputStyle}
                />
              </FormField>

              <FormField label="Tipo">
                <select
                  value={formData.type}
                  onChange={(event) => {
                    setFormData((current) => ({ ...current, type: event.target.value }))
                    if (formError) setFormError(null)
                  }}
                  style={selectStyle}
                >
                  <option value="0">Receita</option>
                  <option value="1">Despesa</option>
                </select>
              </FormField>
            </div>

            <div style={twoCols}>
              <FormField label="Data">
                <input
                  type="date"
                  min={MIN_DATE}
                  max={MAX_DATE}
                  value={formData.date}
                  onChange={(event) => {
                    setFormData((current) => ({ ...current, date: event.target.value }))
                    if (formError) setFormError(null)
                  }}
                  style={inputStyle}
                />
              </FormField>

              <FormField label="Hora" hint="opcional">
                <input
                  ref={timeInput}
                  type="time"
                  value={formData.time}
                  onChange={(event) => {
                    setFormData((current) => ({ ...current, time: event.target.value }))
                    if (formError) setFormError(null)
                  }}
                  style={inputStyle}
                />
              </FormField>
            </div>

            <FormField label="Categoria">
              <select
                value={formData.categoryId}
                onChange={(event) => {
                  setFormData((current) => ({ ...current, categoryId: event.target.value }))
                  if (formError) setFormError(null)
                }}
                style={selectStyle}
              >
                <option value="">Selecione</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </FormField>
        </FormDialog>
      )}
    </>
  )
}
