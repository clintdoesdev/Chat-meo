// The Settings sections, in display order. Kept out of settings-tabs.tsx (a client component)
// because the server page needs isSettingsTab to validate `?tab=` — and a server component can't
// call a function that lives in a "use client" module.
export const SETTINGS_TABS = ["profile", "appearance", "notifications", "security", "workspace", "data", "help"] as const;
export type SettingsTabId = (typeof SETTINGS_TABS)[number];

export function isSettingsTab(value: string | undefined): value is SettingsTabId {
  return (SETTINGS_TABS as readonly string[]).includes(value ?? "");
}
