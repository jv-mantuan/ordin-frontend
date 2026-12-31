import { useCallback, useRef } from 'react'

/**
 * Wraps a save so that calls made while it is still running are ignored. A disabled button is not
 * enough: a double click, or a second Enter, arrives before React has redrawn it.
 */
export function useSingleRun(fn: () => Promise<void>): () => Promise<void> {
  const running = useRef(false)
  return useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      await fn()
    } finally {
      running.current = false
    }
  }, [fn])
}
