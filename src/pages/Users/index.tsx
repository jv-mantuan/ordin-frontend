import { Fragment, useCallback, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { LoadMore } from '../../components/shared/LoadMore'
import { Switch } from '../../components/shared/Switch'
import { SwitchPill } from '../../components/shared/SwitchPill'
import { Page } from '../../components/shared/Page'
import { useTheme } from '../../context/ThemeContext'
import { useAccess } from '../../hooks/useAccess'
import { useConfirm } from '../../hooks/useConfirm'
import { useElementWidth } from '../../hooks/useElementWidth'
import { useUpdatePermissions, useUsersInfinite } from '../../hooks/useUsers'
import { errorMessage } from '../../lib/apiError'
import { hasPermission, withPermission } from '../../lib/access'
import { radius, spacing } from '../../theme'
import type { Permission, UserDto } from '../../types/user'

const PERMISSIONS: { value: Permission; label: string; description: string }[] = [
  { value: 'basic', label: 'Básico', description: 'Dashboard, Transações e Categorias' },
  { value: 'services', label: 'Serviços', description: 'Área de serviços' },
  { value: 'master', label: 'Master', description: 'Todas as telas e os usuários' },
]

interface Change {
  userId: string
  permission: Permission
  on: boolean
}

/** Below this the switch columns squeeze the name, so the three permissions go below it. */
const TABLE_MIN_WIDTH = 600

export function UsersPage() {
  const { colors } = useTheme()
  const { me } = useAccess()
  const list = useUsersInfinite()
  const users = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const { fetchNextPage } = list
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const update = useUpdatePermissions()
  const { confirm, confirmDialog } = useConfirm()
  /** Changes still being saved, in order. The switches already show them, so a second press undoes the first. */
  const [saving, setSaving] = useState<Change[]>([])

  const toggle = async (user: UserDto, permission: Permission, on: boolean) => {
    if (permission === 'master' && on) {
      const yes = await confirm({
        title: 'Dar acesso master?',
        text: `${user.name} (${user.email}) poderá abrir todas as telas e mudar as permissões de todos.`,
        confirmLabel: 'Tornar master',
      })
      if (!yes) return
    }
    const change = { userId: user.id, permission, on }
    setSaving((changes) => [...changes, change])
    try {
      await update.mutateAsync({ user, permission, on })
      toast.success(`Permissões de ${user.name} atualizadas.`)
    } catch (e) {
      toast.error(errorMessage(e, 'Não foi possível salvar as permissões.'))
    } finally {
      setSaving((changes) => changes.filter((c) => c !== change))
    }
  }

  const [listRef, width] = useElementWidth<HTMLDivElement>()
  const narrow = width < TABLE_MIN_WIDTH
  const columns = 'minmax(200px, 1fr) repeat(3, minmax(104px, 150px))'

  const renderSwitch = (user: UserDto, { value, label }: (typeof PERMISSIONS)[number]) => {
    const isSelf = user.id === me?.id
    const permissions = saving
      .filter((c) => c.userId === user.id)
      .reduce((granted, c) => withPermission(granted, c.permission, c.on), user.permissions)
    const impliedByMaster = value !== 'master' && permissions.includes('master')
    const ownMaster = isSelf && value === 'master'
    const props = {
      checked: hasPermission(permissions, value),
      label: `${label} para ${user.name}`,
      disabled: impliedByMaster || ownMaster,
      title: impliedByMaster ? 'Incluído no Master' : ownMaster ? 'Você não pode remover o seu próprio acesso master' : undefined,
      // Never `disabled` while saving, or every control would flicker; changes wait for their turn.
      onChange: (on: boolean) => void toggle(user, value, on),
    }
    return narrow ? <SwitchPill key={value} text={label} {...props} /> : <Switch {...props} />
  }

  return (
    <Page title="Usuários">
        {confirmDialog}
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
            ref={listRef}
            style={{
              background: colors.bgCard,
              border: `1px solid ${colors.cardBorder}`,
              boxShadow: colors.cardShadow,
              borderRadius: radius.lg,
              overflow: 'hidden',
            }}
          >
            {/* Said once here, not again under every person. */}
            {narrow && (
              <dl style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '4px 12px', padding: spacing.lg, borderBottom: `1px solid ${colors.border}`, fontSize: '13px' }}>
                {PERMISSIONS.map((p) => (
                  <Fragment key={p.value}>
                    <dt style={{ fontWeight: 600, color: colors.textPrimary }}>{p.label}</dt>
                    <dd style={{ color: colors.textSecondary }}>{p.description}</dd>
                  </Fragment>
                ))}
              </dl>
            )}
            {!narrow && (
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
                  aria-busy={saving.some((c) => c.userId === user.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : columns,
                    alignItems: 'center',
                    gap: narrow ? spacing.md : spacing.sm,
                    padding: narrow ? spacing.lg : `${spacing.md} ${spacing.xl}`,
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
                  {narrow ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: spacing.sm }}>
                      {PERMISSIONS.map((p) => renderSwitch(user, p))}
                    </div>
                  ) : (
                    PERMISSIONS.map((p) => (
                      <div key={p.value} style={{ display: 'flex', justifyContent: 'center' }}>{renderSwitch(user, p)}</div>
                    ))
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
    </Page>
  )
}
