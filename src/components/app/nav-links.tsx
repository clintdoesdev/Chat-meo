"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavDashboardIcon, NavFlowsIcon, NavInboxIcon } from "@/components/icons";
import { ToolsMenu } from "@/components/app/tools-menu";

// Settings used to be a 4th entry here, duplicating what the avatar menu (top-bar.tsx) already
// links to — the avatar/profile icon is visible at every breakpoint (it's outside the
// min-[760px]-gated nav pills), so dropping it here just removes the redundant second path
// instead of removing access to Settings.
const NAV_ITEMS = [
  { href: "/app", label: "Overview", Icon: NavDashboardIcon },
  { href: "/app/studio", label: "Studio", Icon: NavFlowsIcon },
  { href: "/app/inbox", label: "Inbox", Icon: NavInboxIcon },
];

/** "side" is the desktop sidebar (icon-only, label as tooltip, active bar on the left edge);
 * "bottom" is the phone tab bar; "top" the older pill row. */
export function NavLinks({ variant }: { variant: "top" | "bottom" | "side" }) {
  const pathname = usePathname();

  return (
    <>
      {NAV_ITEMS.map(({ href, label, Icon }) => {
        const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);

        if (variant === "side") {
          return (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`group relative flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
                active ? "bg-white/[.07] text-text" : "text-muted hover:bg-white/[.04] hover:text-text"
              }`}
            >
              <span
                className={`absolute -left-[18px] top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-orange transition-opacity ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              />
              <Icon size={20} />
              <SideTooltip label={label} />
            </Link>
          );
        }

        return (
          <Link
            key={href}
            href={href}
            className={
              variant === "top"
                ? `flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
                    active ? "bg-card-2 text-text" : "text-muted hover:text-text"
                  }`
                : `flex flex-col items-center gap-0.5 px-2 py-1.5 text-[10px] font-medium ${
                    active ? "text-orange-2" : "text-muted"
                  }`
            }
          >
            <Icon size={variant === "top" ? 15 : 18} />
            {label}
          </Link>
        );
      })}
      <ToolsMenu variant={variant} />
    </>
  );
}

/** Hover label for an icon-only sidebar button. */
export function SideTooltip({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-[90] -translate-y-1/2 whitespace-nowrap rounded-lg border border-line-2 bg-[#1b1b1b] px-2.5 py-1 text-[12px] font-semibold text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
      {label}
    </span>
  );
}
