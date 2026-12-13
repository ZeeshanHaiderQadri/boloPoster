'use client'

import type { ReactNode } from 'react'
import { Toaster } from 'sonner'

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster
      theme="dark"
      position="top-right"
      closeButton
      toastOptions={{
        duration: 4000,
        style: {
          background: '#141419',
          border: '1px solid rgba(255,255,255,0.14)',
          color: '#ffffff',
        },
      }}
    />
    </>
  )
}
