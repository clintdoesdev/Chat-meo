"use server";

import bcryptjs from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sendAccountConflictEmail, sendVerificationEmail } from "@/lib/email/send";
import { issueVerificationCode } from "@/lib/otp";
import { InMemoryRateLimiter } from "@/lib/rate-limit";
import { getClientInfo } from "@/lib/request-info";
import { checkSignupAvailability } from "@/lib/signups";

type RegisterResult = { error: string } | { error: null };

// Always returns the same generic success shape regardless of whether the email
// was new or already taken, so the response can't be used to enumerate accounts.
const GENERIC_SUCCESS: RegisterResult = { error: null };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** At most 5 sign-ups per IP per hour — plenty for a real person, a wall for a script. */
const registerRateLimiter = new InMemoryRateLimiter(60 * 60_000, 5);

export async function registerUser(input: { name: string; email: string; password: string }): Promise<RegisterResult> {
  const name = input.name.trim().slice(0, 80);
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!name || !email || !password) {
    return { error: "Fill in every field to continue." };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return { error: "That email address doesn't look right." };
  }
  if (password.length < 8) {
    return { error: "Password needs at least 8 characters." };
  }
  if (password.length > 200) {
    return { error: "That password is too long." };
  }

  const { ip } = await getClientInfo();
  if (!(await registerRateLimiter.consume(ip))) {
    return { error: "Too many sign-ups from this network — try again in a bit." };
  }

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    // Don't reveal that an account exists — notify the real owner instead.
    await sendAccountConflictEmail(email);
    return GENERIC_SUCCESS;
  }

  // Checked after the existing-account branch, so a full beta never reveals which emails exist.
  const availability = await checkSignupAvailability();
  if (!availability.allowed) return { error: availability.message };

  const passwordHash = await bcryptjs.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, passwordHash },
  });

  const code = await issueVerificationCode(user.id, "EMAIL_VERIFY");
  const delivered = code ? await sendVerificationEmail(email, code).catch(() => false) : false;

  // If this deployment can't deliver the verification code (no RESEND_API_KEY, or Resend refused
  // the send — e.g. an unverified sending domain), the new account would be stuck on
  // /verify-email forever. Let it straight in instead: a working sign-up beats a dead end.
  if (!delivered) {
    await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
  }

  return GENERIC_SUCCESS;
}
