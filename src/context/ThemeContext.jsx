import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const THEME_STORAGE_KEY = 'app_theme';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';

  try {
    // 1. Check tab / session / local storage
    if (window.localStorage) {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') return stored;
    }

    // 2. Check persistent cookie (survives tab closure & browser restart)
    if (typeof document !== 'undefined' && document.cookie) {
      const match = document.cookie.match(/(?:^|;\s*)app_theme=(light|dark)(?:;|$)/);
      if (match && (match[1] === 'light' || match[1] === 'dark')) {
        try {
          if (window.localStorage) window.localStorage.setItem(THEME_STORAGE_KEY, match[1]);
        } catch (_) {}
        return match[1];
      }
    }

    // 3. Fallback to system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch (err) {
    console.warn('[ThemeContext] Error resolving initial theme:', err);
  }

  return 'light';
}

function persistTheme(targetTheme) {
  if (typeof window === 'undefined') return;

  try {
    if (window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, targetTheme);
    }
  } catch (_) {}

  try {
    if (typeof document !== 'undefined') {
      document.cookie = `app_theme=${targetTheme}; path=/; max-age=31536000; SameSite=Lax`;
    }
  } catch (_) {}
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);

  // Sync data-theme attribute on documentElement whenever theme state changes
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      // Also maintain color-scheme style for native scrollbars and form controls
      document.documentElement.style.colorScheme = theme;
    }
    persistTheme(theme);
  }, [theme]);

  // Listen to system preference changes if no manual preference has been stored yet
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = (e) => {
      // Only auto-update if no explicit preference is stored in cookie or storage
      const hasStoredPreference = Boolean(
        (window.localStorage && window.localStorage.getItem(THEME_STORAGE_KEY)) ||
        (document.cookie && document.cookie.match(/(?:^|;\s*)app_theme=(light|dark)(?:;|$)/))
      );
      if (!hasStoredPreference) {
        setThemeState(e.matches ? 'dark' : 'light');
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleSystemChange);
      return () => mediaQuery.removeEventListener('change', handleSystemChange);
    }
  }, []);

  const setTheme = useCallback((newTheme) => {
    const validTheme = newTheme === 'dark' ? 'dark' : 'light';
    setThemeState(validTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
