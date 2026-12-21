import NextAuth from "next-auth";
import { type NextFetchEvent, type NextMiddleware, type NextRequest, NextResponse } from "next/server";
import authConfig from "@/auth.config";
import { isAdminHost, isFrameworkPath } from "@/lib/admin/host";

const { auth } = NextAuth(authConfig);
const authMiddleware = auth as unknown as NextMiddleware;

export default async function middleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (isAdminHost(host)) {
    if (isFrameworkPath(pathname)) return NextResponse.next();
    // Everything on the admin subdomain is served from src/app/admin — the main site (landing
    // page, dashboard, chat API) is not reachable from it at all.
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`;
    return NextResponse.rewrite(url);
  }

  // The admin pages are never served on the main domain, not even the sign-in form.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/404";
    return NextResponse.rewrite(url, { status: 404 });
  }

  if (pathname.startsWith("/app")) return authMiddleware(request, event);
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
