'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Moon, Sun } from 'lucide-react'
import { chromeColors, themeKey, type Theme } from './theme-config'
import { IconButton } from './ui'

const Appearance = createContext<{
  theme: Theme
  select: (next: Theme) => void
} | null>(null)

function normalize(value?: string | null): Theme {
  return value === 'dark' ? 'dark' : 'light'
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document === 'undefined' ? 'light' : normalize(document.documentElement.dataset.theme),
  )
  const [temporary, setTemporary] = useState(false)

  useEffect(() => {
    if (!temporary) return
    const timeout = window.setTimeout(() => setTemporary(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [temporary])

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== themeKey && event.key !== null) return
      const next = normalize(event.newValue)
      document.documentElement.dataset.theme = next
      setTheme(next)
      setTemporary(false)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function select(next: Theme) {
    document.documentElement.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem(themeKey, next)
      setTemporary(false)
    } catch {
      // Keep the control usable when browser storage is full.
      setTemporary(true)
    }
  }

  return (
    <Appearance.Provider value={{ theme, select }}>
      <meta name="theme-color" content={chromeColors[theme]} />
      <meta name="color-scheme" content={theme} />
      {children}
      {temporary && (
        <div className="toast errorToast" role="status">
          Theme changed for this tab only. Browser storage is unavailable.
        </div>
      )}
    </Appearance.Provider>
  )
}

function useAppearance() {
  const appearance = useContext(Appearance)
  if (!appearance) throw new Error('Theme controls require AppearanceProvider')
  return appearance
}

export function ThemeToggle() {
  const { theme, select } = useAppearance()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <IconButton
      className="themeToggle"
      label={'Switch to ' + next + ' theme'}
      icon={next === 'dark' ? Moon : Sun}
      onClick={() => select(next)}
    />
  )
}

export function ThemeSettings() {
  const { theme, select } = useAppearance()
  return (
    <section className="card padding">
      <fieldset className="themeField">
        <legend>Appearance</legend>
        <div className="themeOptions">
          {(['light', 'dark'] as const).map((value) => {
            const Icon = value === 'light' ? Sun : Moon
            return (
              <label key={value} className="themeOption">
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={theme === value}
                  onChange={() => select(value)}
                />
                <span className="themeSample" data-preview={value} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                <span className="themeName">
                  <Icon size={16} />
                  {value === 'light' ? 'Light' : 'Dark'}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
    </section>
  )
}
