import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

const THEME_KEY = 'docugraph_theme';

export const DARK_COLORS = {
  mode: 'dark',
  bg: '#0b1120',
  surface: '#111827',
  surfaceAlt: '#1e293b',
  border: '#1f2937',
  borderStrong: '#334155',
  text: '#f1f5f9',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  primary: '#3b82f6',
  primarySoft: 'rgba(59, 130, 246, 0.16)',
  accent: '#8b5cf6',
  accentSoft: 'rgba(139, 92, 246, 0.16)',
  success: '#10b981',
  successSoft: 'rgba(16, 185, 129, 0.16)',
  warning: '#f59e0b',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#ef4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  inputBg: '#0f172a',
  userBubble: '#2563eb',
  botBubble: '#1e293b',
};

export const LIGHT_COLORS = {
  mode: 'light',
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceAlt: '#f1f5f9',
  border: '#e2e8f0',
  borderStrong: '#cbd5e1',
  text: '#0f172a',
  textSecondary: '#475569',
  textMuted: '#94a3b8',
  primary: '#2563eb',
  primarySoft: '#eff6ff',
  accent: '#7c3aed',
  accentSoft: '#f5f3ff',
  success: '#059669',
  successSoft: '#ecfdf5',
  warning: '#d97706',
  warningSoft: '#fffbeb',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  inputBg: '#ffffff',
  userBubble: '#2563eb',
  botBubble: '#f1f5f9',
};

const ThemeContext = createContext({
  theme: 'dark',
  colors: DARK_COLORS,
  isDark: true,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    SecureStore.getItemAsync(THEME_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark') {
          setTheme(saved);
        }
      })
      .catch(() => {});
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      SecureStore.setItemAsync(THEME_KEY, next).catch(() => {});
      return next;
    });
  };

  const isDark = theme === 'dark';
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  return (
    <ThemeContext.Provider value={{ theme, colors, isDark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
