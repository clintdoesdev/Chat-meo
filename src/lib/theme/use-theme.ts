"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_THEME, isThemePreference, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme";

const CHANGE_EVENT = "chatmeo:theme";

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function resolve(preference: ThemePreference): "dark" | "light" {
  if (preference !== "system") return preference;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(preference: ThemePreference) {
  document.documentElement.dataset.theme = resolve(preference);
}

/**
 * The dashboard's colour theme: the saved preference ("dark" | "light" | "system"), what it
 * currently resolves to, and a setter that applies it immediately and remembers it on this
 * device. Every component using the hook stays in sync, and "system" follows the OS live.
 */
export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_THEME);
  const [resolved, setResolved] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const sync = () => {
      const next = readPreference();
      setPreferenceState(next);
      setResolved(resolve(next));
      apply(next);
    };
    sync();
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", sync);
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Not remembered (private browsing) — still applied for this page.
    }
    apply(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { preference, resolved, setPreference };
}
