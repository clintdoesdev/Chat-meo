"use server";

import { auth } from "@/auth";
import { adaptPersistedGraph } from "@/engine/adapt-graph";
import { createInitialState } from "@/engine/executor";
import { Prisma } from "@/generated/prisma/client";
import type { ConversationDetail, ConversationSummary } from "@/lib/chat/inbox-queries";
import {
  deleteConversationForUser,
  getConversationMessagesForUser,
  listConversationsForUser,
  setConversationArchivedForUser,
} from "@/lib/chat/inbox-queries";
import { attachmentLabel, type OutgoingAttachment } from "@/lib/chat/attachments";
import { sendAgentReplyForUser } from "@/lib/chat/send-agent-reply";
import { parseFlowGraph } from "@/lib/flow-schema";
import { defaultFlowGraph } from "@/lib/flow-types";
import { prisma } from "@/lib/prisma";
import { notifyVisitorOfAgentMessage } from "@/lib/push/send";

export type { ConversationSummary, ConversationDetail };

/** Every conversation across every bot this seller owns, newest-activity-first — the Inbox list's
 * data source, both for the initial page load and for InboxView's polling refresh (see its
 * useEffect) so an incoming message shows up without a manual reload. */
export async function listConversations(): Promise<ConversationSummary[]> {
  const session = await auth();
  if (!session?.user?.id) return [];
  return listConversationsForUser(session.user.id);
}

/** Full transcript for one conversation, scoped to bots the signed-in user owns. */
export async function getConversationMessages(conversationId: string): Promise<ConversationDetail | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return getConversationMessagesForUser(session.user.id, conversationId);
}

/**
 * Lets the seller reply directly from the Inbox, as themselves rather than the bot. Deliberately
 * leaves conversation.status untouched — see sendAgentReplyForUser's own comment
 * (src/lib/chat/send-agent-reply.ts) for why forcing every manual reply into HANDOFF was itself a
 * bug (it permanently stuck a perfectly normal conversation showing "Needs a human").
 *
 * The customer's open chat page picks the reply up on its next poll, and every device they turned
 * notifications on for gets a push (see sendAgentReplyForUser).
 *
 * `replyToId`, when given (the Inbox's swipe/reply-to-message action), is stored on the new
 * Message so the Inbox can render it as a quoted reply. Silently ignored (not an error) if it
 * doesn't resolve to a message in this same conversation.
 */
export async function sendAgentReply(
  conversationId: string,
  content: string,
  replyToId?: string,
  attachment?: OutgoingAttachment,
): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  return sendAgentReplyForUser(session.user.id, conversationId, content, replyToId, attachment);
}

/** "The seller is typing" heartbeat for the customer's chat (see /api/chat/history's
 * agentTyping) — the Inbox composer sends one every few seconds while the seller types. */
export async function markAgentTyping(conversationId: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) return;
  await prisma.conversation.updateMany({
    where: { id: conversationId, bot: { userId: session.user.id } },
    data: { agentTypingAt: new Date() },
  });
}

/** Stars or unstars a single message — purely an Inbox organization concept (like
 * Conversation.archived), no effect on engine/bot behavior. Scoped to bots the signed-in user
 * owns via the conversation → bot relation. */
export async function toggleMessageStar(messageId: string, starred: boolean): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { conversation: { select: { bot: { select: { userId: true } } } } },
  });
  if (!message || message.conversation.bot.userId !== session.user.id) return { error: "Message not found." };

  await prisma.message.update({ where: { id: messageId }, data: { starred } });
  return { error: null };
}

/** Permanently deletes a single message — the per-message counterpart to deleteConversation.
 * Unlike deleting a whole conversation, this only removes this one row from the transcript (any
 * reply that quoted it just loses its quote, per replyToId's onDelete: SetNull). */
export async function deleteMessage(messageId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { conversation: { select: { bot: { select: { userId: true } } } } },
  });
  if (!message || message.conversation.bot.userId !== session.user.id) return { error: "Message not found." };

  await prisma.message.delete({ where: { id: messageId } });
  return { error: null };
}

/** Sets (or clears, with `emoji: null`) the seller's own reaction to a message — purely an Inbox
 * annotation (see Message.agentReaction's schema doc comment). */
export async function setMessageReaction(messageId: string, emoji: string | null): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { conversation: { select: { bot: { select: { userId: true } } } } },
  });
  if (!message || message.conversation.bot.userId !== session.user.id) return { error: "Message not found." };

  await prisma.message.update({ where: { id: messageId }, data: { agentReaction: emoji } });
  return { error: null };
}

/** Forwards one message's content to a different conversation — possibly a different bot,
 * anything the signed-in seller owns. Persisted in the target conversation tagged `forwarded`
 * (see Message.forwarded's schema doc comment) so it reads distinctly from a typed reply, and
 * delivered to that customer exactly like a typed reply (their chat page + a push). */
