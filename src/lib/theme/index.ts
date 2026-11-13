export type ThemePreference = "dark" | "light" | "system";

export const THEME_STORAGE_KEY = "chatmeo_theme";
export const DEFAULT_THEME: ThemePreference = "dark";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

/**
 * Runs inline in <head>, before first paint, so the page never flashes the wrong theme: reads the
 * saved preference (Settings → Appearance) and sets `data-theme` on <html> to the resolved value.
 * Kept as a string because it has to execute before React does.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"${DEFAULT_THEME}";var t=p==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):p;document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}})();`;
