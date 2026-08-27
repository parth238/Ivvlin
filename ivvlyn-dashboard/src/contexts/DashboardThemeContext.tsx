"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type DashboardTheme = "dark" | "light";

const STORAGE_KEY = "vaani-dashboard-theme";

type Ctx = {
  theme: DashboardTheme;
  isLight: boolean;
  setTheme: (t: DashboardTheme) => void;
  toggleTheme: () => void;
};

const DashboardThemeContext = createContext<Ctx | null>(null);

export function DashboardThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<DashboardTheme>(() => {
    if (typeof window === "undefined") return "dark";
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "dark";
  });
  const [ready] = useState(() => typeof window !== "undefined");

  function setTheme(t: DashboardTheme) {
    setThemeState(t);
    localStorage.setItem(STORAGE_KEY, t);
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  if (!ready) {
    return (
      <DashboardThemeContext.Provider
        value={{ theme: "dark", isLight: false, setTheme: () => {}, toggleTheme: () => {} }}
      >
        {children}
      </DashboardThemeContext.Provider>
    );
  }

  return (
    <DashboardThemeContext.Provider value={{ theme, isLight: theme === "light", setTheme, toggleTheme }}>
      {children}
    </DashboardThemeContext.Provider>
  );
}

export function useDashboardTheme() {
  const ctx = useContext(DashboardThemeContext);
  if (!ctx) {
    return {
      theme: "dark" as DashboardTheme,
      isLight: false,
      setTheme: () => {},
      toggleTheme: () => {},
    };
  }
  return ctx;
}
