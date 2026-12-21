import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import authConfig from "@/auth.config";
import { isAdminHost, isFrameworkPath } from "@/lib/admin/host";
import { safeCallbackPath } from "@/lib/auth-redirect";

const { auth } = NextAuth(authConfig);

// auth() decodes the session cookie (no database) and hands it over as request.auth; the
// `authorized` callback in auth.config.ts still guards /app.
export default auth((request) => {
  const { pathname, searchParams } = request.nextUrl;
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

  // Coming back to Chatmeo while signed in goes straight to the dashboard instead of the
  // marketing page or a sign-in form. A sign-in page carrying ?error= is left alone: that's where
  // a session the server rejected (disabled account) is sent, and bouncing it would loop.
  if (request.auth?.user) {
    if (pathname === "/") return NextResponse.redirect(new URL("/app", request.url));
    if (pathname === "/signin" && !searchParams.has("error")) {
      return NextResponse.redirect(new URL(safeCallbackPath(searchParams.get("callbackUrl")), request.url));
    }
  }

  return NextResponse.next();
});

export const config = {
  // Static assets, the widget script, emoji images and the chat APIs never need the session.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|widget.js|sw.js|c/sw.js|emoji/|api/).*)"],
};
