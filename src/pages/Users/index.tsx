import { useCallback, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { LoadMore } from '../../components/shared/LoadMore'
import { Switch } from '../../components/shared/Switch'
import { TopBar } from '../../components/shared/TopBar'
import { useTheme } from '../../context/ThemeContext'
import { useAccess } from '../../hooks/useAccess'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useUpdatePermissions, useUsersInfinite } from '../../hooks/useUsers'
import { hasPermission } from '../../lib/access'
import { radius, spacing } from '../../theme'
import type { Permission, UserDto } from '../../types/user'

const PERMISSIONS: { value: Permission; label: string; description: string }[] = [
  { value: 'basic', label: 'Básico', description: 'Dashboard, Transações e Categorias' },
  { value: 'services', label: 'Serviços', description: 'Área de serviços' },
  { value: 'master', label: 'Master', description: 'Todas as telas e os usuários' },
]

const errorMessage = (e: unknown) =>
  typeof e === 'object' && e !== null && 'message' in e && e.message
    ? String(e.message)
    : 'Não foi possível salvar as permissões.'

export function UsersPage() {
  const { colors } = useTheme()
  const { isMobile, isTablet } = useBreakpoint()
  const { me } = useAccess()
  const list = useUsersInfinite()
  const users = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const { fetchNextPage } = list
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const update = useUpdatePermissions()
  const [savingId, setSavingId] = useState<string | null>(null)

  const toggle = async (user: UserDto, permission: Permission, on: boolean) => {
    if (permission === 'master' && on) {
      if (!confirm(`Tornar ${user.name} master? Essa pessoa poderá abrir todas as telas e mudar as permissões de todos.`)) return
    }
    const permissions = on ? [...user.permissions, permission] : user.permissions.filter((p) => p !== permission)
    setSavingId(user.id)
    try {
      await update.mutateAsync({ id: user.id, permissions })
      toast.success(`Permissões de ${user.name} atualizadas.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSavingId(null)
    }
  }

  const pagePadding = isMobile ? '16px' : isTablet ? '24px' : '30px'
  const columns = `minmax(0, 1fr) repeat(3, ${isTablet ? '112px' : '150px'})`

  const renderSwitch = (user: UserDto, { value, label }: (typeof PERMISSIONS)[number]) => {
    const isSelf = user.id === me?.id
    const impliedByMaster = value !== 'master' && user.permissions.includes('master')
    const ownMaster = isSelf && value === 'master'
    return (
      <Switch
        checked={hasPermission(user.permissions, value)}
        label={`${label} para ${user.name}`}
        disabled={savingId !== null || impliedByMaster || ownMaster}
        title={
          impliedByMaster ? 'Incluído no Master' : ownMaster ? 'Você não pode remover o seu próprio acesso master' : undefined
        }
        onChange={(on) => void toggle(user, value, on)}
      />
    )
  }

  return (
    <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>
      <div className="animate-fade" style={{ padding: pagePadding, paddingBottom: isMobile ? '80px' : pagePadding, minWidth: 0 }}>
        <TopBar title="Usuários" />

        {list.isError && !list.data ? (
          <div role="alert" style={{ color: colors.expense, fontSize: '14px', padding: `${spacing.xl} 0` }}>
            Não foi possível carregar os usuários. Verifique sua conexão e recarregue a página.
          </div>
        ) : list.isLoading ? (
          <div role="status" style={{ color: colors.textSecondary, fontSize: '14px', padding: `${spacing.xl} 0` }}>
            Carregando usuários…
          </div>
        ) : (
          <div
            style={{
              background: colors.bgCard,
              border: `1px solid ${colors.cardBorder}`,
              boxShadow: colors.cardShadow,
              borderRadius: radius.xl,
              overflow: 'hidden',
            }}
          >
            {!isMobile && (
              <div
                aria-hidden="true"
                style={{
                  display: 'grid',
                  gridTemplateColumns: columns,
                  gap: spacing.sm,
                  padding: `${spacing.lg} ${spacing.xl}`,
                  borderBottom: `1px solid ${colors.border}`,
                  fontSize: '12px',
                  color: colors.textSecondary,
                }}
              >
                <span style={{ alignSelf: 'end' }}>Usuário</span>
                {PERMISSIONS.map((p) => (
                  <span key={p.value} style={{ textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: colors.textPrimary }}>{p.label}</span>
                    {p.description}
                  </span>
                ))}
              </div>
            )}
            <ul aria-label="Usuários" style={{ listStyle: 'none' }}>
              {users.map((user, i) => (
                <li
                  key={user.id}
                  aria-busy={savingId === user.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : columns,
                    alignItems: 'center',
                    gap: spacing.sm,
                    padding: isMobile ? spacing.lg : `${spacing.md} ${spacing.xl}`,
                    borderTop: i > 0 ? `1px solid ${colors.border}` : 'none',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: colors.textPrimary, overflowWrap: 'anywhere' }}>
                      {user.name}
                      {user.id === me?.id && <span style={{ fontWeight: 400, color: colors.textSecondary }}> (você)</span>}
                    </div>
                    <div style={{ fontSize: '13px', color: colors.textSecondary, overflowWrap: 'anywhere' }}>{user.email}</div>
                  </div>
                  {PERMISSIONS.map((p) =>
                    isMobile ? (
                      <div key={p.value} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
                        <div aria-hidden="true" style={{ minWidth: 0, fontSize: '12px', color: colors.textSecondary }}>
                          <span style={{ display: 'block', fontSize: '13px', fontWeight: 500, color: colors.textPrimary }}>{p.label}</span>
                          {p.description}
                        </div>
                        {renderSwitch(user, p)}
                      </div>
                    ) : (
                      <div key={p.value} style={{ display: 'flex', justifyContent: 'center' }}>{renderSwitch(user, p)}</div>
                    ),
                  )}
                </li>
              ))}
            </ul>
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
      </div>
    </main>
  )
}
