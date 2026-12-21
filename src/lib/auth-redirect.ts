// Edge-safe: used by the middleware and by server code.

/** Where a request goes when the browser still holds a session cookie that the server no longer
 * accepts (account disabled or deleted). The `error` param stops the middleware from bouncing a
 * "signed in" cookie straight back to /app, which would loop. */
export const SESSION_ENDED_PATH = "/signin?error=SessionEnded";

/** Only same-site paths are allowed as post-sign-in destinations — never another origin. */
export function safeCallbackPath(raw: string | null | undefined, fallback = "/app"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  return raw;
}
