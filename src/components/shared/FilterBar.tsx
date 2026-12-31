import type { ReactNode } from 'react'
import { useBreakpoint } from '../../hooks/useBreakpoint'

/** The line of filters above a list: the period first, then the options. On a phone they stack. */
export function FilterBar({ children }: { children: ReactNode }) {
  const { isMobile } = useBreakpoint()
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        flexWrap: isMobile ? 'nowrap' : 'wrap',
        alignItems: isMobile ? 'stretch' : 'flex-end',
        gap: isMobile ? '12px' : '12px 20px',
        marginBottom: '16px',
      }}
    >
      {children}
    </div>
  )
}
