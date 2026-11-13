"use client";

import { ChevronsUpDown, LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu";
import { signOutAction } from "@/lib/actions/auth";
import { useTheme } from "@/lib/theme/use-theme";

/**
 * The signed-in user: opens a menu with Settings, a quick theme switch and Sign out.
 * "row" is the sidebar footer (avatar, name, email); "avatar" is just the picture (phones, and
 * the collapsed sidebar inside the editor).
 */
export function AccountMenu({
  user,
  variant,
}: {
  user: { name: string; email: string; image: string | null };
  variant: "row" | "avatar";
}) {
  const { preference, setPreference } = useTheme();
  const [signingOut, startSignOut] = useTransition();
  const displayName = user.name.trim() || user.email;

  return (
    <Menu
      align={variant === "row" ? "start" : "end"}
      width={232}
      className={variant === "row" ? "w-full" : undefined}
      trigger={({ toggle, open }) =>
        variant === "row" ? (
          <button
            type="button"
            onClick={toggle}
            aria-haspopup="menu"
            aria-expanded={open}
            className="flex w-full items-center gap-2.5 rounded-control p-1.5 text-left transition-colors hover:bg-surface-2"
          >
            <Avatar name={displayName} src={user.image} seed={user.email} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium leading-tight">{displayName}</span>
              <span className="block truncate text-[11.5px] leading-tight text-faint">{user.email}</span>
            </span>
            <ChevronsUpDown size={14} className="flex-shrink-0 text-faint" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggle}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={open}
            className="flex rounded-full transition hover:opacity-85"
          >
            <Avatar name={displayName} src={user.image} seed={user.email} size={32} />
          </button>
        )
      }
    >
      <div className="px-2.5 pb-2 pt-1.5">
        <div className="truncate text-[13px] font-medium">{displayName}</div>
        <div className="truncate text-[12px] text-faint">{user.email}</div>
      </div>
      <MenuSeparator />
      <MenuItem href="/app/settings" icon={<Settings size={15} />}>
        Settings
      </MenuItem>
      <MenuSeparator />
      <MenuLabel>Theme</MenuLabel>
      <MenuItem icon={<Moon size={15} />} selected={preference === "dark"} onClick={() => setPreference("dark")} keepOpen>
        Dark
      </MenuItem>
      <MenuItem icon={<Sun size={15} />} selected={preference === "light"} onClick={() => setPreference("light")} keepOpen>
        Light
      </MenuItem>
      <MenuItem icon={<Monitor size={15} />} selected={preference === "system"} onClick={() => setPreference("system")} keepOpen>
        System
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<LogOut size={15} />} tone="danger" disabled={signingOut} keepOpen onClick={() => startSignOut(() => signOutAction())}>
        {signingOut ? "Signing out…" : "Sign out"}
      </MenuItem>
    </Menu>
  );
}
