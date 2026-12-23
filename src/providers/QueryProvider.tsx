"use client"

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { usePathname } from 'next/navigation'
import * as React from 'react'

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Data is considered fresh for 1 minute
            staleTime: 60 * 1000,
            // Don't refetch on window focus
            refetchOnWindowFocus: false,
            // Retry failed requests 3 times
            retry: 3,
            // Retry delay
            retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
          },
          mutations: {
            // Retry failed mutations once
            retry: 1,
          },
        },
      })
  )

  const pathname = usePathname()
  const hideDevtools = pathname === '/crm/appointments/tv'

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* DevTools - only shows in development, and never on the showroom TV board */}
      {process.env.NODE_ENV === 'development' && !hideDevtools && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  )
}
