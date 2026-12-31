import { useQuery } from '@tanstack/react-query'
import { usersApi } from '../api/users'
import { useAuth } from '../context/AuthContext'
import { hasPermission, homePath, ME_KEY } from '../lib/access'
import type { Permission } from '../types/user'

/**
 * What the signed-in user can open, as decided by the API (which enforces it on every request;
 * this only keeps the UI in step). Refetched when the tab regains focus and after a permission 403.
 */
export function useAccess() {
  const { user } = useAuth()
  const { data: me, isError, isFetching, refetch } = useQuery({
    // Per account: another user signing in on this tab never inherits the previous permissions.
    queryKey: [...ME_KEY, user?.id],
    queryFn: () => usersApi.me().then((r) => r.data.data),
    enabled: !!user,
  })
  const permissions = me?.permissions ?? []

  return {
    me,
    /** Permissions are unknown because the first load failed. */
    failed: isError && !me,
    isFetching,
    refetch,
    can: (permission: Permission) => hasPermission(permissions, permission),
    /** First screen the user can open; null when there is none. */
    home: homePath(permissions),
  }
}
