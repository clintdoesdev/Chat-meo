import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { corsHeaders } from "@/lib/chat/cors";
import { checkPublicChatAccess } from "@/lib/chat/public-access";
import { prisma } from "@/lib/prisma";

const BodySchema = z.object({
  botPublicKey: z.string().min(1).max(128),
  visitorId: z.string().min(1).max(200),
  email: z.string().trim().toLowerCase().email().max(254),
});

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}

/** The customer's "also email me when they reply" address — the fallback channel for when push
 * can't reach them (see notifyVisitorOfAgentMessage). Creates their conversation if this is the
 * very first thing they do. */
export async function POST(request: NextRequest) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That email address doesn't look right." }, { status: 400 });
  const checked = await checkPublicChatAccess(request, parsed.data.botPublicKey, parsed.data.visitorId, "email");
  if ("response" in checked) return checked.response;

  const existing = await prisma.conversation.findFirst({
    where: { botId: checked.access.botId, visitorId: parsed.data.visitorId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (existing) {
    await prisma.conversation.update({ where: { id: existing.id }, data: { visitorEmail: parsed.data.email } });
  } else {
    await prisma.conversation.create({
      data: { botId: checked.access.botId, visitorId: parsed.data.visitorId, visitorEmail: parsed.data.email },
    });
  }
  return NextResponse.json({ ok: true }, { headers: checked.cors });
}
