import Link from "next/link";
import { NavLinks, SideTooltip } from "@/components/app/nav-links";
import { CommsLogoutIcon, NavSettingsIcon } from "@/components/icons";
import { signOutAction } from "@/lib/actions/auth";

/** Desktop navigation rail (≥760px): logo tile on top, section icons, settings and sign-out at
 * the bottom — the dashboard's main panel sits to its right. Phones use the bottom tab bar. */
export function Sidebar() {
  return (
    <aside className="sticky top-3 hidden h-[calc(100vh-24px)] w-[84px] flex-shrink-0 flex-col items-center py-4 min-[760px]:flex">
      <Link
        href="/app"
        aria-label="Chatmeo home"
        className="mb-9 flex h-[52px] w-[52px] items-center justify-center rounded-[16px] bg-grad-orange shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_10px_24px_-10px_rgba(255,92,22,.8)]"
      >
        <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
          <path
            d="M32 6C17 6 6 16.4 6 30c0 7.8 3.8 14.5 9.9 18.9-.4 3.2-1.7 6.3-4.2 8.7-.7.7-.2 1.9.8 1.8 5.4-.5 10.2-2.6 13.8-5 1.8.3 3.7.5 5.7.5 15 0 26-10.4 26-23.9S47 6 32 6z"
            fill="#140700"
          />
          <circle cx="24" cy="30" r="4.4" fill="#ff8a3c" />
          <circle cx="40" cy="30" r="4.4" fill="#ff8a3c" />
        </svg>
      </Link>

      <nav className="flex flex-col items-center gap-2.5" aria-label="Main">
        <NavLinks variant="side" />
      </nav>

      <div className="mt-auto flex flex-col items-center gap-2.5">
        <Link
          href="/app/settings"
          aria-label="Settings"
          className="group relative flex h-12 w-12 items-center justify-center rounded-2xl text-muted transition-colors hover:bg-white/[.04] hover:text-text"
        >
          <NavSettingsIcon size={20} />
          <SideTooltip label="Settings" />
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            aria-label="Sign out"
            className="group relative flex h-12 w-12 items-center justify-center rounded-2xl text-muted transition-colors hover:bg-white/[.04] hover:text-bad"
          >
            <CommsLogoutIcon size={20} />
            <SideTooltip label="Sign out" />
          </button>
        </form>
      </div>
    </aside>
  );
}
