"use client";

import { Bell, Database, KeyRound, LifeBuoy, Palette, SlidersHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SETTINGS_TABS, type SettingsTabId } from "@/components/app/settings/tabs";
import { cn } from "@/components/ui/cn";

const META: Record<SettingsTabId, { label: string; icon: LucideIcon }> = {
  profile: { label: "Profile", icon: UserRound },
  appearance: { label: "Appearance", icon: Palette },
  notifications: { label: "Notifications", icon: Bell },
  security: { label: "Security", icon: KeyRound },
  workspace: { label: "Workspace", icon: SlidersHorizontal },
  data: { label: "Your data", icon: Database },
  help: { label: "Help & feedback", icon: LifeBuoy },
};

/**
 * Settings navigation: a list down the left on wide screens, a scrolling row of tabs on phones.
 * The open tab lives in the URL (`?tab=security`) so it can be linked to and survives a reload.
 */
export function SettingsTabs({ initialTab, panels }: { initialTab: SettingsTabId; panels: Record<SettingsTabId, ReactNode> }) {
  const pathname = usePathname();
  const [active, setActive] = useState<SettingsTabId>(initialTab);
  const listRef = useRef<HTMLDivElement>(null);

  // On phones the tabs are one scrolling row — keep the open one in view (a link straight to
  // `?tab=data` would otherwise open with its tab scrolled off the edge).
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2 });
  }, [active]);

  function select(tab: SettingsTabId) {
    setActive(tab);
    // Every panel is already on the page, so this only needs to update the address bar — a
    // router navigation would re-run the whole page on the server for nothing.
    window.history.replaceState(null, "", tab === "profile" ? pathname : `${pathname}?tab=${tab}`);
  }

  return (
    <div className="min-[900px]:grid min-[900px]:grid-cols-[200px_minmax(0,1fr)] min-[900px]:items-start min-[900px]:gap-8">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Settings sections"
        aria-orientation="vertical"
        className="scroll-none -mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 min-[900px]:sticky min-[900px]:top-[4.5rem] min-[900px]:mx-0 min-[900px]:mb-0 min-[900px]:flex-col min-[900px]:gap-0.5 min-[900px]:overflow-visible min-[900px]:border-0 min-[900px]:px-0"
      >
        {SETTINGS_TABS.map((tab) => {
          const { label, icon: Icon } = META[tab];
          const selected = tab === active;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`settings-tab-${tab}`}
              aria-selected={selected}
              aria-controls="settings-panel"
              onClick={() => select(tab)}
              className={cn(
                "-mb-px flex flex-shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-[13.5px] font-medium transition-colors",
                "min-[900px]:mb-0 min-[900px]:h-9 min-[900px]:rounded-control min-[900px]:border-0 min-[900px]:py-0",
                selected
                  ? "border-accent text-text min-[900px]:bg-surface-3"
                  : "border-transparent text-muted hover:text-text min-[900px]:hover:bg-surface-2",
              )}
            >
              <Icon size={16} className={selected ? "text-accent-text" : undefined} />
              {label}
            </button>
          );
        })}
      </div>

      <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${active}`} className="flex min-w-0 flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}
