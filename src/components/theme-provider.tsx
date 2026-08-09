"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { parseTheme, themeStorageKey, type Theme } from "@/lib/theme";

interface ThemeContextValue {
  darkMode: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const listeners = new Set<() => void>();
let clientTheme: Theme | null = null;

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

function getSnapshot(): Theme {
  if (clientTheme) return clientTheme;
  if (typeof document === "undefined") return "light";
  clientTheme = parseTheme(document.documentElement.dataset.theme ?? null);
  return clientTheme;
}

function getServerSnapshot(): Theme {
  return "light";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function saveTheme(theme: Theme) {
  clientTheme = theme;
  applyTheme(theme);
  try {
    localStorage.setItem(themeStorageKey, theme);
  } catch {
    // A blocked localStorage should not prevent switching themes for this session.
  }
  listeners.forEach((listener) => listener());
}

export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    applyTheme(getSnapshot());
  }, []);

  const toggleTheme = useCallback(() => {
    saveTheme(theme === "dark" ? "light" : "dark");
  }, [theme]);

  const value = useMemo(() => ({ darkMode: theme === "dark", toggleTheme }), [theme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
