import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { transactionsApi } from '../api/transactions'
import { createdWithin, createOnce, saveOrFind } from '../lib/apiError'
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

interface Creation {
  data: TransactionRequest
  /** Ids on the list when the form was opened: an equal record the person could already see is another one. */
  listed: ReadonlySet<string | undefined>
}

const isSame = (saved: TransactionDto, data: TransactionRequest) =>
  saved.name === data.name &&
  saved.amount === data.amount &&
  saved.type === data.type &&
  saved.categoryId === data.categoryId &&
  new Date(saved.date).getTime() === data.date.getTime()

/** Looks at the exact instant, newest first: a backdated entry may sit behind hundreds of others in the list. */
async function findCreated({ data, listed }: Creation, elapsed: () => number): Promise<TransactionDto | undefined> {
  const from = data.date.toISOString()
  const to = new Date(data.date.getTime() + 1).toISOString()
  const { data: page, metadata } = (await transactionsApi.getPage({ from, to, limit: 100 })).data
  const isNew = createdWithin(elapsed(), metadata.timestamp)
  return page.items.find((t) => isNew(t) && isSame(t, data) && !listed.has(t.id))
}

export const useCreateTransaction = () =>
  useTransactionMutation((creation: Creation) =>
    createOnce<TransactionDto>(
      'transactions',
      creation.data,
      () => transactionsApi.create(creation.data).then((r) => r.data.data),
      (elapsed) => findCreated(creation, elapsed),
    ),
  )

export const useUpdateTransaction = () =>
  useTransactionMutation(({ id, data }: { id: string; data: TransactionRequest }) =>
    saveOrFind<TransactionDto>(
      () => transactionsApi.update(id, data).then((r) => r.data.data),
      async () => {
        const current = (await transactionsApi.getById(id)).data.data
        return isSame(current, data) ? current : undefined
      },
    ),
  )

export const useDeleteTransaction = () => useTransactionMutation((id: string) => transactionsApi.delete(id))
