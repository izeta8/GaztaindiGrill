"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { THEME_STORAGE_KEY } from "@/constants/theme";

export type Theme = "light" | "dark";
export type ThemeMode = "auto" | Theme;

interface ThemeContextValue {
  // What the page shows.
  theme: Theme;
  // What was picked in the menu.
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const DARK_QUERY = "(prefers-color-scheme: dark)";

// Home Assistant's page, when this one is shown inside it. Null anywhere else.
function haDocument(): Document | null {
  try {
    if (window.parent === window) return null;
    const page = window.parent.document;
    return page.querySelector("home-assistant") ? page : null;
  } catch {
    // A parent from another origin cannot be read.
    return null;
  }
}

// The background HA paints decides, since its darkMode is false for any custom theme without light
// and dark modes, however dark it looks. Both are HA internals, not an API: without them the
// device's setting is used.
function haIsDark(): boolean | undefined {
  const page = haDocument();
  if (!page) return undefined;
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(getComputedStyle(page.documentElement).backgroundColor);
  if (rgb) return (Number(rgb[1]) * 299 + Number(rgb[2]) * 587 + Number(rgb[3]) * 114) / 1000 < 128;
  const element = page.querySelector("home-assistant") as Element & { hass?: { themes?: { darkMode?: boolean } } };
  return element.hass?.themes?.darkMode;
}

function automaticTheme(): Theme {
  return haIsDark() ?? window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function storedMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "auto";
  } catch {
    return "auto";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setMode] = useState<ThemeMode>("auto");
  const [theme, setTheme] = useState<Theme>("light");

  const applyMode = useCallback((mode: ThemeMode) => {
    const next = mode === "auto" ? automaticTheme() : mode;
    document.documentElement.classList.toggle("dark", next === "dark");
    setMode(mode);
    setTheme(next);
  }, []);

  // THEME_SCRIPT already put the class on <html> before the first paint.
  useEffect(() => { applyMode(storedMode()); }, [applyMode]);

  useEffect(() => {
    if (themeMode !== "auto") return;
    const update = () => applyMode("auto");

    const query = window.matchMedia(DARK_QUERY);
    query.addEventListener("change", update);
    // HA writes its theme's colours on its <html> every time it applies one.
    const ha = haDocument();
    const observer = new MutationObserver(update);
    if (ha) observer.observe(ha.documentElement, { attributes: true, attributeFilter: ["style"] });

    return () => {
      query.removeEventListener("change", update);
      observer.disconnect();
    };
  }, [themeMode, applyMode]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    applyMode(mode);
    try {
      if (mode === "auto") window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // With storage blocked the theme still changes, for this visit only.
    }
  }, [applyMode]);

  const value = useMemo(() => ({ theme, themeMode, setThemeMode }), [theme, themeMode, setThemeMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