export async function forwardMessage(messageId: string, targetConversationId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const [source, target] = await Promise.all([
    prisma.message.findUnique({
      where: { id: messageId },
      select: {
        content: true,
        contentType: true,
        caption: true,
        conversation: { select: { bot: { select: { userId: true } } } },
      },
    }),
    prisma.conversation.findUnique({
      where: { id: targetConversationId },
      select: { id: true, bot: { select: { userId: true } } },
    }),
  ]);

  if (!source || source.conversation.bot.userId !== session.user.id) return { error: "Message not found." };
  if (!target || target.bot.userId !== session.user.id) return { error: "Conversation not found." };

  // See sendAgentReply's comment above — a forwarded message is still just an AGENT message,
  // and shouldn't force the target conversation into "Needs a human" any more than a typed
  // reply should.
  await prisma.message.create({
    data: {
      conversationId: target.id,
      role: "AGENT",
      content: source.content,
      contentType: source.contentType,
      caption: source.caption,
      forwarded: true,
    },
  });

  notifyVisitorOfAgentMessage(
    target.id,
    source.contentType === "TEXT" ? source.content : (source.caption ?? attachmentLabel(source.contentType, null)),
  );
  return { error: null };
}

/** Blocks or unblocks a visitor — the engine permanently skips a blocked conversation (see
 * runChatTurn) and it's excluded from "new message" push notifications, but inbound messages
 * still get stored so the seller keeps a record. See Conversation.blocked's schema doc comment
 * for why this is enforced entirely on our side. */
export async function setConversationBlocked(conversationId: string, blocked: boolean): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { bot: { select: { userId: true } } },
  });
  if (!conversation || conversation.bot.userId !== session.user.id) return { error: "Conversation not found." };

  await prisma.conversation.update({ where: { id: conversationId }, data: { blocked } });
  return { error: null };
}

/** Hands a conversation back to normal — clears HANDOFF (or just closes out an OPEN one the
 * seller considers done). The conversation itself is never re-created (see runChatTurn: one row
 * per visitor, permanently) — the *next* message from this visitor reuses this same row, with
 * the engine reset back to Start so it reads as a fresh interaction rather than staying mute. */
export async function resolveConversation(conversationId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { bot: { select: { userId: true } } },
  });
  if (!conversation || conversation.bot.userId !== session.user.id) return { error: "Conversation not found." };

  await prisma.conversation.update({ where: { id: conversationId }, data: { status: "RESOLVED" } });
  return { error: null };
}

/** Immediately resets this conversation's bot flow back to Start and reopens it — the explicit,
 * right-now counterpart to what already happens lazily the next time a RESOLVED conversation
 * gets a new inbound message. Mainly useful to hand a HANDOFF conversation straight back to the
 * bot without waiting for (or requiring) the customer to message again first. */
export async function restartBotForConversation(conversationId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      bot: {
        select: { userId: true, flows: { where: { isActive: true }, take: 1, select: { graph: true } } },
      },
    },
  });
  if (!conversation || conversation.bot.userId !== session.user.id) return { error: "Conversation not found." };

  const flowRow = conversation.bot.flows[0];
  if (!flowRow) return { error: "This bot has no active flow to restart." };

  const graph = adaptPersistedGraph(parseFlowGraph(flowRow.graph) ?? defaultFlowGraph());
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { engineState: createInitialState(graph), status: "OPEN" },
  });
  return { error: null };
}

/** Permanently deletes a conversation and its full transcript (Message rows cascade — see the
 * schema). Unlike archiving, this can't be undone. */
export async function deleteConversation(conversationId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };
  return deleteConversationForUser(session.user.id, conversationId);
}

/** Permanently deletes every conversation in `conversationIds` (and their transcripts) in one
 * go — the "Delete all" bulk action for whatever the Inbox's current filter/search/folder has
 * narrowed the list down to; the caller decides which ids that is, this just enforces ownership.
 * Scoped to bots the signed-in user owns via the relation filter, so an id for someone else's
 * conversation is silently skipped rather than deleted — same trust boundary as the single-
 * conversation delete above, just batched. Unlike archiving, this can't be undone. */
export async function deleteConversations(conversationIds: string[]): Promise<{ error: string | null; deletedCount: number }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in.", deletedCount: 0 };
  if (conversationIds.length === 0) return { error: null, deletedCount: 0 };

  const result = await prisma.conversation.deleteMany({
    where: { id: { in: conversationIds }, bot: { userId: session.user.id } },
  });
  return { error: null, deletedCount: result.count };
}

/** Archiving is purely an Inbox organization concept (see Conversation.archived's schema doc
 * comment) — it hides a conversation from the default view without touching `status`, so it has
 * no effect on whether the bot keeps replying. */
export async function setConversationArchived(conversationId: string, archived: boolean): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };
  return setConversationArchivedForUser(session.user.id, conversationId, archived);
}

export type FolderSummary = { id: string; name: string };

/** All of this seller's folders, spanning every bot — folders aren't scoped to one bot since the
 * Inbox itself already spans all of them. */
