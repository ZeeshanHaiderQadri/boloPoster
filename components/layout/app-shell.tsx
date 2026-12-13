'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  Bot,
  Calendar,
  ChevronRight,
  FileText,
  Folder,
  Image,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  Sparkles,
  Unplug,
  X,
} from 'lucide-react'
import clsx from 'clsx'

const navigation = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/studio', label: 'Studio', icon: Sparkles },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/connections', label: 'Connections', icon: Unplug },
  { href: '/agents', label: 'Agents', icon: Bot },
  { href: '/files', label: 'Files', icon: FileText },
  { href: '/images', label: 'Images', icon: Image },
  { href: '/projects', label: 'Projects', icon: Folder },
  { href: '/settings', label: 'Settings', icon: Settings },
]

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href)
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/'
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const current = navigation.find((item) => isActive(pathname, item.href))
  const searchResults = navigation.filter((item) => item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()))

  useEffect(() => {
    setMobileOpen(false)
    setSearchOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if (event.key === '/' && !isTyping) {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', onShortcut)
    return () => document.removeEventListener('keydown', onShortcut)
  }, [])

  const navContent = (
    <>
      <div className="flex h-14 items-center gap-2.5 border-b border-white/10 px-4">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Bolo Poster dashboard">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00d4aa]">
            <Sparkles className="h-4 w-4 text-[#06231d]" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Bolo<span className="text-[#00d4aa]">.</span>Poster</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main navigation">
        {navigation.map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors',
                active ? 'bg-[#00d4aa]/12 text-[#5ee7c6]' : 'text-white/55 hover:bg-white/5 hover:text-white',
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
              {active && <ChevronRight className="ml-auto h-3.5 w-3.5" aria-hidden="true" />}
            </Link>
          )
        })}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00d4aa]" aria-hidden="true" />
            Local workspace
          </div>
          <p className="mt-1 text-[11px] leading-4 text-white/45">Your files and settings stay on this device.</p>
        </div>
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#0b0b0f] text-white">
      <a href="#main-content" className="sr-only z-[100] rounded-lg bg-[#00d4aa] px-4 py-2 text-sm font-semibold text-[#06231d] focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-white/10 bg-[#101015] lg:flex">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside className="relative flex h-full w-[min(19rem,88vw)] flex-col border-r border-white/10 bg-[#101015] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}

      <div className="lg:pl-56">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/10 bg-[#0b0b0f]/95 px-4 backdrop-blur-md md:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/70 hover:bg-white/10 lg:hidden"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex min-w-0 items-center gap-2 text-[12px]">
            <span className="hidden text-white/35 sm:inline">Workspace</span>
            <ChevronRight className="hidden h-3 w-3 text-white/25 sm:block" aria-hidden="true" />
            <span className="truncate font-medium text-white/75">{current?.label || 'Dashboard'}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative hidden md:block">
              {searchOpen ? (
                <div className="relative">
                  <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-white/40" aria-hidden="true" />
                    <input
                      ref={searchRef}
                      type="search"
                      placeholder="Find a page"
                      aria-label="Search navigation"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setSearchOpen(false)
                        if (event.key === 'Enter' && searchResults[0]) window.location.assign(searchResults[0].href)
                      }}
                      className="w-40 bg-transparent text-[12px] text-white outline-none placeholder:text-white/35"
                    />
                    <button type="button" onClick={() => { setSearchOpen(false); setSearchQuery('') }} className="text-white/40 hover:text-white" aria-label="Close search">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="absolute right-0 top-11 w-64 overflow-hidden rounded-xl border border-white/15 bg-[#141419] p-1.5 shadow-2xl">
                    {searchResults.length ? searchResults.map((item) => (
                      <Link key={item.href} href={item.href} onClick={() => { setSearchOpen(false); setSearchQuery('') }} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[12px] text-white/65 hover:bg-white/10 hover:text-white">
                        <item.icon className="h-4 w-4" />{item.label}
                      </Link>
                    )) : <p className="px-3 py-3 text-[12px] text-white/40">No pages found.</p>}
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setSearchOpen(true)} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12px] text-white/45 hover:bg-white/10 hover:text-white/70">
                  <Search className="h-3.5 w-3.5" />
                  <span>Quick find</span>
                  <kbd className="ml-4 rounded border border-white/10 px-1.5 py-0.5 font-mono text-[9px] text-white/30">/</kbd>
                </button>
              )}
            </div>
            <Link href="/settings" className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#00d4aa] to-[#1d9bf0] text-[10px] font-bold text-[#05231d] transition-opacity hover:opacity-85" aria-label="Open workspace settings">
              LP
            </Link>
          </div>
        </header>
        <main id="main-content" className="min-h-[calc(100vh-3.5rem)]">{children}</main>
      </div>
    </div>
  )
}
