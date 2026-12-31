import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { transactionsApi } from '../api/transactions'
import type { ImportRow } from '../lib/importRows'
import { createdWithin, createOnce, saveOrFind, type Creation } from '../lib/apiError'
import { monthRange, TRANSACTION_TIME_ZONE } from '../lib/month'
import type { TransactionDto, TransactionFilters, TransactionRequest } from '../types/transaction'

const KEY = ['transactions']

/** Cursor-paginated list; filters are part of the key, so changing them starts a fresh list. */
export const useTransactionsInfinite = (filters: TransactionFilters) =>
  useInfiniteQuery({
    queryKey: [...KEY, 'list', filters],
    queryFn: ({ pageParam }) => transactionsApi.getPage({ ...filters, cursor: pageParam }).then((r) => r.data.data),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

/** Totals for the calendar month of `month`, computed by the API. */
export const useTransactionsSummary = (month: Date) => {
  const { from, to } = monthRange(month)
  const timeZone = TRANSACTION_TIME_ZONE
  return useQuery({
    queryKey: [...KEY, 'summary', from, to, timeZone],
    queryFn: () => transactionsApi.summary({ from, to, timeZone }).then((r) => r.data.data),
  })
}

/** The latest `limit` transactions of the calendar month of `month`. */
export const useRecentTransactions = (month: Date, limit = 5) => {
  const { from, to } = monthRange(month)
  return useQuery({
    queryKey: [...KEY, 'recent', from, to, limit],
    queryFn: () => transactionsApi.getPage({ from, to, limit }).then((r) => r.data.data.items),
  })
}

export const useTransaction = (id: string) =>
  useQuery({
    queryKey: [...KEY, id],
    queryFn: () => transactionsApi.getById(id).then((r) => r.data.data),
    enabled: !!id,
  })

/** Every mutation refreshes lists, summaries and the recent list (same key prefix). */
function useTransactionMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

const isSame = (saved: TransactionDto, data: TransactionRequest) =>
  saved.name === data.name &&
  saved.amount === data.amount &&
  saved.type === data.type &&
  saved.categoryId === data.categoryId &&
  new Date(saved.date).getTime() === data.date.getTime()

/** Looks at the exact instant, newest first: a backdated entry may sit behind hundreds of others in the list. */
async function findCreated({ data, listed }: Creation<TransactionRequest>, elapsed: () => number): Promise<TransactionDto | undefined> {
  const from = data.date.toISOString()
  const to = new Date(data.date.getTime() + 1).toISOString()
  const { data: page, metadata } = (await transactionsApi.getPage({ from, to, limit: 100 })).data
  const isNew = createdWithin(elapsed(), metadata.timestamp)
  return page.items.find((t) => isNew(t) && isSame(t, data) && !listed.has(t.id ?? ''))
}

const updateTransaction = (id: string, data: TransactionRequest) =>
  saveOrFind<TransactionDto>(
    () => transactionsApi.update(id, data).then((r) => r.data.data),
    async () => {
      const current = (await transactionsApi.getById(id)).data.data
      return isSame(current, data) ? current : undefined
    },
  )

const createTransaction = createOnce<TransactionRequest, TransactionDto>({
  create: (data) => transactionsApi.create(data).then((r) => r.data.data),
  update: updateTransaction,
  find: findCreated,
})

export const useCreateTransaction = () => useTransactionMutation(createTransaction)

export const useUpdateTransaction = () =>
  useTransactionMutation(({ id, data }: { id: string; data: TransactionRequest }) => updateTransaction(id, data))

/** Refreshes even after a failure: without an answer, it may have been saved. */
export const useImportTransactions = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rows: ImportRow[]) => transactionsApi.import({ dryRun: false, rows }).then((r) => r.data.data),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: KEY })
      void queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
  })
}

export const useDeleteTransaction = () => useTransactionMutation((id: string) => transactionsApi.delete(id))
