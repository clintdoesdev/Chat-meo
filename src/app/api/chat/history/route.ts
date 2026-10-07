import { after, NextResponse, type NextRequest } from "next/server";
import { corsHeaders } from "@/lib/chat/cors";
import { isTypingFresh } from "@/lib/chat/presence";
import { checkPublicChatAccess } from "@/lib/chat/public-access";
import { prisma } from "@/lib/prisma";

/** How often "the customer has the chat open" is written back, at most. */
const SEEN_WRITE_INTERVAL_MS = 20_000;

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/**
 * Lets the widget restore a returning visitor's conversation on load, instead of starting a
 * fresh one every time the iframe re-opens — and, polled while the chat is open, is how a
 * human's reply from the Inbox shows up live, along with the seller's "typing…" state and read
 * receipts. Scoped by (botPublicKey, visitorId) together — visitorId is effectively a bearer
 * credential here (same trust model /api/chat already uses for that pair), so this intentionally
 * never lists or searches across visitors.
 *
 * `seen=1` (sent while the chat is actually on screen) records that the customer is looking at
 * it — that's what turns the seller's own replies to "read" in the Inbox.
 */
export async function GET(request: NextRequest) {
  const botPublicKey = request.nextUrl.searchParams.get("botPublicKey");
  const visitorId = request.nextUrl.searchParams.get("visitorId");
  const cors = corsHeaders(request.headers.get("origin"));
  if (!botPublicKey || !visitorId) {
    return NextResponse.json({ error: "Missing botPublicKey or visitorId." }, { status: 400, headers: cors });
  }

  const checked = await checkPublicChatAccess(request, botPublicKey, visitorId, "history");
  if ("response" in checked) return checked.response;

  const conversation = await prisma.conversation.findFirst({
    where: { botId: checked.access.botId, visitorId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      lastReadAt: true,
      agentTypingAt: true,
      visitorLastSeenAt: true,
      visitorEmail: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          content: true,
          contentType: true,
          caption: true,
          fileName: true,
          createdAt: true,
          replyTo: { select: { id: true, role: true, content: true, contentType: true, caption: true, fileName: true } },
        },
      },
    },
  });

  if (!conversation) {
    return NextResponse.json(
      { found: false, messages: [], ended: false, status: null, agentTyping: false, sellerReadAt: null, hasEmail: false },
      { headers: cors },
    );
  }

  if (request.nextUrl.searchParams.get("seen") === "1") {
    const lastSeen = conversation.visitorLastSeenAt?.getTime() ?? 0;
    if (Date.now() - lastSeen > SEEN_WRITE_INTERVAL_MS) {
      after(() =>
        prisma.conversation
          .update({ where: { id: conversation.id }, data: { visitorLastSeenAt: new Date() } })
          .catch((error) => console.error("[chat] failed to record seen", { error })),
      );
    }
  }

  return NextResponse.json(
    {
      found: true,
      messages: conversation.messages.map((message) => ({
        ...message,
        // Only what a quote needs — never another attachment's full bytes a second time.
        replyTo: message.replyTo
          ? {
              id: message.replyTo.id,
              role: message.replyTo.role,
              contentType: message.replyTo.contentType,
              text:
                message.replyTo.contentType === "TEXT"
                  ? message.replyTo.content.slice(0, 160)
                  : (message.replyTo.caption ?? message.replyTo.fileName ?? null),
            }
          : null,
      })),
      // The conversation's lifecycle status — HANDOFF means a human has it, and the chat page
      // shows that (and keeps polling for their reply) instead of treating the chat as over.
      status: conversation.status,
      agentTyping: isTypingFresh(conversation.agentTypingAt),
      // When the business last opened this chat — customer messages before it show as read.
      sellerReadAt: conversation.lastReadAt?.toISOString() ?? null,
      hasEmail: Boolean(conversation.visitorEmail),
      // Kept for headless integrations written against the old response shape. Nothing ends a
      // conversation for good any more: a RESOLVED one restarts the bot on the next message.
      ended: false,
    },
    { headers: cors },
  );
}
