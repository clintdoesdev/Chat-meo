import { after } from "next/server";
import { appOrigin } from "@/lib/app-origin";
import { sendVisitorReplyEmail } from "@/lib/email/send";
import { prisma } from "@/lib/prisma";
import { ensurePushConfigured, getVapidConfigError, webpush } from "@/lib/push/vapid";

export type PushPayload = {
  title: string;
  body: string;
  /** App path to open (or focus) when the notification is clicked — see public/sw.js. Seller
   * notifications about one conversation should use inboxUrl() so the tap lands in it. */
  url: string;
  /** The specific conversation this notification is about, if any — the service workers use it as the notification `tag` so a burst of messages in one conversation
   * collapses into a single, updated notification instead of a stack. */
  conversationId?: string;
  /** Notification icon — the bot's own avatar on customer notifications. Seller ones fall back to
   * the Chatmeo icon in sw.js. */
  icon?: string;
};

/** Seller-side deep link into one conversation — see InboxView's initialConversationId. */
export function inboxUrl(conversationId: string): string {
  return `/app/inbox?c=${encodeURIComponent(conversationId)}`;
}

/** Shared web-push send options. `urgency: "high"` is what lets the push service wake an idle
 * Android phone (Doze) right away instead of batching the delivery for later — the difference
 * between "instant" and "shows up 10 minutes later". The TTL keeps a notification queued for a
 * device that's offline (flight mode, dead battery) for a day rather than dropping it. */
const WEB_PUSH_OPTIONS = { TTL: 60 * 60 * 24, urgency: "high" as const };

type WebPushTarget = { endpoint: string; p256dh: string; auth: string };

type WebPushResult = { sent: number; failed: { statusCode?: number; message: string }[]; staleEndpoints: string[] };

/** One payload to many browser subscriptions, retrying a transient failure (push service 429/5xx
 * or a network blip) once before giving up on that device, and reporting which endpoints the
 * push service says are gone for good (404/410) so the caller can prune them. Never throws. */
async function deliverWebPush(targets: WebPushTarget[], payload: PushPayload, logContext: object): Promise<WebPushResult> {
  const body = JSON.stringify(payload);
  const result: WebPushResult = { sent: 0, failed: [], staleEndpoints: [] };

  await Promise.all(
    targets.map(async (target) => {
      const subscription = { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } };
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          await webpush.sendNotification(subscription, body, WEB_PUSH_OPTIONS);
          result.sent += 1;
          return;
        } catch (error) {
          const statusCode = (error as { statusCode?: number }).statusCode;
          const message = error instanceof Error ? error.message : String(error);
          if (statusCode === 404 || statusCode === 410) {
            result.staleEndpoints.push(target.endpoint);
            result.failed.push({ statusCode, message });
            return;
          }
          const retryable = statusCode === undefined || statusCode === 429 || statusCode >= 500;
          if (attempt < 2 && retryable) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            continue;
          }
          console.error("[push] web push send failed", { ...logContext, statusCode, error });
          result.failed.push({ statusCode, message });
          return;
        }
      }
    }),
  );

  return result;
}

export type WebPushDiagnostics =
  | { configured: false; configError: string | null }
  | { configured: true; subscriptionCount: number; sent: number; failed: { statusCode?: number; message: string }[] };

export type PushDiagnostics = { webPush: WebPushDiagnostics };

/** Pushes a notification to every browser/installed web app this user turned notifications on
 * in. Errors are logged, never thrown, so a push failure never breaks the caller's own request;
 * a subscription the push service reports as gone has its row pruned here. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  await sendWebPush(userId, payload);
}

/** Same send as sendPushToUser, but returns what actually happened — used by the "send me a
 * test push" diagnostic (/api/push/test) so delivery can be checked without server log access. */
export async function sendTestPush(userId: string): Promise<PushDiagnostics> {
  const payload: PushPayload = {
    title: "Chatmeo test notification",
    body: "If you can see this, push notifications are working for this device.",
    url: "/app/inbox",
  };
  return { webPush: await sendWebPush(userId, payload) };
}

async function sendWebPush(userId: string, payload: PushPayload): Promise<WebPushDiagnostics> {
  if (!ensurePushConfigured()) {
    const configError = getVapidConfigError();
    console.warn(
      configError ? "[push] VAPID keys are set but invalid — skipping web push" : "[push] VAPID keys not set — skipping web push",
      { userId, configError },
    );
    return { configured: false, configError };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
    select: { endpoint: true, p256dh: true, auth: true },
  });
  if (subscriptions.length === 0) return { configured: true, subscriptionCount: 0, sent: 0, failed: [] };

  const { sent, failed, staleEndpoints } = await deliverWebPush(subscriptions, payload, { userId });
  if (staleEndpoints.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: staleEndpoints } } });
  }

  return { configured: true, subscriptionCount: subscriptions.length, sent, failed };
}

