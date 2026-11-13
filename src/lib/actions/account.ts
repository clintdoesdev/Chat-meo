"use server";

import bcryptjs from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth, signOut } from "@/auth";
import { sendSecurityAlertEmail } from "@/lib/email/send";
import { prisma } from "@/lib/prisma";
import { InMemoryRateLimiter } from "@/lib/rate-limit";

type ActionResult = { error: string | null; ok?: boolean };

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 200;

// A profile photo is stored as a small data: URI in User.image (no blob storage in this app —
// same approach as Bot.avatarUrl). The client downsizes it to 256px before upload, so anything
// near this cap means something bypassed that.
const IMAGE_DATA_URI_RE = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i;
const MAX_IMAGE_DATA_URI_LENGTH = 200_000;

/** Wrong-password guesses against a signed-in session: 8 per 15 minutes per account, across
 * both "change password" and "delete account". */
const passwordCheckLimiter = new InMemoryRateLimiter(15 * 60_000, 8);

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findUnique({ where: { id: session.user.id } });
}

/** Sets (a data: URI) or clears (null) the signed-in user's profile photo. */
export async function updateProfileImage(image: string | null): Promise<ActionResult> {
  const user = await requireUser();
  if (!user) return { error: "Sign in to change this setting." };

  if (image !== null) {
    if (!IMAGE_DATA_URI_RE.test(image)) return { error: "That file isn't a supported image (PNG, JPEG or WebP)." };
    if (image.length > MAX_IMAGE_DATA_URI_LENGTH) return { error: "That image is too large — try a smaller one." };
  }

  await prisma.user.update({ where: { id: user.id }, data: { image } });
  revalidatePath("/app", "layout");
  return { error: null, ok: true };
}

/**
 * Changes the signed-in user's password — or sets a first one on an account that only ever
 * signed in with Google, which is also what makes two-factor authentication available to it.
 * An existing password has to be confirmed first.
 */
export async function changePassword(input: { currentPassword?: string; newPassword: string }): Promise<ActionResult> {
  const user = await requireUser();
  if (!user) return { error: "Sign in to change this setting." };

  const newPassword = input.newPassword;
  if (newPassword.length < MIN_PASSWORD_LENGTH) return { error: `Password needs at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (newPassword.length > MAX_PASSWORD_LENGTH) return { error: "That password is too long." };

  if (user.passwordHash) {
    if (!(await passwordCheckLimiter.consume(user.id))) {
      return { error: "Too many attempts — wait a few minutes and try again." };
    }
    const matches = await bcryptjs.compare(input.currentPassword ?? "", user.passwordHash);
    if (!matches) return { error: "Your current password isn't right." };
    if (await bcryptjs.compare(newPassword, user.passwordHash)) {
      return { error: "That's already your password — choose a different one." };
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcryptjs.hash(newPassword, 10), failedLoginAttempts: 0, lockedUntil: null },
  });

  await sendSecurityAlertEmail(
    user.email,
    user.passwordHash ? "Your password was changed" : "A password was added to your account",
    user.passwordHash
      ? "Your Chatmeo password was just changed from your account settings. If this wasn't you, reset your password immediately."
      : "A password was just added to your Chatmeo account, so it can now be used to sign in alongside Google. If this wasn't you, reset your password immediately.",
  );

  revalidatePath("/app/settings");
  return { error: null, ok: true };
}

/** Stops notifications to one browser this account turned them on in (Settings → Notifications). */
export async function removePushSubscription(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!user) return { error: "Sign in to change this setting." };
  await prisma.pushSubscription.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/app/settings");
  return { error: null, ok: true };
}

/** Stops notifications to one phone running the Chatmeo Android app. */
export async function removeDeviceToken(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!user) return { error: "Sign in to change this setting." };
  await prisma.deviceToken.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/app/settings");
  return { error: null, ok: true };
}

/**
 * Permanently deletes the signed-in user's account and everything under it — bots, flows,
 * conversations, folders, notification subscriptions (all cascade from the user row) — then signs
 * out. The caller has to type their own email address, and confirm their password if the account
 * has one.
 */
export async function deleteAccount(input: { confirmEmail: string; password?: string }): Promise<ActionResult> {
  const user = await requireUser();
  if (!user) return { error: "Sign in to do that." };

  if (input.confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
    return { error: "That doesn't match your account's email address." };
  }

  if (user.passwordHash) {
    if (!(await passwordCheckLimiter.consume(user.id))) {
      return { error: "Too many attempts — wait a few minutes and try again." };
    }
    if (!(await bcryptjs.compare(input.password ?? "", user.passwordHash))) {
      return { error: "Your password isn't right." };
    }
  }

  await prisma.user.delete({ where: { id: user.id } });
  await sendSecurityAlertEmail(
    user.email,
    "Your account was deleted",
    "Your Chatmeo account and all of its bots and conversations were just permanently deleted, as requested from your account settings.",
  );

  // Throws a redirect — nothing after this runs.
  await signOut({ redirectTo: "/" });
  return { error: null, ok: true };
}
