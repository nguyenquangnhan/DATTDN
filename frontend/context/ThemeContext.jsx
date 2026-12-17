'use client'

import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext({
  theme: 'dark',
  toggleTheme: () => {},
})

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('dark')

  useEffect(() => {
    try {
      const saved = localStorage.getItem('docugraph-theme')
      const initial = saved === 'light' || saved === 'dark' ? saved : 'dark'
      setTheme(initial)
      document.documentElement.classList.remove('light', 'dark')
      document.documentElement.classList.add(initial)
    } catch {
      document.documentElement.classList.add('dark')
    }
  }, [])

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem('docugraph-theme', next)
      } catch {
        // ignore storage errors
      }
      document.documentElement.classList.remove('light', 'dark')
      document.documentElement.classList.add(next)
      return next
    })
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
