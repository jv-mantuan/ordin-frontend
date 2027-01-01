import client, { type ApiResponse } from './client'
import type { AccessKeyDto, AccessKeyRequest, AiActionDto, CreatedAccessKey } from '../types/aiAccess'
import type { Page, PageParams } from '../types/page'

/** Where an assistant connects. */
export const MCP_URL = `${(client.defaults.baseURL ?? '').replace(/\/+$/, '')}/mcp`

export const accessKeysApi = {
  getAll: () => client.get<ApiResponse<AccessKeyDto[]>>('/v1/access-keys'),

  /** Not safe to repeat: each call creates another token. */
  create: (data: AccessKeyRequest) => client.post<ApiResponse<CreatedAccessKey>>('/v1/access-keys', data),

  revoke: (id: string) => client.delete(`/v1/access-keys/${id}`),
}

export const aiActionsApi = {
  getPage: (params: PageParams) => client.get<ApiResponse<Page<AiActionDto>>>('/v1/ai-actions', { params }),

  undo: (id: string) => client.post<ApiResponse<AiActionDto>>(`/v1/ai-actions/${id}/undo`),
}
