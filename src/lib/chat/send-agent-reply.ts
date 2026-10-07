import { prisma } from "@/lib/prisma";
import { notifyVisitorOfAgentMessage } from "@/lib/push/send";

/**
 * The actual "send a manual reply" logic, taking an already-authenticated `userId` rather than
 * resolving a session itself — shared by src/lib/actions/inbox.ts's sendAgentReply (the web
 * Server Action, which resolves userId from the NextAuth cookie session) and the mobile REST API
 * (src/app/api/v1/conversations/[id]/messages/route.ts, which resolves it from a Bearer token).
 *
 * Delivery to the customer is two-pronged: their chat page (if open) picks the new message up on
 * its next poll of /api/chat/history, and every device they turned notifications on for gets a
 * push right away (notifyVisitorOfAgentMessage) — which is what reaches them when the page is
 * closed or the installed app is in the background.
 */
export async function sendAgentReplyForUser(
  userId: string,
  conversationId: string,
  content: string,
  replyToId?: string,
): Promise<{ error: string | null }> {
  const trimmed = content.trim();
  if (!trimmed) return { error: "Message can't be empty." };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, bot: { select: { userId: true } } },
  });
  if (!conversation || conversation.bot.userId !== userId) return { error: "Conversation not found." };

  const quoted = replyToId
    ? await prisma.message.findUnique({ where: { id: replyToId }, select: { conversationId: true } })
    : null;
  const resolvedReplyToId = quoted && quoted.conversationId === conversationId ? replyToId : undefined;

  // Deliberately doesn't touch conversation.status — forcing every manual reply into HANDOFF
  // permanently stuck perfectly normal conversations showing "Needs a human".
  await prisma.message.create({
    data: { conversationId, role: "AGENT", content: trimmed, replyToId: resolvedReplyToId },
  });

  notifyVisitorOfAgentMessage(conversationId, trimmed);
  return { error: null };
}
