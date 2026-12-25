import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";
export type ThemePreference = Theme | "system" | "schedule";

export interface ThemeSchedule {
  /** 深色开始小时（0-23），默认 20 */
  startHour: number;
  /** 深色结束小时（0-23），默认 7 */
  endHour: number;
}

const DEFAULT_SCHEDULE: ThemeSchedule = { startHour: 20, endHour: 7 };
const SCHEDULE_STORAGE_KEY = "theme_schedule";

function loadSchedule(): ThemeSchedule {
  try {
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (!raw) return DEFAULT_SCHEDULE;
    const parsed = JSON.parse(raw);
    const startHour = Number(parsed?.startHour);
    const endHour = Number(parsed?.endHour);
    if (
      Number.isInteger(startHour) &&
      startHour >= 0 &&
      startHour <= 23 &&
      Number.isInteger(endHour) &&
      endHour >= 0 &&
      endHour <= 23 &&
      startHour !== endHour
    ) {
      return { startHour, endHour };
    }
  } catch {
    // ignore
  }
  return DEFAULT_SCHEDULE;
}

export function isDarkBySchedule(schedule: ThemeSchedule, now = new Date()): boolean {
  const hour = now.getHours();
  if (schedule.startHour > schedule.endHour) {
    // 跨午夜，如 20:00 - 07:00
    return hour >= schedule.startHour || hour < schedule.endHour;
  }
  return hour >= schedule.startHour && hour < schedule.endHour;
}

interface ThemeContextType {
  theme: Theme;
  preference: ThemePreference;
  schedule: ThemeSchedule;
  setPreference: (next: ThemePreference) => void;
  setSchedule: (next: ThemeSchedule) => void;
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
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "dark" || value === "schedule" ? value : "system";
  });
  const [schedule, setScheduleState] = useState<ThemeSchedule>(loadSchedule);
  const query = "(prefers-color-scheme: dark)";
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(query).matches);
  const [scheduleDark, setScheduleDark] = useState(() => isDarkBySchedule(loadSchedule()));

  const theme: Theme = switchable
    ? preference === "system"
      ? systemDark
        ? "dark"
        : "light"
      : preference === "schedule"
        ? scheduleDark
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
    const sync = () => setScheduleDark(isDarkBySchedule(schedule));
    sync();
    if (preference !== "schedule") return;
    const timer = window.setInterval(sync, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [preference, schedule]);

  useEffect(() => {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    document.documentElement.style.backgroundColor = isDark ? "#171614" : "#faf8f5";
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = isDark ? "#171614" : "#faf8f5";
  }, [theme]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    localStorage.setItem("theme", next);
  };

  const setSchedule = (next: ThemeSchedule) => {
    if (next.startHour === next.endHour) return;
    setScheduleState(next);
    setScheduleDark(isDarkBySchedule(next));
    try {
      localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    const order: ThemePreference[] = ["system", "schedule", "dark", "light"];
    const next = order[(order.indexOf(preference) + 1) % order.length];
    setPreference(next);
  };

  return (
    <ThemeContext.Provider
      value={{ preference, theme, schedule, setPreference, setSchedule, toggleTheme, switchable }}
    >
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
