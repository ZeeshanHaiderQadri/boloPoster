import { Inter } from 'next/font/google'
import { Space_Grotesk } from 'next/font/google'
import { JetBrains_Mono } from 'next/font/google'
import { AppShell } from '@/components/layout/app-shell'
import { Providers } from './providers'
import '../../styles/globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-body', weight: ['400', '500', '600', '700'] })
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', weight: ['500', '600', '700'] })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', weight: ['400', '500'] })

export const metadata = {
  title: 'Bolo Poster — Content Command Center',
  description: 'Generate and schedule content across all social platforms with AI',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} ${mono.variable}`}>
      <head />
      <body className={`${inter.className} min-h-screen bg-[#0b0b0f] text-white selection:bg-[#00d4aa]/25 selection:text-white`}>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  )
}
