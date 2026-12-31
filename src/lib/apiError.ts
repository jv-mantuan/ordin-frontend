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

export interface Creation<TData> {
  data: TData
  /**
   * Ids on the list when the form was opened: an equal record the person could already see is another
   * one. Each opening makes its own set, which also tells one form from the next.
   */
  listed: ReadonlySet<string>
}

interface Attempt<TData> extends Creation<TData> {
  elapsed: () => number
  /** Known once the record is found: from then on it is changed by id. */
  savedId?: string
}

interface CreateOnceApi<TData, TSaved> {
  create: (data: TData) => Promise<TSaved>
  update: (id: string, data: TData) => Promise<TSaved>
  /** Gets the time since the attempt started (see `createdWithin`). */
  find: (creation: Creation<TData>, elapsed: () => number) => Promise<TSaved | undefined>
}

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Creates records without duplicating them when the answer is lost. If the connection is down, looking
 * for the record fails too, so the attempt is remembered. Saving again, from the same form or with the
 * same data, looks for that record first: if it is there, it gets the data now on the form.
 */
export function createOnce<TData, TSaved extends { id?: string }>(api: CreateOnceApi<TData, TSaved>) {
  let unanswered: Attempt<TData>[] = []

  return async (creation: Creation<TData>): Promise<TSaved> => {
    const { data, listed } = creation
    const isRelated = (a: Attempt<TData>) =>
      (a.listed === listed || isEqual(a.data, data)) && !(a.savedId !== undefined && listed.has(a.savedId))
    const done = (saved: TSaved) => {
      unanswered = unanswered.filter((a) => !isRelated(a))
      return saved
    }

    for (const attempt of unanswered.filter(isRelated)) {
      // Typed again in a new form: from now on, what changes there is about the same record.
      attempt.listed = listed
      if (attempt.savedId === undefined) {
        // If this fails, nothing is sent: it is still unknown whether the record exists.
        const saved = await api.find({ data: attempt.data, listed }, attempt.elapsed)
        if (!saved) continue
        if (isEqual(attempt.data, data)) return done(saved)
        attempt.savedId = saved.id
      }
      try {
        return done(await api.update(attempt.savedId!, data))
      } catch (error) {
        // The record may hold either data now; a new form with the latest must find it.
        if (isUnanswered(error)) attempt.data = data
        // Deleted elsewhere, perhaps: look for it again next time, and create it if it is gone.
        if (asApiError(error).status === 404) attempt.savedId = undefined
        throw error
      }
    }

    const elapsed = startTimer()
    try {
      return done(await saveOrFind(() => api.create(data), () => api.find(creation, elapsed)))
    } catch (error) {
      const known = unanswered.some((a) => a.listed === listed && isEqual(a.data, data))
      if (isUnanswered(error) && !known) unanswered.push({ data, listed, elapsed })
      throw error
    }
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
