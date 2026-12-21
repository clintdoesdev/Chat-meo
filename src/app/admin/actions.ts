"use server";

import { redirect } from "next/navigation";
import { checkAdminCredentials, endAdminSession, getAdminConfig, startAdminSession } from "@/lib/admin/session";
import { InMemoryRateLimiter } from "@/lib/rate-limit";
import { getClientInfo } from "@/lib/request-info";

// 5 attempts per IP per 15 minutes.
const loginLimiter = new InMemoryRateLimiter(15 * 60 * 1000, 5);

/** `email` is echoed back so the form keeps it after a failed attempt (forms reset on submit). */
export type AdminLoginState = { error: string | null; email?: string };

export async function adminLogin(_previous: AdminLoginState, formData: FormData): Promise<AdminLoginState> {
  const email = String(formData.get("email") ?? "").slice(0, 200);
  const password = String(formData.get("password") ?? "");

  const config = getAdminConfig();
  if (!config.enabled) return { error: config.reason, email };

  const { ip } = await getClientInfo();
  if (!(await loginLimiter.consume(`admin:${ip}`))) {
    return { error: "Too many attempts. Try again in 15 minutes.", email };
  }

  if (!checkAdminCredentials(email, password)) {
    console.warn("[admin] failed sign-in", { ip });
    return { error: "Wrong email or password.", email };
  }

  await startAdminSession();
  // Relative to the admin subdomain's root — the middleware maps it to /admin.
  redirect("/");
}

export async function adminLogout(): Promise<void> {
  await endAdminSession();
  redirect("/login");
}
