import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const BodySchema = z.object({
  oldEndpoint: z.string().url().max(2048),
  subscription: z.object({
    endpoint: z.string().url().max(2048),
    keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
  }),
});

/**
 * Called by both service workers (public/sw.js for sellers, public/c/sw.js for customers) from
 * their `pushsubscriptionchange` handler — the browser rotated or expired a push subscription in
 * the background, with no page open to notice. Moves whatever row owned the old endpoint over to
 * the new one, so notifications keep arriving instead of silently stopping until the next visit.
 *
 * No session is needed (a service worker has none to send for a customer): knowing the old
 * endpoint — an unguessable, per-device capability URL only that browser and our database hold —
 * is the proof of ownership, and all it can do is re-point that same row.
 */
export async function POST(request: NextRequest) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const { oldEndpoint, subscription } = parsed.data;
  const keys = { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth };

  if (oldEndpoint === subscription.endpoint) {
    await Promise.all([
      prisma.pushSubscription.updateMany({ where: { endpoint: oldEndpoint }, data: keys }),
      prisma.visitorPushSubscription.updateMany({ where: { endpoint: oldEndpoint }, data: keys }),
    ]);
    return NextResponse.json({ ok: true });
  }

  const [seller, visitor] = await Promise.all([
    prisma.pushSubscription.findUnique({ where: { endpoint: oldEndpoint } }),
    prisma.visitorPushSubscription.findUnique({ where: { endpoint: oldEndpoint } }),
  ]);
  if (!seller && !visitor) return NextResponse.json({ error: "Unknown subscription." }, { status: 404 });

  if (seller) {
    await prisma.$transaction([
      prisma.pushSubscription.deleteMany({ where: { endpoint: { in: [oldEndpoint, subscription.endpoint] } } }),
      prisma.pushSubscription.create({ data: { userId: seller.userId, endpoint: subscription.endpoint, ...keys } }),
    ]);
  }
  if (visitor) {
    await prisma.$transaction([
      prisma.visitorPushSubscription.deleteMany({ where: { endpoint: { in: [oldEndpoint, subscription.endpoint] } } }),
      prisma.visitorPushSubscription.create({
        data: { botId: visitor.botId, visitorId: visitor.visitorId, endpoint: subscription.endpoint, ...keys },
      }),
    ]);
  }

  return NextResponse.json({ ok: true });
}
