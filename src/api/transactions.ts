import client, { type ApiResponse } from './client'
import type { Page, PageParams } from '../types/page'
import type { ImportRequest, ImportResult } from '../types/transactionImport'
import type {
  TransactionDto,
  TransactionFilters,
  TransactionRequest,
  TransactionsSummary,
  TransactionWithCategoryNameDto,
} from '../types/transaction'

export const transactionsApi = {
  getPage: (params: TransactionFilters & PageParams) =>
    client.get<ApiResponse<Page<TransactionWithCategoryNameDto>>>('/v1/transactions', { params }),

  summary: (params: { from: string; to: string; timeZone: string }) =>
    client.get<ApiResponse<TransactionsSummary>>('/v1/transactions/summary', { params }),

  getById: (id: string) =>
    client.get<ApiResponse<TransactionWithCategoryNameDto>>(`/v1/transactions/${id}`),

  /** `id` is chosen here: sent again, it returns the same record. */
  create: (data: TransactionRequest & { id: string }) =>
    client.post<ApiResponse<TransactionDto>>('/v1/transactions', data),

  import: (data: ImportRequest) =>
    client.post<ApiResponse<ImportResult>>('/v1/transactions/import', data),

  update: (id: string, data: TransactionRequest) =>
    client.put<ApiResponse<TransactionDto>>(`/v1/transactions/${id}`, data),

  delete: (id: string) =>
    client.delete(`/v1/transactions/${id}`),
}
