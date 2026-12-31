/** What the API client rejects with: a plain object, not an Error. `status` is missing when no answer arrived. */
interface ApiError {
  message?: string
  status?: number
}

const asApiError = (error: unknown): ApiError => (typeof error === 'object' && error !== null ? error : {})

export const errorMessage = (error: unknown, fallback: string) => asApiError(error).message || fallback

export const isConflict = (error: unknown) => asApiError(error).status === 409

/** What was being changed no longer exists, or changed meanwhile (another tab or device). */
export const isStaleData = (error: unknown) => [404, 409].includes(asApiError(error).status ?? 0)

/** Without an answer from the API (or with one from the gateway), a change may have been applied. */
export const isUnanswered = (error: unknown) => (asApiError(error).status ?? 502) >= 502

/** Runs a save and, if its answer is lost, looks for what it saved before reporting a failure. */
export async function saveOrFind<T>(save: () => Promise<T>, find: () => Promise<T | undefined>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    if (!isUnanswered(error)) throw error
    const saved = await find().catch(() => undefined)
    if (saved === undefined) throw error
    return saved
  }
}
