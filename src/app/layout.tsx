import localFont from 'next/font/local'
import { AppShell } from '@/components/layout/app-shell'
import { Providers } from './providers'
import '../../styles/globals.css'

// The fonts are self hosted so a build never depends on a font server being
// reachable, and so the typography cannot change under the app.
const inter = localFont({
  src: '../fonts/Inter-Variable.woff2',
  variable: '--font-body',
  weight: '100 900',
  display: 'swap',
})
const grotesk = localFont({
  src: '../fonts/SpaceGrotesk-Variable.woff2',
  variable: '--font-display',
  weight: '300 700',
  display: 'swap',
})
const mono = localFont({
  src: '../fonts/JetBrainsMono-Variable.woff2',
  variable: '--font-mono',
  weight: '100 800',
  display: 'swap',
})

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
