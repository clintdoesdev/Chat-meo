"use client";

import { Inbox, LayoutDashboard, Settings, Workflow, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AccountMenu } from "@/components/app/account-menu";
import { NotificationsMenu, type NotificationItem } from "@/components/app/notifications-menu";
import { Logo, MeoMark } from "@/components/meo-mark";
import { cn } from "@/components/ui/cn";
import { syncSellerPush } from "@/lib/push/use-seller-push";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean; badge?: number };

const TITLES: [prefix: string, title: string][] = [
  ["/app/studio", "Studio"],
  ["/app/inbox", "Inbox"],
  ["/app/settings", "Settings"],
];

function isActive(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * The dashboard frame around every /app page.
 *
 * Desktop (≥900px): a labelled sidebar and a slim top bar (page title, notifications, account).
 * Phones: a logo bar on top and a tab bar at the bottom. Inside a bot's editor the sidebar
 * collapses to icons and the top bar steps aside, so the canvas gets the room.
 *
 * `--shell-top` / `--shell-bottom` hold the heights of the bars around the page, for full-height
 * pages (Inbox, the Studio editor) to size themselves against.
 */
export function AppShell({
  user,
  notifications,
  waitingCount,
  children,
}: {
  user: { name: string; email: string; image: string | null };
  notifications: NotificationItem[];
  /** Conversations waiting on a human — the Inbox badge. */
  waitingCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // /app/studio/<slug> and anything under it: the flow editor and its sub-pages.
  const inEditor = /^\/app\/studio\/[^/]+/.test(pathname);
  const title = pathname === "/app" ? "Overview" : (TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "");

  const nav: NavItem[] = [
    { href: "/app", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/app/studio", label: "Studio", icon: Workflow },
    { href: "/app/inbox", label: "Inbox", icon: Inbox, badge: waitingCount },
    { href: "/app/settings", label: "Settings", icon: Settings },
  ];

  // Keep this browser's push subscription alive on every dashboard load (see syncSellerPush).
  useEffect(() => {
    syncSellerPush().catch((error) => console.error("[push] re-sync failed", error));
  }, []);

  return (
    <div
      className={cn(
        "min-h-dvh [--shell-bottom:calc(3.75rem+env(safe-area-inset-bottom))] min-[900px]:flex min-[900px]:[--shell-bottom:0px]",
        inEditor ? "[--shell-top:0px]" : "[--shell-top:3.5rem]",
      )}
    >
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh flex-shrink-0 flex-col border-r border-line bg-surface min-[900px]:flex",
          inEditor ? "w-[68px] items-center px-2" : "w-[232px] px-3",
        )}
      >
        <Link href="/app" aria-label="Chatmeo home" className={cn("flex h-14 flex-shrink-0 items-center", !inEditor && "px-2")}>
          {inEditor ? <MeoMark size={28} /> : <Logo size={26} />}
        </Link>

        <nav aria-label="Main" className={cn("mt-2 flex flex-col gap-0.5", inEditor && "items-center")}>
          {nav.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={inEditor ? item.label : undefined}
                className={cn(
                  "relative flex items-center rounded-control text-[13.5px] font-medium transition-colors",
                  inEditor ? "h-10 w-10 justify-center" : "h-9 gap-2.5 px-2.5",
                  active ? "bg-surface-3 text-text" : "text-muted hover:bg-surface-2 hover:text-text",
                )}
              >
                <Icon size={17} className={active ? "text-accent-text" : undefined} />
                {!inEditor && <span className="flex-1">{item.label}</span>}
                {item.badge ? (
                  <span
                    className={cn(
                      "flex items-center justify-center rounded-full bg-accent font-semibold text-accent-ink",
                      inEditor ? "absolute right-0.5 top-0.5 h-4 min-w-4 px-1 text-[10px]" : "h-5 min-w-5 px-1.5 text-[11px]",
                    )}
                    aria-label={`${item.badge} waiting`}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className={cn("mt-auto pb-3", inEditor && "flex justify-center")}>
          <AccountMenu user={user} variant={inEditor ? "avatar" : "row"} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {!inEditor && (
          <header className="sticky top-0 z-[60] flex h-14 flex-shrink-0 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md min-[900px]:px-8">
            <Link href="/app" aria-label="Chatmeo home" className="min-[900px]:hidden">
              <Logo size={24} />
            </Link>
            <h1 className="hidden text-[15px] font-semibold min-[900px]:block">{title}</h1>
            <div className="ml-auto flex items-center gap-1.5">
              <NotificationsMenu notifications={notifications} />
              <div className="min-[900px]:hidden">
                <AccountMenu user={user} variant="avatar" />
              </div>
            </div>
          </header>
        )}

        <main className="min-w-0 flex-1 pb-[var(--shell-bottom)]">{children}</main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-[70] flex border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md min-[900px]:hidden"
      >
        {nav.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-[3.75rem] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                active ? "text-accent-text" : "text-muted",
              )}
            >
              <span className="relative">
                <Icon size={20} />
                {item.badge ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-ink">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Standard page padding and max width — everything except the full-bleed Inbox and editor. */
export function PageContainer({ children, className, narrow = false }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return (
    <div className={cn("mx-auto w-full px-4 py-6 min-[900px]:px-8 min-[900px]:py-8", narrow ? "max-w-[880px]" : "max-w-[1200px]", className)}>
      {children}
    </div>
  );
}

/** A page's own heading row: title, a line of context, and its primary actions on the right. */
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-[22px] font-semibold leading-tight tracking-tight">{title}</h2>
        {description && <p className="mt-1 text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
