import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.tsx'
import { isPermissionDenied, ME_KEY } from './lib/access'
import { isStaleData, isUnanswered } from './lib/apiError'

// A permission was removed while the app was open: reload what the user can open, so the menu and the
// current screen follow right away.
const onError = (error: unknown) => {
  if (isPermissionDenied(error)) void queryClient.invalidateQueries({ queryKey: ME_KEY })
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({
    onError: (error) => {
      onError(error)
      // The screen is out of date: something changed elsewhere, or this change was applied and only
      // its answer was lost. Only what is on screen is fetched again now.
      if (isStaleData(error) || isUnanswered(error)) void queryClient.invalidateQueries()
    },
  }),
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      // By default a request made offline waits in silence: lists looked empty and forms got stuck in
      // "Salvando…". This way it fails and the screen says so, and loads by itself when back online.
      networkMode: 'always',
      refetchOnReconnect: true,
    },
    mutations: { networkMode: 'always' },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
