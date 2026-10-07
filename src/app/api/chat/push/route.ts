import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isOwnHost, resolveEmbedHostname } from "@/lib/chat/origin-check";
import { getPublicBot } from "@/lib/chat/public-bot";
import { prisma } from "@/lib/prisma";
import { sendPushToVisitor } from "@/lib/push/send";
import { chatRateLimiter } from "@/lib/rate-limit";

const SubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
});

const SubscribeSchema = z.object({
  botPublicKey: z.string().min(1).max(128),
  visitorId: z.string().min(1).max(200),
  subscription: SubscriptionSchema,
  /** True only for a fresh opt-in (the customer just tapped "Turn on notifications") — sends a
   * confirmation push so they see right away that it works on this device. A silent re-sync on
   * page load leaves it off. */
  confirm: z.boolean().optional(),
});

const UnsubscribeSchema = z.object({ endpoint: z.string().url().max(2048) });

/** Only the installable chat app (/c/[publicKey], served from this app) subscribes — browsers
 * block notification permission inside a cross-origin iframe anyway, so there's no third-party
 * origin this endpoint needs to serve. */
function isSameOriginRequest(request: NextRequest): boolean {
  return isOwnHost(resolveEmbedHostname(request), request);
}

/**
 * Registers (or refreshes) a customer's push subscription for one bot's chat. Upserted on
 * `endpoint` — the push service's own per-device URL — so the chat page can safely re-send its
 * current subscription on every load (which is what keeps a subscription the browser silently
 * rotated, or a row we pruned, from going quietly dead).
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed." }, { status: 403 });

  const parsed = SubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const { botPublicKey, visitorId, subscription, confirm } = parsed.data;

  if (!(await chatRateLimiter.consume(`push:${visitorId}`))) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const bot = await getPublicBot(botPublicKey);
  if (!bot) return NextResponse.json({ error: "Bot not found." }, { status: 404 });

  const data = {
    botId: bot.botId,
    visitorId,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  };
  await prisma.visitorPushSubscription.upsert({
    where: { endpoint: subscription.endpoint },
    create: { endpoint: subscription.endpoint, ...data },
    update: data,
  });

  if (confirm) {
    after(() =>
      sendPushToVisitor(bot.botId, visitorId, {
        title: bot.name,
        body: "Notifications are on. We'll let you know here when we reply.",
        url: `/c/${botPublicKey}`,
        icon: `/c/${botPublicKey}/icon/192`,
      }).catch((error) => console.error("[push] customer confirmation push failed", { error })),
    );
  }

  return NextResponse.json({ ok: true });
}

/** Drops one device's subscription — the customer turned notifications off in the chat. */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed." }, { status: 403 });

  const parsed = UnsubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  await prisma.visitorPushSubscription.deleteMany({ where: { endpoint: parsed.data.endpoint } });
  return NextResponse.json({ ok: true });
}
