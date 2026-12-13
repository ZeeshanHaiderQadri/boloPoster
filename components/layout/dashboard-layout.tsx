'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Home,
  Sparkles,
  Calendar,
  BarChart3,
  Settings,
  Menu,
  X,
  LogOut,
  User,
  MessageCircle,
} from 'lucide-react'
import { ThemeSwitcher } from '../ui/theme-switcher'
import clsx from 'clsx'

function cn(...classes: (string | boolean | null | undefined)[]) {
  return clsx(...classes)
}

const navigationItems = [
  { name: 'Dashboard', href: '/dashboard', icon: Home },
  { name: 'Studio', href: '/dashboard/studio', icon: Sparkles },
  { name: 'Calendar', href: '/dashboard/calendar', icon: Calendar },
  { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
]

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const pathname = usePathname()

  const isActive = (href: string) => pathname === href

  return (
    <div className="flex h-screen bg-gradient-to-b from-slate-900 to-slate-950">
      {/* Mobile sidebar toggle */}
      <button
        onClick={() => setMobileNavOpen(true)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 rounded-xl glass hover:scale-105 transition-transform"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile sidebar */}
      <div className="fixed inset-y-0 left-0 z-40 w-64 bg-card/50 border-r border-border">
        <div className="p-6 border-b">
          <Link href="/dashboard" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-r from-neon:blue to-neon:purple flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold">Bolo Poster</span>
          </Link>
        </div>

        <nav className="p-4 space-y-2">
          {navigationItems.map((item) => {
            const Icon = item.icon
            return (
              <Link key={item.name} href={item.href}>
                <button
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left",
                    isActive(item.href)
                      ? "bg-gradient-to-r from-neon:blue to-neon:purple text-white font-medium"
                      : "glass hover:scale-105 transition-transform"
                  )}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.name}</span>
                </button>
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t">
          <ThemeSwitcher />
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col md:ml-64">
        {/* Top bar */}
        <header className="h-16 flex items-center justify-between px-6 border-b border-border bg-card/30">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold">Dashboard</h1>
          </div>

          <div className="flex items-center gap-4">
            <ThemeSwitcher />

            <div className="hidden md:flex items-center gap-2 glass px-4 py-2 rounded-xl">
              <MessageCircle className="w-4 h-4 text-neon:blue" />
              <span className="text-sm">Connected to 3 platforms</span>
            </div>

            <button className="p-2 rounded-xl glass hover:scale-105 transition-transform">
              <User className="w-5 h-5" />
            </button>

            <button className="p-2 rounded-xl glass hover:scale-105 transition-transform">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  )
}