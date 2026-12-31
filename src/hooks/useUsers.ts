import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { usersApi } from '../api/users'
import { withPermission } from '../lib/access'
import type { Page } from '../types/page'
import type { Permission, UserDto } from '../types/user'

const KEY = ['users']
const PERMISSIONS_KEY = ['permissions']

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
    // One at a time, in order: the API replaces the whole set, so each change must start from the
    // result of the previous one, not from what was on the screen when the switch was pressed.
    scope: { id: 'permissions' },
    mutationKey: PERMISSIONS_KEY,
    mutationFn: ({ user, permission, on }: { user: UserDto; permission: Permission; on: boolean }) => {
      const saved = queryClient.getQueryData<InfiniteData<Page<UserDto>>>(KEY)
      const current = saved?.pages.flatMap((p) => p.items).find((u) => u.id === user.id) ?? user
      return usersApi.updatePermissions(user.id, withPermission(current.permissions, permission, on)).then((r) => r.data.data)
    },
    // The response is the saved user: put it in place so the switches never flash the old value.
    onSuccess: async (saved) => {
      // A list requested before this change would arrive later and undo it, here and in the next change.
      await queryClient.cancelQueries({ queryKey: KEY })
      queryClient.setQueryData<InfiniteData<Page<UserDto>>>(KEY, (data) =>
        data && {
          ...data,
          pages: data.pages.map((p) => ({ ...p, items: p.items.map((u) => (u.id === saved.id ? saved : u)) })),
        },
      )
    },
    onSettled: () => {
      // Last one in the queue: make up for the canceled requests.
      if (queryClient.isMutating({ mutationKey: PERMISSIONS_KEY }) === 1) void queryClient.invalidateQueries({ queryKey: KEY })
    },
  })
}
