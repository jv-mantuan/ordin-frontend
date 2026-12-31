import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { usersApi } from '../api/users'
import type { Page } from '../types/page'
import type { Permission, UserDto } from '../types/user'

const KEY = ['users']

export const useUsersInfinite = () =>
  useInfiniteQuery({
    queryKey: KEY,
    queryFn: ({ pageParam }) => usersApi.getPage({ cursor: pageParam }).then((r) => r.data.data),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

export const useUpdatePermissions = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: Permission[] }) =>
      usersApi.updatePermissions(id, permissions).then((r) => r.data.data),
    // The response is the saved user: put it in place so the switches never flash the old value.
    onSuccess: (saved) =>
      queryClient.setQueryData<InfiniteData<Page<UserDto>>>(KEY, (data) =>
        data && {
          ...data,
          pages: data.pages.map((p) => ({ ...p, items: p.items.map((u) => (u.id === saved.id ? saved : u)) })),
        },
      ),
  })
}
