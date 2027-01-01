import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accessKeysApi, aiActionsApi } from '../api/aiAccess'
import type { AccessKeyRequest, CreatedAccessKey } from '../types/aiAccess'

const KEYS = ['access-keys']
const ACTIONS = ['ai-actions']
const ACTIONS_PER_PAGE = 10
/** The assistant works outside the app: coming back from the chat must show what it has just done. */
const ALWAYS_STALE = 0

export const useAccessKeys = () =>
  useQuery({
    queryKey: KEYS,
    queryFn: () => accessKeysApi.getAll().then((r) => r.data.data),
    staleTime: ALWAYS_STALE,
  })

/**
 * Hands the token to `onCreated` instead of returning it: the result of a mutation stays in TanStack's
 * memory for minutes, and the token must only exist in the dialog that shows it.
 */
export const useCreateAccessKey = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ data, onCreated }: { data: AccessKeyRequest; onCreated: (key: CreatedAccessKey) => void }) => {
      onCreated((await accessKeysApi.create(data)).data.data)
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: KEYS }) },
  })
}

export const useRevokeAccessKey = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => accessKeysApi.revoke(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEYS }),
  })
}

export const useAiActionsInfinite = () =>
  useInfiniteQuery({
    queryKey: ACTIONS,
    queryFn: ({ pageParam }) => aiActionsApi.getPage({ limit: ACTIONS_PER_PAGE, cursor: pageParam }).then((r) => r.data.data),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: ALWAYS_STALE,
  })

/** An action can have changed anything the assistant reaches. */
export const useUndoAiAction = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => aiActionsApi.undo(id).then((r) => r.data.data),
    onSuccess: () =>
      Promise.all(
        [ACTIONS, ['transactions'], ['categories'], ['services'], ['users']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  })
}
