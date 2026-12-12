import { useCallback, useEffect, useRef, useState } from 'react'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'acp-control-theme'
const THEME_CHANGE_EVENT = 'acp-theme-change'

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // noop
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const isDark = theme === 'dark'
  if (root.classList.contains('dark') !== isDark) {
    root.classList.toggle('dark', isDark)
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // noop
  }
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: theme }))
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark'
    }
    return getInitialTheme()
  })
  const themeRef = useRef<ThemeMode>(theme)

  useEffect(() => {
    themeRef.current = theme
    if (typeof document === 'undefined') return
    const isDark = theme === 'dark'
    if (document.documentElement.classList.contains('dark') !== isDark) {
      applyTheme(theme)
    }
  }, [theme])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    const syncFromDom = () => {
      const next: ThemeMode = document.documentElement.classList.contains('dark')
        ? 'dark'
        : 'light'
      themeRef.current = next
      setThemeState((prev) => (prev === next ? prev : next))
    }

    const handleThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<ThemeMode>).detail
      if (detail === 'light' || detail === 'dark') {
        themeRef.current = detail
        setThemeState((prev) => (prev === detail ? prev : detail))
      } else {
        syncFromDom()
      }
    }

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange)

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            syncFromDom()
          })
        : null

    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange)
      observer?.disconnect()
    }
  }, [])

  const setTheme = useCallback((next: ThemeMode) => {
    themeRef.current = next
    applyTheme(next)
    setThemeState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = themeRef.current === 'dark' ? 'light' : 'dark'
    themeRef.current = next
    applyTheme(next)
    setThemeState(next)
  }, [])

  return { theme, setTheme, toggleTheme }
}
