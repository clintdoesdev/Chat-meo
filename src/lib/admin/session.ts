import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/** How long an admin sign-in lasts before the password is asked for again. */
const SESSION_MS = 12 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 12;

// __Host- cookies must be Secure, path=/ and carry no Domain, so the browser keeps this cookie
// on admin.<domain> only: it is never sent to the main site or any other subdomain.
const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-chatmeo_admin" : "chatmeo_admin";

export type AdminConfig =
  | { enabled: true; email: string; password: string; secret: string }
  | { enabled: false; reason: string };

/** Admin access is configured entirely by environment variables — there is no admin account in
 * the database. Missing or weak settings switch the admin dashboard off rather than leaving it
 * guessable. */
export function getAdminConfig(): AdminConfig {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.AUTH_SECRET;
  if (!email || !password) return { enabled: false, reason: "Set ADMIN_EMAIL and ADMIN_PASSWORD to turn the admin dashboard on." };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { enabled: false, reason: `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (!secret) return { enabled: false, reason: "AUTH_SECRET must be set." };
  return { enabled: true, email, password, secret };
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function equal(a: string, b: string): boolean {
  // Hash first so the comparison is constant-time regardless of input length.
  return timingSafeEqual(sha256(a), sha256(b));
}

/** Signing key derived from the credentials themselves, so changing ADMIN_EMAIL or
 * ADMIN_PASSWORD signs out every existing admin session. */
function signingKey(config: Extract<AdminConfig, { enabled: true }>): Buffer {
  return sha256(`chatmeo-admin\0${config.secret}\0${config.email}\0${config.password}`);
}

function sign(expiresAt: number, config: Extract<AdminConfig, { enabled: true }>): string {
  return createHmac("sha256", signingKey(config)).update(String(expiresAt)).digest("base64url");
}

export function checkAdminCredentials(email: string, password: string): boolean {
  const config = getAdminConfig();
  if (!config.enabled) return false;
  // Evaluate both so a wrong email takes as long as a wrong password.
  const emailOk = equal(email.trim().toLowerCase(), config.email);
  const passwordOk = equal(password, config.password);
  return emailOk && passwordOk;
}

export async function startAdminSession(): Promise<void> {
  const config = getAdminConfig();
  if (!config.enabled) return;
  const expiresAt = Date.now() + SESSION_MS;
  const store = await cookies();
  store.set(COOKIE_NAME, `${expiresAt}.${sign(expiresAt, config)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function endAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export async function hasAdminSession(): Promise<boolean> {
  const config = getAdminConfig();
  if (!config.enabled) return false;
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  if (!value) return false;
  const [expires, signature] = value.split(".");
  const expiresAt = Number(expires);
  if (!signature || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  return equal(signature, sign(expiresAt, config));
}
