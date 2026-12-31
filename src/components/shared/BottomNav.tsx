import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useTheme } from '../../context/ThemeContext'
import { useAccess } from '../../hooks/useAccess'
import type { Permission } from '../../types/user'

const NAV_ITEMS: { to: string; label: string; icon: ReactNode; permission: Permission }[] = [
  { to: '/', label: 'Dashboard', icon: <GridIcon />, permission: 'basic' },
  { to: '/transacoes', label: 'Transações', icon: <ArrowsIcon />, permission: 'basic' },
  { to: '/servicos', label: 'Serviços', icon: <BriefcaseIcon />, permission: 'services' },
  { to: '/categorias', label: 'Categorias', icon: <TagIcon />, permission: 'basic' },
  { to: '/usuarios', label: 'Usuários', icon: <UsersIcon />, permission: 'master' },
]

export function BottomNav() {
  const { colors } = useTheme()
  const { can } = useAccess()

  return (
    <nav
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        // The phone's own gesture bar is added to the 64px, not taken from them.
        height: 'calc(64px + env(safe-area-inset-bottom))',
        background: colors.bgSurface,
        borderTop: `1px solid ${colors.border}`,
        display: 'flex',
        alignItems: 'stretch',
        zIndex: 50,
        paddingBottom: 'env(safe-area-inset-bottom)',
        // Subtle glassmorphism for depth
        backdropFilter: colors.glassBlur,
        WebkitBackdropFilter: colors.glassBlur,
      }}
    >
      {NAV_ITEMS.filter((item) => can(item.permission)).map(({ to, label, icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          style={({ isActive }) => ({
            flex: 1,
            display: 'flex',
            flexDirection: 'column' as const,
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            color: isActive ? colors.accentGreenBright : colors.textSecondary,
            minWidth: 0,
            textDecoration: 'none',
            fontSize: '11px',
            fontWeight: isActive ? 600 : 400,
            letterSpacing: '0.01em',
            transition: 'color 0.15s',
            minHeight: '44px',
            position: 'relative' as const,
          })}
        >
          {({ isActive }) => (
            <>
              {/* Active indicator dot above icon */}
              {isActive && (
                <span style={{
                  position: 'absolute',
                  top: '6px',
                  width: '4px',
                  height: '4px',
                  borderRadius: '50%',
                  background: colors.accentGreenBright,
                  opacity: 0.8,
                }} />
              )}
              <span style={{
                display: 'flex',
                transform: isActive ? 'translateY(1px)' : 'none',
                transition: 'transform 0.15s',
              }}>
                {icon}
              </span>
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/* ── SVG icons ── */
function GridIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
      <rect x="1" y="1" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="8" y="1" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="1" y="8" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="8" y="8" width="5" height="5" rx="1.2" fill="currentColor" />
    </svg>
  )
}
function ArrowsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
      <path d="M2 4.5h10M2 4.5l2-2M2 4.5l2 2M12 9.5H2M12 9.5l-2-2M12 9.5l-2 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
function TagIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
      <path d="M7.5 1.5H12.5V6.5L7 12a1 1 0 01-1.4 0L1.5 7.9a1 1 0 010-1.4L7.5 1.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="10" cy="4" r="1.1" fill="currentColor" />
    </svg>
  )
}
function UsersIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
      <circle cx="5.25" cy="4.5" r="2.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="M1.25 12c.2-2.3 1.8-3.75 4-3.75s3.8 1.45 4 3.75M9.25 2.4a2.25 2.25 0 010 4.2M10.75 8.6c1.2.5 1.9 1.7 2 3.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
function BriefcaseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
      <rect x="1.25" y="4" width="11.5" height="8.25" rx="1.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5 4V2.9a.9.9 0 01.9-.9h2.2a.9.9 0 01.9.9V4M1.25 7.6h11.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}
