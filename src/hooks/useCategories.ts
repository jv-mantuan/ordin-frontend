import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { categoriesApi } from '../api/categories'
import type { CategoryRequest } from '../types/category'

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => categoriesApi.getAll().then((r) => r.data.data),
  })

export const useCreateCategory = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CategoryRequest) =>
      categoriesApi.create(data).then((r) => r.data.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  })
}

/** Transactions carry the category's name, and deleting a category deletes them: lists and totals change too. */
const refreshCategoriesAndTransactions = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['categories'] }),
    queryClient.invalidateQueries({ queryKey: ['transactions'] }),
  ])

export const useUpdateCategory = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: CategoryRequest }) =>
      categoriesApi.update(id, data).then((r) => r.data.data),
    onSuccess: () => refreshCategoriesAndTransactions(queryClient),
  })
}

export const useDeleteCategory = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => categoriesApi.delete(id),
    onSuccess: () => refreshCategoriesAndTransactions(queryClient),
  })
}
