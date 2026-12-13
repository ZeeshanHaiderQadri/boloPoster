'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Palette, X } from 'lucide-react'
import { useTheme } from '../providers/theme-provider'
import { cn } from '../utils'

type Theme = 'light' | 'dark' | 'green' | 'yellow' | 'blue'

const THEMES: Theme[] = ['light', 'dark', 'green', 'yellow', 'blue']

const THEME_LABELS: Record<Theme, { name: string; description: string }> = {
  light: { name: 'Light', description: 'Clean white background' },
  dark: { name: 'Dark', description: 'Elegant dark mode' },
  green: { name: 'Green', description: 'Fresh green accents' },
  yellow: { name: 'Yellow', description: 'Warm yellow highlights' },
  blue: { name: 'Blue', description: 'Cool blue tones' },
}

const THEME_COLORS: Record<Theme, { primary: string; accent: string }> = {
  light: { primary: 'bg-blue-500', accent: 'text-blue-600' },
  dark: { primary: 'bg-purple-600', accent: 'text-purple-600' },
  green: { primary: 'bg-green-500', accent: 'text-green-500' },
  yellow: { primary: 'bg-yellow-400', accent: 'text-yellow-500' },
  blue: { primary: 'bg-indigo-600', accent: 'text-indigo-600' },
}

export function ThemeSwitcher() {
  const [open, setOpen] = useState(false)
  const { theme, setTheme } = useTheme()

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl glass hover:scale-105 transition-transform"
      >
        <Palette className="w-4 h-4" />
        <span className="text-sm font-medium">Theme</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute top-full right-0 mt-3 w-56 p-3 rounded-xl glass border shadow-lg z-50"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Color Scheme</span>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl glass hover:scale-105 transition-transform"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2">
              {THEMES.map((themeOption) => (
                <motion.button
                  key={themeOption}
                  onClick={() => setTheme(themeOption)}
                  whileHover={{ x: 4 }}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm",
                    theme === themeOption
                      ? "bg-white/20 font-semibold"
                      : "hover:bg-white/10"
                  )}
                >
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{
                      background: themeOption === 'light' ? '#3b82f6' :
                                 themeOption === 'dark' ? '#a855f7' :
                                 themeOption === 'green' ? '#22c55e' :
                                 themeOption === 'yellow' ? '#eab308' :
                                 '#6366f1',
                    }}
                  />
                  <span className="flex-1 text-left">{THEME_LABELS[themeOption].name}</span>
                  <span className="text-xs text-gray-500 hidden sm:block">
                    {THEME_LABELS[themeOption].description}
                  </span>
                  {theme === themeOption && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-2 h-2 bg-white rounded-full"
                    />
                  )}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}