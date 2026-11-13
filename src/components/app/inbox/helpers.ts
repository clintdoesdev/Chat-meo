import type { ConversationDetail, ConversationSummary } from "@/lib/actions/inbox";
import { mediaPreview, type MessageContentTypeDto } from "@/lib/message-preview";

export type DetailMessage = ConversationDetail["messages"][number];

/** "all" | "UNREAD" | "HANDOFF" | "OPEN" | "RESOLVED" | "ARCHIVED" | `folder:${id}`. */
export type Filter = string;

export const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "UNREAD", label: "Unread" },
  { value: "HANDOFF", label: "Needs you" },
  { value: "OPEN", label: "With bot" },
  { value: "RESOLVED", label: "Resolved" },
];

export function customerName(visitorId: string): string {
  return `Customer ${visitorId.slice(0, 8)}`;
}

export function isUnread(conversation: ConversationSummary): boolean {
  return conversation.unread && conversation.unreadCount > 0;
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "2:05 PM" for today, "Yesterday", a weekday within the last week, else a short date. */
export function listTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;
  if (date.getTime() >= startOfToday) return clockTime(iso);
  if (date.getTime() >= startOfToday - dayMs) return "Yesterday";
  if (date.getTime() >= startOfToday - 6 * dayMs) return date.toLocaleDateString(undefined, { weekday: "short" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function dayDividerLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export type RenderItem =
  | { kind: "divider"; key: string; label: string }
  | { kind: "message"; message: DetailMessage; firstInRun: boolean; lastInRun: boolean };

/**
 * Turns a flat message list into what the thread renders: a divider at each change of day, and
 * each message tagged with whether it starts and/or ends a run from the same sender — the first
 * of a run gets extra space above, the last one gets the time and read receipt underneath.
 */
export function buildRenderItems(messages: DetailMessage[]): RenderItem[] {
  const items: RenderItem[] = [];
  let lastDay: string | null = null;
  let lastRole: DetailMessage["role"] | null = null;
  let previous: Extract<RenderItem, { kind: "message" }> | null = null;
  for (const message of messages) {
    const day = new Date(message.createdAt).toDateString();
    if (day !== lastDay) {
      items.push({ kind: "divider", key: `divider-${message.id}`, label: dayDividerLabel(message.createdAt) });
      lastDay = day;
      lastRole = null;
    }
    const firstInRun = message.role !== lastRole;
    if (firstInRun && previous) previous.lastInRun = true;
    const item: Extract<RenderItem, { kind: "message" }> = { kind: "message", message, firstInRun, lastInRun: false };
    items.push(item);
    previous = item;
    lastRole = message.role;
  }
  if (previous) previous.lastInRun = true;
  return items;
}

/** One-line stand-in for a quoted message — the "replying to" bar and the quote inside a bubble. */
export function quotePreviewText(message: { content: string; contentType: MessageContentTypeDto; caption: string | null }): string {
  return mediaPreview(message.contentType, message.content, message.caption);
}

export function quotePreviewLabel(role: "BOT" | "USER" | "AGENT", visitorId: string): string {
  if (role === "USER") return customerName(visitorId);
  if (role === "AGENT") return "You";
  return "Bot";
}

const FIRST_URL_PATTERN = /https?:\/\/[^\s<>"']+/i;
const TRAILING_URL_PUNCTUATION = /[.,!?;:'")\]]+$/;

/** The first http(s) URL in a plain-text message, trimmed of the punctuation a sentence would
 * end it with — what the link preview card is fetched for. */
export function extractFirstUrl(text: string): string | null {
  const match = FIRST_URL_PATTERN.exec(text);
  return match ? match[0].replace(TRAILING_URL_PUNCTUATION, "") : null;
}

/** Saves `text` as a file from the browser — no server round trip beyond the export call that
 * produced it. */
export function downloadTextFile(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
