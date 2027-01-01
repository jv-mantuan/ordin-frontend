/** A token that lets an AI assistant act for the person. Called "token" on screen and "access key" in the API. */
export interface AccessKeyDto {
  id: string
  name: string
  /** Last 4 characters of the token. */
  hint: string
  canWrite: boolean
  canManageUsers: boolean
  expiresAt: string
  lastUsedAt: string | null
  createdAt: string
}

/** The answer to a creation: the only time the API sends the token itself. */
export type CreatedAccessKey = AccessKeyDto & { token: string }

export type KeyLifetime = 30 | 90 | 365

export interface AccessKeyRequest {
  name: string
  canWrite: boolean
  /** Only for a master, and only with `canWrite`. */
  canManageUsers: boolean
  expiresInDays: KeyLifetime
}

/** Something an assistant did. */
export interface AiActionDto {
  id: string
  kind: string
  summary: string
  keyName: string
  doneAt: string
  undoneAt: string | null
  canUndo: boolean
}
