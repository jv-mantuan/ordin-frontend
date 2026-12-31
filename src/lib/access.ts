import type { Permission } from '../types/user'

export const ME_KEY = ['me']

/** Exact message of the backend's 403 for a missing permission (must match the API). */
export const PERMISSION_DENIED_MESSAGE = 'Você não tem permissão para acessar esta área.'

export const isPermissionDenied = (error: unknown) =>
  typeof error === 'object' && error !== null && 'message' in error && error.message === PERMISSION_DENIED_MESSAGE

export function hasPermission(granted: readonly Permission[], required: Permission): boolean {
  return granted.includes('master') || granted.includes(required)
}

export const withPermission = (granted: readonly Permission[], permission: Permission, on: boolean) => {
  const others = granted.filter((p) => p !== permission)
  return on ? [...others, permission] : others
}

export function homePath(granted: readonly Permission[]): string | null {
  if (hasPermission(granted, 'basic')) return '/'
  if (hasPermission(granted, 'services')) return '/servicos'
  return null
}