/** Pushes to every device a *customer* turned notifications on for in this bot's chat (see
 * VisitorPushSubscription in prisma/schema.prisma) — the customer-side counterpart to
 * sendPushToUser. Same never-throws, prune-dead-endpoints contract. */
export async function sendPushToVisitor(botId: string, visitorId: string, payload: PushPayload): Promise<{ sent: number; subscriptionCount: number }> {
  if (!ensurePushConfigured()) {
    console.warn("[push] VAPID keys not set or invalid — skipping customer push", { botId });
    return { sent: 0, subscriptionCount: 0 };
  }

  const subscriptions = await prisma.visitorPushSubscription.findMany({
    where: { botId, visitorId },
    select: { endpoint: true, p256dh: true, auth: true },
  });
  if (subscriptions.length === 0) return { sent: 0, subscriptionCount: 0 };

  const { sent, staleEndpoints } = await deliverWebPush(subscriptions, payload, { botId });
  if (staleEndpoints.length > 0) {
    await prisma.visitorPushSubscription.deleteMany({ where: { endpoint: { in: staleEndpoints } } });
  }
  return { sent, subscriptionCount: subscriptions.length };
}

const PREVIEW_MAX_CHARS = 140;

function previewText(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_MAX_CHARS ? `${flat.slice(0, PREVIEW_MAX_CHARS - 1)}…` : flat;
}

/**
 * Tells the customer a human replied: "<Bot name>: <message>" on every device they turned
 * notifications on for, opening their chat when tapped. Deferred via after() so the seller's own
 * send never waits on a push service round trip (and a serverless function can't freeze before
 * the push actually goes out, the way a bare unawaited promise could). Safe to call from a
 * Server Action or route handler; failures are logged, never thrown.
 */
export function notifyVisitorOfAgentMessage(conversationId: string, text: string): void {
  after(async () => {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: {
          visitorId: true,
          visitorEmail: true,
          visitorEmailedAt: true,
          visitorLastSeenAt: true,
          bot: { select: { id: true, name: true, apiKeys: { take: 1, select: { publicKey: true } } } },
        },
      });
      const publicKey = conversation?.bot.apiKeys[0]?.publicKey;
      if (!conversation || !publicKey) return;

      const body = previewText(text);
      const push = await sendPushToVisitor(conversation.bot.id, conversation.visitorId, {
        title: conversation.bot.name,
        body,
        url: `/c/${publicKey}`,
        conversationId,
        icon: `/c/${publicKey}/icon/192`,
      });

      // Email fallback: when no device could be pushed (never allowed notifications, an iPhone
      // that never installed the app, every subscription expired) and the customer isn't looking
      // at the chat right now, so the reply still reaches them. At most one email per 10 minutes
      // per conversation — a burst of replies is one "they replied" email, not ten.
      const now = Date.now();
      const activeNow = conversation.visitorLastSeenAt && now - conversation.visitorLastSeenAt.getTime() < 60_000;
      const recentlyEmailed = conversation.visitorEmailedAt && now - conversation.visitorEmailedAt.getTime() < 10 * 60_000;
      if (push.sent === 0 && conversation.visitorEmail && !activeNow && !recentlyEmailed) {
        const link = `${await appOrigin()}/c/${publicKey}?v=${encodeURIComponent(conversation.visitorId)}`;
        await sendVisitorReplyEmail(conversation.visitorEmail, conversation.bot.name, body, link);
        await prisma.conversation.update({ where: { id: conversationId }, data: { visitorEmailedAt: new Date() } });
      }
    } catch (error) {
      console.error("[push] failed to notify visitor of agent message", { conversationId, error });
    }
  });
}

/**
 * Tells the seller a customer wrote in while a human is needed — a HANDOFF conversation the bot
 * no longer answers, so without this the message would sit unseen until someone happened to open
 * the Inbox. Same after()/never-throws contract as notifyVisitorOfAgentMessage.
 */
export function notifySellerOfVisitorMessage(userId: string, botName: string, conversationId: string, text: string): void {
  after(() =>
    sendPushToUser(userId, {
      title: `New message · ${botName}`,
      body: previewText(text),
      url: inboxUrl(conversationId),
      conversationId,
    }).catch((error) => console.error("[push] failed to notify seller of visitor message", { conversationId, error })),
  );
}
