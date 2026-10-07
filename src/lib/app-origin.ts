import { headers } from "next/headers";

/** This deployment's public origin for links that leave the app (emails). Prefers an explicit
 * APP_URL, then Vercel's production URL, then the current request's own host. */
export async function appOrigin(): Promise<string> {
  const explicit = process.env.APP_URL || process.env.NEXTAUTH_URL;
  if (explicit && !explicit.includes("localhost")) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  try {
    const list = await headers();
    const host = list.get("x-forwarded-host") ?? list.get("host");
    if (host) return `${list.get("x-forwarded-proto") ?? "https"}://${host}`;
  } catch {
    // Outside a request — fall through.
  }
  return (explicit ?? "http://localhost:3000").replace(/\/$/, "");
}
