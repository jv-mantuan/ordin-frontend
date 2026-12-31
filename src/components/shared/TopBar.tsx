import { Link, useNavigate } from 'react-router-dom'
import { radius, spacing } from '../../theme'
import { useTheme } from '../../context/ThemeContext'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useAuth } from '../../context/AuthContext'
import { initials } from '../../lib/user'
import { IconButton } from './IconButton'

interface TopBarProps {
  title: string
  children?: React.ReactNode
}

export function TopBar({ title, children }: TopBarProps) {
  const { colors, isDark, toggleTheme } = useTheme()
  const { isMobile } = useBreakpoint()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xl,
      // The buttons go below the title when both do not fit side by side.
      flexWrap: 'wrap',
      gap: '12px',
      minWidth: 0,
    }}>
      <h1 style={{
        margin: 0,
        fontSize: '18px',
        fontWeight: 600,
        color: colors.textPrimary,
        letterSpacing: '-0.02em',
        // Allow title to shrink so right-side icons are never pushed off screen
        minWidth: 0,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}>
        {title}
      </h1>

      <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
        {/* On tablet/desktop the Sidebar footer has the theme toggle, the user and "Sair". */}
        {isMobile && (
          <>
            <IconButton label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'} bordered onClick={toggleTheme}>
              {isDark ? <SunIcon /> : <MoonIcon />}
            </IconButton>
            <Link
              to="/perfil"
              title="Perfil"
              aria-label="Perfil"
              style={{
                width: '44px',
                height: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.full,
                background: `linear-gradient(135deg, ${colors.accentGreenMuted}, ${colors.accentGreen})`,
                fontSize: '13px',
                fontWeight: 600,
                color: colors.white,
                textDecoration: 'none',
                flexShrink: 0,
              }}
            >
              {initials(user)}
            </Link>
            <IconButton label="Sair" bordered onClick={handleSignOut}>
              <LogoutIcon />
            </IconButton>
          </>
        )}

        {/* Page-level action slot (e.g. "+ Nova transação") */}
        {children}
      </div>
    </div>
  )
}
export function SunIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M7 1v1.5M7 11.5V13M1 7h1.5M11.5 7H13M2.9 2.9l1.1 1.1M10 10l1.1 1.1M2.9 11.1L4 10M10 4l1.1-1.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

export function MoonIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M11.5 9A5 5 0 015 2.5a.5.5 0 00-.6.6A5 5 0 1011 10a.5.5 0 00.5-.6z" fill="currentColor" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M5.5 1.5H2.5a1 1 0 00-1 1v9a1 1 0 001 1h3M9 4l3 3-3 3M12 7H5.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

