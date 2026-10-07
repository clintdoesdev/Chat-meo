import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { runTestTurn } from "@/lib/chat/run-test-turn";
import { prisma } from "@/lib/prisma";

const BodySchema = z.object({
  botPublicKey: z.string().min(1).max(128),
  message: z.string().max(4000).optional(),
  state: z.unknown().optional(),
  priorHistory: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .max(40)
    .optional(),
});

/**
 * The bot settings "Live preview" — runs the bot's saved, active flow exactly like a real chat
 * would, but nothing is stored: no Conversation, no Message rows, nothing in the Inbox, no
 * notifications. Engine state round-trips through the client (same as the Studio's Test drawer,
 * see runTestTurn). Only the bot's owner can preview it.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const apiKey = await prisma.botApiKey.findUnique({
    where: { publicKey: parsed.data.botPublicKey },
    select: {
      bot: {
        select: {
          userId: true,
          pythonBot: { select: { enabled: true } },
          flows: { where: { isActive: true }, take: 1, select: { id: true, graph: true } },
        },
      },
    },
  });
  if (!apiKey || apiKey.bot.userId !== session.user.id) {
    return NextResponse.json({ error: "Bot not found." }, { status: 404 });
  }

  if (apiKey.bot.pythonBot?.enabled) {
    return NextResponse.json({
      replies: [
        {
          content:
            "This bot runs in Python Bot mode, which the preview can't run without saving a conversation. Test it from its Python Bot page in the Studio.",
        },
      ],
      state: null,
      status: "AWAITING_INPUT",
    });
  }

  const flow = apiKey.bot.flows[0];
  if (!flow) {
    return NextResponse.json({
      replies: [{ content: "This bot has no published flow yet — publish it in the Studio to preview it." }],
      state: null,
      status: "ENDED",
    });
  }

  const result = await runTestTurn({
    graph: flow.graph,
    flowId: flow.id,
    state: parsed.data.state ?? undefined,
    message: parsed.data.message,
    sessionId: `preview-${session.user.id}`,
    priorHistory: parsed.data.priorHistory,
  });
  if (result.kind === "invalid_graph") {
    return NextResponse.json({ error: "This bot's flow couldn't be loaded." }, { status: 400 });
  }
  return NextResponse.json({ replies: result.replies, state: result.state, status: result.state.status });
}
