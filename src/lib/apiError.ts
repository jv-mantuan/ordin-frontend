/** What the API client rejects with: a plain object, not an Error. `status` is missing when no answer arrived. */
interface ApiError {
  message?: string
  status?: number
}

const asApiError = (error: unknown): ApiError => (typeof error === 'object' && error !== null ? error : {})

export const errorMessage = (error: unknown, fallback: string) => asApiError(error).message || fallback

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

/** Milliseconds since the call. Some browsers stop one clock during sleep, and the other can be adjusted. */
function startTimer() {
  const [steady, wall] = [performance.now(), Date.now()]
  return () => Math.max(performance.now() - steady, Date.now() - wall)
}

/** Creations that ended without an answer and were not found either, by feature and data. */
const unanswered = new Map<string, () => number>()

/**
 * Creates a record without duplicating it when the answer is lost. If the connection is down, looking
 * for the record fails too, so the attempt is remembered: saving the same data again looks for it first
 * and only sends it if it is not there. `find` gets the time since the first attempt (see `createdWithin`).
 */
export async function createOnce<T>(
  feature: string,
  data: object,
  create: () => Promise<T>,
  find: (elapsed: () => number) => Promise<T | undefined>,
): Promise<T> {
  const key = JSON.stringify([feature, data])
  const earlier = unanswered.get(key)
  const elapsed = earlier ?? startTimer()
  try {
    // If this fails, nothing is sent: it is still unknown whether the record exists.
    const saved = (earlier && (await find(elapsed))) ?? (await saveOrFind(create, () => find(elapsed)))
    unanswered.delete(key)
    return saved
  } catch (error) {
    if (isUnanswered(error)) unanswered.set(key, elapsed)
    throw error
  }
}

/**
 * Tells what this save created from an equal record that already existed. Only the server's clock is
 * compared (`serverTime` comes in every answer): the device's may be wrong.
 */
export function createdWithin(elapsed: number, serverTime: string) {
  const limit = Date.parse(serverTime) - elapsed
  return (record: { createdAt?: Date | string }) => record.createdAt !== undefined && new Date(record.createdAt).getTime() >= limit
}
