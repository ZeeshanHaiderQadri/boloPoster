'use client'

import { ReactNode } from 'react'
import { ToastProvider } from '../../components/providers/toast-provider'

export function Providers({ children }: { children: ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>
}
