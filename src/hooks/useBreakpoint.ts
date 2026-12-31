import { useState, useEffect } from 'react'

interface Breakpoint {
  /** < 768px wide, or a phone held sideways (touch screen up to 480px tall). */
  isMobile: boolean
  /** 768px – 1023px, unless it is a phone held sideways. */
  isTablet: boolean
  /**
   * Controls need 44px targets: any phone or tablet width, and any screen used with a finger.
   * Width alone is not enough: a tablet held sideways is often wider than 1024px.
   */
  isTouch: boolean
}

const MOBILE_QUERY = '(max-width: 767px), (max-height: 480px) and (pointer: coarse)'
const BELOW_DESKTOP_QUERY = '(max-width: 1023px)'
const COARSE_QUERY = '(pointer: coarse)'
const QUERIES = [MOBILE_QUERY, BELOW_DESKTOP_QUERY, COARSE_QUERY]

const matches = (query: string) => window.matchMedia(query).matches

function getBreakpoint(): Breakpoint {
  const isMobile = matches(MOBILE_QUERY)
  const belowDesktop = matches(BELOW_DESKTOP_QUERY)
  return {
    isMobile,
    isTablet: !isMobile && belowDesktop,
    isTouch: isMobile || belowDesktop || matches(COARSE_QUERY),
  }
}

export function useBreakpoint(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(getBreakpoint)

  useEffect(() => {
    const media = QUERIES.map((q) => window.matchMedia(q))
    const update = () => setBp(getBreakpoint())
    media.forEach((m) => m.addEventListener('change', update))
    return () => media.forEach((m) => m.removeEventListener('change', update))
  }, [])

  return bp
}
