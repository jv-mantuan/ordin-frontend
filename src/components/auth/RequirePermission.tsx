import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAccess } from '../../hooks/useAccess'
import { NoAccessPage } from '../../pages/NoAccess'
import type { Permission } from '../../types/user'

/** Renders the screen only with the permission; otherwise explains it instead of showing broken data. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can, home } = useAccess()
  const { pathname } = useLocation()

  if (can(permission)) return <>{children}</>
  // "/" is where sign-in lands: send the user to a screen they can open instead of a refusal.
  if (pathname === '/' && home) return <Navigate to={home} replace />
  return <NoAccessPage />
}
