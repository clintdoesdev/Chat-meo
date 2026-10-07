import { AttachmentSchema } from "@/lib/chat/attachment-schema";
import { attachmentLabel } from "@/lib/chat/attachments";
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
  /** A photo/video/document/voice note (unvalidated input) — `content` is then its caption. */
  rawAttachment?: unknown,
): Promise<{ error: string | null }> {
  const trimmed = content.trim();
  let attachment = null;
  if (rawAttachment !== undefined && rawAttachment !== null) {
    const parsed = AttachmentSchema.safeParse(rawAttachment);
    if (!parsed.success) return { error: "That file can't be sent (too big, or an unsupported type)." };
    attachment = parsed.data;
  }
  if (!trimmed && !attachment) return { error: "Message can't be empty." };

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
    data: attachment
      ? {
          conversationId,
          role: "AGENT",
          content: attachment.dataUri,
          contentType: attachment.kind,
          caption: trimmed || null,
          fileName: attachment.fileName ?? null,
          replyToId: resolvedReplyToId,
        }
      : { conversationId, role: "AGENT", content: trimmed, replyToId: resolvedReplyToId },
  });

  const label = attachment ? attachmentLabel(attachment.kind, attachment.fileName) : null;
  notifyVisitorOfAgentMessage(conversationId, label ? (trimmed ? `${label}: ${trimmed}` : label) : trimmed);
  return { error: null };
}
