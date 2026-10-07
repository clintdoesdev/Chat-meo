"use client";

import { usePathname } from "next/navigation";

const TITLES: [prefix: string, title: string][] = [
  ["/app/studio", "Flow Studio"],
  ["/app/inbox", "Inbox"],
  ["/app/settings", "Settings"],
];

/** The dashboard header's big page title (desktop), from the current route. */
export function PageTitle() {
  const pathname = usePathname();
  const title = pathname === "/app" ? "Overview" : (TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "");
  return <h1 className="text-[26px] font-bold tracking-tight">{title}</h1>;
}
