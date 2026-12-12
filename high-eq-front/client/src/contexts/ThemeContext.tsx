import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  preference: Theme | "system";
  toggleTheme?: () => void;
  switchable: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  switchable?: boolean;
}

export function ThemeProvider({
  children,
  defaultTheme = "light",
  switchable = false,
}: ThemeProviderProps) {
  const [preference, setPreference] = useState<Theme | "system">(() => {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "dark" ? value : "system";
  });
  const query = "(prefers-color-scheme: dark)";
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches);
  const theme = switchable
    ? preference === "system"
      ? systemDark
        ? "dark"
        : "light"
      : preference
    : defaultTheme;
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setSystemDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  const toggleTheme = () => {
    const next = preference === "system" ? "light" : preference === "light" ? "dark" : "system";
    setPreference(next);
    localStorage.setItem("theme", next);
  };
  return (
    <ThemeContext.Provider value={{ preference, theme, toggleTheme, switchable }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
