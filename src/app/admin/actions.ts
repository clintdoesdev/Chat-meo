"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkAdminCredentials, endAdminSession, getAdminConfig, hasAdminSession, startAdminSession } from "@/lib/admin/session";
import { prisma } from "@/lib/prisma";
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

export type AdminActionResult = { error: string | null; ok?: boolean };

/** Disables or re-enables one business account. Disabling signs it out on its next request and
 * takes its bots offline; nothing is deleted, so enabling restores it exactly as it was. */
export async function setAccountDisabled(userId: string, disabled: boolean): Promise<AdminActionResult> {
  if (!(await hasAdminSession())) return { error: "Your admin session has ended. Sign in again." };
  const updated = await prisma.user.updateMany({ where: { id: userId }, data: { disabledAt: disabled ? new Date() : null } });
  if (updated.count === 0) return { error: "That account no longer exists." };
  console.info("[admin] account", disabled ? "disabled" : "enabled", { userId });
  revalidatePath("/admin");
  return { error: null, ok: true };
}

const MAX_LIMIT = 1_000_000;

export async function updateSignupSettings(_previous: AdminActionResult, formData: FormData): Promise<AdminActionResult> {
  if (!(await hasAdminSession())) return { error: "Your admin session has ended. Sign in again." };

  const signupsOpen = formData.get("signupsOpen") === "on";
  const rawLimit = String(formData.get("signupLimit") ?? "").trim();
  let signupLimit: number | null = null;
  if (rawLimit !== "") {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_LIMIT) {
      return { error: "The limit must be a whole number, or empty for no limit." };
    }
    signupLimit = parsed;
  }

  await prisma.appSettings.upsert({
    where: { id: 1 },
    create: { id: 1, signupsOpen, signupLimit },
    update: { signupsOpen, signupLimit },
  });
  revalidatePath("/admin");
  return { error: null, ok: true };
}
