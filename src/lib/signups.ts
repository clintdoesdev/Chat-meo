import { prisma } from "@/lib/prisma";

export type SignupSettings = { signupsOpen: boolean; signupLimit: number | null };

const DEFAULTS: SignupSettings = { signupsOpen: true, signupLimit: null };

export async function getSignupSettings(): Promise<SignupSettings> {
  const row = await prisma.appSettings.findUnique({ where: { id: 1 }, select: { signupsOpen: true, signupLimit: true } });
  return row ?? DEFAULTS;
}

export type SignupAvailability = { allowed: true } | { allowed: false; message: string };

export const SIGNUPS_CLOSED_MESSAGE = "Chatmeo's beta is full right now. Check back soon.";

/** Whether one more account may be created right now — checked by both password sign-up and a
 * first-time Google sign-in. Existing accounts are never affected by this. */
export async function checkSignupAvailability(): Promise<SignupAvailability> {
  const settings = await getSignupSettings();
  if (!settings.signupsOpen) return { allowed: false, message: SIGNUPS_CLOSED_MESSAGE };
  if (settings.signupLimit !== null) {
    const accounts = await prisma.user.count();
    if (accounts >= settings.signupLimit) return { allowed: false, message: SIGNUPS_CLOSED_MESSAGE };
  }
  return { allowed: true };
}
