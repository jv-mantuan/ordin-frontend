import { useEffect, useState } from 'react'

/**
 * Width of an element, kept up to date. Use it when the layout depends on the room a component really
 * has: the side menu goes from 64 to 320px, so the window width does not tell.
 * It is 0 only on the first render; the observer reports before the browser paints.
 */
export function useElementWidth<T extends HTMLElement>(): [(node: T | null) => void, number] {
  const [node, setNode] = useState<T | null>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!node) return
    const observer = new ResizeObserver(() => setWidth(node.clientWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  return [setNode, width]
}
