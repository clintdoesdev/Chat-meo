"use client";

import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { SettingsSection } from "@/components/app/settings/settings-section";
import { cn } from "@/components/ui/cn";
import type { ThemePreference } from "@/lib/theme";
import { useTheme } from "@/lib/theme/use-theme";

const OPTIONS: { value: ThemePreference; label: string; description: string; icon: LucideIcon }[] = [
  { value: "dark", label: "Dark", description: "Easy on the eyes at night.", icon: Moon },
  { value: "light", label: "Light", description: "Bright and high contrast.", icon: Sun },
  { value: "system", label: "System", description: "Matches your device.", icon: Monitor },
];

/** A tiny mock of the dashboard in the given colours — the picture on each theme card. */
function Preview({ mode }: { mode: "dark" | "light" }) {
  const dark = mode === "dark";
  const bg = dark ? "#09090b" : "#f6f6f7";
  const surface = dark ? "#18181b" : "#ffffff";
  const line = dark ? "rgba(255,255,255,.12)" : "rgba(9,9,11,.12)";
  const text = dark ? "#52525b" : "#c9c9cf";
  return (
    <div className="flex h-full w-full overflow-hidden" style={{ background: bg }}>
      <div className="flex w-[26%] flex-col gap-1.5 p-2" style={{ borderRight: `1px solid ${line}`, background: surface }}>
        <span className="h-2 w-2 rounded-full bg-[#ff5c16]" />
        <span className="mt-1 h-1.5 w-full rounded-full" style={{ background: text }} />
        <span className="h-1.5 w-4/5 rounded-full" style={{ background: text }} />
        <span className="h-1.5 w-full rounded-full" style={{ background: text }} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <span className="h-1.5 w-1/3 rounded-full" style={{ background: text }} />
        <div className="flex flex-1 gap-1.5">
          <span className="flex-1 rounded-[5px]" style={{ background: surface, border: `1px solid ${line}` }} />
          <span className="flex-1 rounded-[5px]" style={{ background: surface, border: `1px solid ${line}` }} />
        </div>
        <span className="h-2.5 w-10 rounded-[4px] bg-[#ff5c16]" />
      </div>
    </div>
  );
}

export function AppearanceSettings() {
  const { preference, resolved, setPreference } = useTheme();

  return (
    <SettingsSection
      title="Theme"
      description="How the dashboard looks on this device. Your bots' customer chat has its own setting, under each bot's settings → Appearance."
    >
      <div role="radiogroup" aria-label="Theme" className="grid gap-3 min-[560px]:grid-cols-3">
        {OPTIONS.map(({ value, label, description, icon: Icon }) => {
          const selected = preference === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setPreference(value)}
              className={cn(
                "group rounded-card border p-2 text-left transition-colors",
                selected ? "border-accent bg-accent-soft" : "border-line-strong hover:bg-surface-2",
              )}
            >
              <div className="relative h-[92px] overflow-hidden rounded-[9px] border border-line">
                {value === "system" ? (
                  <div className="flex h-full">
                    <div className="h-full w-1/2 overflow-hidden">
                      <div className="h-full w-[200%]">
                        <Preview mode="light" />
                      </div>
                    </div>
                    <div className="h-full w-1/2 overflow-hidden">
                      <div className="h-full w-[200%] -translate-x-1/2">
                        <Preview mode="dark" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <Preview mode={value} />
                )}
                {selected && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-ink">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 px-1.5 pb-1 pt-2.5">
                <Icon size={15} className={selected ? "text-accent-text" : "text-muted"} />
                <span className="text-[13.5px] font-medium">{label}</span>
              </div>
              <p className="px-1.5 pb-1 text-[12.5px] text-muted">
                {value === "system" ? `${description} Currently ${resolved}.` : description}
              </p>
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
}
