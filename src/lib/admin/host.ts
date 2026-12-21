// Edge-safe (no Node APIs): imported by the middleware as well as server code.

/** The admin dashboard lives only on its own subdomain — admin.chatmeo.app in production,
 * admin.localhost:3000 in development (browsers resolve *.localhost to this machine). */
export function isAdminHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return host.toLowerCase().startsWith("admin.");
}

/** Next.js internals and static files that must reach the app untouched on any host. */
export function isFrameworkPath(pathname: string): boolean {
  return pathname.startsWith("/_next/") || pathname === "/favicon.ico";
}
