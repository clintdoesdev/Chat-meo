import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { auth } from "@/auth";
import { PageContainer, PageHeader } from "@/components/app/app-shell";
import { AppearanceSettings } from "@/components/app/settings/appearance-settings";
import { DataSettings } from "@/components/app/settings/data-settings";
import { HelpSettings } from "@/components/app/settings/help-settings";
import { NotificationSettings, type NotificationDevice } from "@/components/app/settings/notification-settings";
import { PasswordSettings } from "@/components/app/settings/password-settings";
import { ProfileSettings } from "@/components/app/settings/profile-settings";
import { SettingsTabs } from "@/components/app/settings/settings-tabs";
import { isSettingsTab } from "@/components/app/settings/tabs";
import { TwoFactorSettings } from "@/components/app/settings/two-factor-settings";
import { WorkspaceSettings } from "@/components/app/settings/workspace-settings";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/secret-crypto";
import { normalizeTimeZone } from "@/lib/timezone";
import { totpAuthUrl } from "@/lib/totp";

export const metadata: Metadata = { title: "Settings — Chatmeo" };

/** Which browser a Web Push subscription belongs to, from the push service its endpoint uses —
 * the only thing a subscription says about where it came from. */
function browserLabel(endpoint: string): string {
  let host = "";
  try {
    host = new URL(endpoint).hostname;
  } catch {
    return "Browser";
  }
  if (host.endsWith("push.apple.com")) return "Safari (iPhone, iPad or Mac)";
  if (host.endsWith("mozilla.com")) return "Firefox";
  if (host.endsWith("notify.windows.com")) return "Microsoft Edge";
  if (host.endsWith("googleapis.com")) return "Chrome or a Chrome-based browser";
  return "Browser";
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/signin");
  const userId = session.user.id;

  const [user, pushSubscriptions, deviceTokens, botCount, conversationCount, messageCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        image: true,
        createdAt: true,
        passwordHash: true,
        twoFactorEnabled: true,
        twoFactorMethod: true,
        totpSecret: true,
      },
    }),
    prisma.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true, endpoint: true, createdAt: true } }),
    prisma.deviceToken.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true } }),
    prisma.bot.count({ where: { userId } }),
    prisma.conversation.count({ where: { bot: { userId } } }),
    prisma.message.count({ where: { conversation: { bot: { userId } } } }),
  ]);
  if (!user) redirect("/signin");

  const hasPassword = Boolean(user.passwordHash);
  const status = !user.twoFactorEnabled ? "off" : user.twoFactorMethod === "TOTP" ? "totp" : "email";

  // An unconfirmed authenticator-app setup left mid-flow — resume it instead of losing it.
  const pendingTotp =
    status === "off" && user.totpSecret
      ? await (async () => {
          const secret = decryptSecret(user.totpSecret!);
          const qrDataUrl = await QRCode.toDataURL(totpAuthUrl(secret, user.email), { margin: 1, width: 220 });
          return { qrDataUrl, secret };
        })()
      : null;

  const devices: NotificationDevice[] = [
    ...pushSubscriptions.map((subscription) => ({
      id: subscription.id,
      kind: "browser" as const,
      label: browserLabel(subscription.endpoint),
      addedAt: subscription.createdAt.toISOString(),
    })),
    ...deviceTokens.map((token) => ({
      id: token.id,
      kind: "android" as const,
      label: "Chatmeo Android app",
      addedAt: token.createdAt.toISOString(),
    })),
  ];

  const cookieStore = await cookies();
  const timeZone = normalizeTimeZone(cookieStore.get("tz")?.value);
  const counts = { bots: botCount, conversations: conversationCount, messages: messageCount };

  return (
    <PageContainer className="max-w-[1040px]">
      <PageHeader title="Settings" description={`Signed in as ${user.email}`} />

      <SettingsTabs
        initialTab={isSettingsTab(tab) ? tab : "profile"}
        panels={{
          profile: (
            <ProfileSettings
              name={user.name}
              email={user.email}
              image={user.image}
              memberSince={user.createdAt.toISOString()}
              signInMethod={hasPassword ? "Email and password" : "Google"}
            />
          ),
          appearance: <AppearanceSettings />,
          notifications: <NotificationSettings devices={devices} />,
          security: (
            <>
              <PasswordSettings hasPassword={hasPassword} />
              <TwoFactorSettings key={hasPassword ? "with-password" : "no-password"} initialStatus={status} hasPassword={hasPassword} pendingTotp={pendingTotp} />
            </>
          ),
          workspace: <WorkspaceSettings timeZone={timeZone} />,
          data: <DataSettings email={user.email} hasPassword={hasPassword} counts={counts} />,
          help: <HelpSettings />,
        }}
      />
    </PageContainer>
  );
}
