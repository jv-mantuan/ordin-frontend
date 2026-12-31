import client, { type ApiResponse } from './client'
import type { Page, PageParams } from '../types/page'
import type { Permission, UserDto } from '../types/user'

export const usersApi = {
  me: () => client.get<ApiResponse<UserDto>>('/v1/me'),

  getPage: (params: PageParams) => client.get<ApiResponse<Page<UserDto>>>('/v1/users', { params }),

  updatePermissions: (id: string, permissions: Permission[]) =>
    client.put<ApiResponse<UserDto>>(`/v1/users/${id}/permissions`, { permissions }),
}
