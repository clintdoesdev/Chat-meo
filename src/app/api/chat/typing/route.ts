import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { corsHeaders } from "@/lib/chat/cors";
import { checkPublicChatAccess } from "@/lib/chat/public-access";
import { prisma } from "@/lib/prisma";

const BodySchema = z.object({ botPublicKey: z.string().min(1).max(128), visitorId: z.string().min(1).max(200) });

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/** "The customer is typing" heartbeat — the chat page sends one every few seconds while the
 * customer types; the Inbox shows "typing…" while the latest is fresh. */
export async function POST(request: NextRequest) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const checked = await checkPublicChatAccess(request, parsed.data.botPublicKey, parsed.data.visitorId, "typing");
  if ("response" in checked) return checked.response;

  await prisma.conversation.updateMany({
    where: { botId: checked.access.botId, visitorId: parsed.data.visitorId },
    data: { visitorTypingAt: new Date() },
  });
  return NextResponse.json({ ok: true }, { headers: checked.cors });
}
