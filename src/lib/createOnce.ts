import { isConflict, isUnanswered } from './apiError'

/** What tells one creation form from another. Made by `newDraft` when the form opens. */
export interface Draft {
  /** Id of the record to be created. `createOnce` may change it. */
  id: string
  /** Ids on the list when the form was opened: the person can already see those records. */
  listed: ReadonlySet<string>
}

export const newDraft = (listed: Iterable<string>): Draft => ({ id: newId(), listed: new Set(listed) })

/** UUID v4. `crypto.randomUUID` does not exist outside HTTPS, as when testing on a phone by IP address. */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

interface CreateOnceApi<TData, TSaved> {
  /** Sent again with the same id, the API returns the record it already has. */
  create: (id: string, data: TData) => Promise<TSaved>
  update: (id: string, data: TData) => Promise<TSaved>
  isSame: (saved: TSaved, data: TData) => boolean
}

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Creates records without duplicating them when the answer is lost: the id is chosen here, so the same
 * save can be repeated. If the data was corrected meanwhile, the record already saved is changed.
 */
export function createOnce<TData, TSaved extends { id?: string }>({ create, update, isSame }: CreateOnceApi<TData, TSaved>) {
  /** Creations that lost an answer and were not confirmed yet: everything sent, latest last, by id. */
  const unanswered = new Map<string, TData[]>()

  return async ({ data, draft }: { data: TData; draft: Draft }): Promise<TSaved> => {
    // The same data typed in a new form is the same record, unless the person could see it on the list.
    if (!unanswered.has(draft.id)) {
      const same = [...unanswered].find(([id, sent]) => isEqual(sent.at(-1), data) && !draft.listed.has(id))
      if (same) draft.id = same[0]
    }

    const remember = () => unanswered.set(draft.id, [...(unanswered.get(draft.id) ?? []), data])
    const startOver = () => {
      unanswered.delete(draft.id)
      draft.id = newId()
    }
    const send = () =>
      create(draft.id, data).catch((error: unknown) => {
        if (!isUnanswered(error)) throw error
        // Before repeating: even if that is refused, this one may have been saved.
        remember()
        return create(draft.id, data)
      })

    try {
      const before = unanswered.get(draft.id)
      let saved = await send()
      // The API answers a repeated id with the record as it is, not with this data.
      if (before && !isSame(saved, data)) {
        if (before.some((sent) => isSame(saved, sent))) {
          saved = await update(draft.id, data)
        } else {
          // It was edited after being saved: leave it alone, this is another record.
          startOver()
          saved = await send()
        }
      }
      unanswered.delete(draft.id)
      return saved
    } catch (error) {
      if (isUnanswered(error)) remember()
      // The record was deleted elsewhere, and its id cannot be used again.
      if (isConflict(error)) startOver()
      throw error
    }
  }
}