export async function listFolders(): Promise<FolderSummary[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  return prisma.conversationFolder.findMany({
    where: { userId: session.user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function createFolder(name: string): Promise<{ folder: FolderSummary | null; error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { folder: null, error: "Not signed in." };

  const trimmed = name.trim();
  if (!trimmed) return { folder: null, error: "Folder name can't be empty." };

  try {
    const folder = await prisma.conversationFolder.create({
      data: { userId: session.user.id, name: trimmed },
      select: { id: true, name: true },
    });
    return { folder, error: null };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { folder: null, error: "You already have a folder with that name." };
    }
    throw error;
  }
}

/** Deletes a folder — conversations inside it aren't deleted, just unassigned (see the schema's
 * onDelete: SetNull on Conversation.folder). */
export async function deleteFolder(folderId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const folder = await prisma.conversationFolder.findUnique({ where: { id: folderId }, select: { userId: true } });
  if (!folder || folder.userId !== session.user.id) return { error: "Folder not found." };

  await prisma.conversationFolder.delete({ where: { id: folderId } });
  return { error: null };
}

/** Moves a conversation into `folderId`, or out of any folder when null. */
export async function assignConversationToFolder(
  conversationId: string,
  folderId: string | null,
): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not signed in." };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { bot: { select: { userId: true } } },
  });
  if (!conversation || conversation.bot.userId !== session.user.id) return { error: "Conversation not found." };

  if (folderId) {
    const folder = await prisma.conversationFolder.findUnique({ where: { id: folderId }, select: { userId: true } });
    if (!folder || folder.userId !== session.user.id) return { error: "Folder not found." };
  }

  await prisma.conversation.update({ where: { id: conversationId }, data: { folderId } });
  return { error: null };
}

export type ExportResult = { text: string | null; error: string | null };

const MAX_EXPORT_CONVERSATIONS = 500;

function formatExportTimestamp(date: Date): string {
  return date.toISOString().slice(0, 16).replace("T", " ");
}

function exportRoleLabel(role: "BOT" | "USER" | "AGENT", visitorId: string): string {
  if (role === "USER") return visitorId;
  if (role === "AGENT") return "You";
  return "Bot";
}

const EXPORT_MEDIA_LABEL: Record<"IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO", string> = {
  IMAGE: "Image",
  DOCUMENT: "Document",
  VIDEO: "Video",
  AUDIO: "Audio",
};

function exportMessageLine(
  message: {
    role: "BOT" | "USER" | "AGENT";
    content: string;
    contentType: "TEXT" | "IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO";
    caption: string | null;
    fileName: string | null;
    createdAt: Date;
  },
  visitorId: string,
): string {
  const body =
    message.contentType === "TEXT"
      ? message.content
      : `[${EXPORT_MEDIA_LABEL[message.contentType]}${message.fileName ? `: ${message.fileName}` : ""}${message.caption ? ` — ${message.caption}` : ""}]`;
  return `[${formatExportTimestamp(message.createdAt)}] ${exportRoleLabel(message.role, visitorId)}: ${body}`;
}

/**
 * Exports full transcripts as one plain-text document — meant to be downloaded and, e.g., pasted
 * into a chat with an AI assistant to review reply/logic issues against real conversations, not
 * just the Studio Test drawer's synthetic ones. `conversationIds` omitted or empty exports every
 * conversation across every bot this seller owns (capped at MAX_EXPORT_CONVERSATIONS, newest
 * first); otherwise only those ids — still scoped to bots this seller owns, same as every other
 * action here. An inbound image's actual bytes are never included (that data: URI would make the
 * export enormous and isn't useful pasted into a chat) — just a bracketed placeholder and its
 * caption, if any.
 */
export async function exportConversationsAsText(conversationIds?: string[]): Promise<ExportResult> {
  const session = await auth();
  if (!session?.user?.id) return { text: null, error: "Not signed in." };

  const conversations = await prisma.conversation.findMany({
    where: {
      bot: { userId: session.user.id },
      ...(conversationIds && conversationIds.length > 0 ? { id: { in: conversationIds } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_CONVERSATIONS,
    select: {
      visitorId: true,
      status: true,
      createdAt: true,
      bot: { select: { name: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        select: { role: true, content: true, contentType: true, caption: true, fileName: true, createdAt: true },
      },
    },
  });

  if (conversations.length === 0) return { text: null, error: "No conversations to export." };

  const sections = conversations.map((conversation) => {
    const header = [
      `Bot: ${conversation.bot.name} · Visitor: ${conversation.visitorId} · Status: ${conversation.status}`,
      `Started: ${formatExportTimestamp(conversation.createdAt)}`,
    ].join("\n");
    const body =
      conversation.messages.length > 0
        ? conversation.messages.map((m) => exportMessageLine(m, conversation.visitorId)).join("\n")
        : "(no messages)";
    return `${"=".repeat(60)}\n${header}\n${"-".repeat(60)}\n${body}`;
  });

  const text = [
    `Chatmeo export — ${new Date().toISOString()}`,
    `${conversations.length} conversation${conversations.length === 1 ? "" : "s"}`,
    "",
    ...sections,
  ].join("\n\n");

  return { text, error: null };
}
