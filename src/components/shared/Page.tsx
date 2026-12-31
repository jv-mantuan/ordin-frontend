import type { ReactNode } from 'react'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { TopBar } from './TopBar'

interface PageProps {
  title: string
  /** Page buttons: beside the title, or full width below it on phones. */
  actions?: ReactNode
  children: ReactNode
}

/**
 * Frame of every signed-in screen: the scrolling area, the padding (16 / 24 / 30px), the title and the
 * room the BottomNav needs on phones. Dialogs go in a FormDialog, which renders outside of it.
 */
export function Page({ title, actions, children }: PageProps) {
  const { isMobile, isTablet } = useBreakpoint()
  const padding = isMobile ? '16px' : isTablet ? '24px' : '30px'
  return (
    <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>
      <div style={{ padding, paddingBottom: isMobile ? 'calc(80px + env(safe-area-inset-bottom))' : padding }}>
        <TopBar title={title}>{!isMobile && actions}</TopBar>
        {isMobile && actions && <div className="page-actions">{actions}</div>}
        <div className="animate-fade">{children}</div>
      </div>
    </main>
  )
}
