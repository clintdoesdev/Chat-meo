import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { isAdminHost } from "@/lib/admin/host";

export default {
  providers: [Google],
  pages: {
    signIn: "/signin",
    error: "/signin",
  },
  trustHost: true,
  // A business tool people come back to daily: stay signed in for 90 days, renewed on each visit.
  // Lives here (not only in auth.ts) because the middleware also re-issues the cookie.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 90 },
  callbacks: {
    authorized({ auth, request }) {
      // The admin subdomain has its own sign-in (src/lib/admin/session.ts).
      if (isAdminHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) return true;
      const isLoggedIn = !!auth?.user;
      const isAppRoute = request.nextUrl.pathname.startsWith("/app");

      if (!isAppRoute) return true;
      return isLoggedIn;
    },
  },
} satisfies NextAuthConfig;
