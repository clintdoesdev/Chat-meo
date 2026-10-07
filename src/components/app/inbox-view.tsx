"use client";

import {
  ActionsArchiveIcon,
  ActionsBlockIcon,
  ActionsCheckIcon,
  ActionsCloseIcon,
  ActionsDownloadIcon,
  ActionsDuplicateIcon,
  ActionsFolderIcon,
  ActionsMoreIcon,
  ActionsPlusIcon,
  ActionsRestartIcon,
  ActionsSearchIcon,
  ActionsStarIcon,
  ActionsTrashIcon,
  ActionsUndoIcon,
  AnimatedSpinnerIcon,
  ChannelsWidgetIcon,
  CommsUserIcon,
  StatusWarningIcon,
} from "@/components/icons";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatMessage } from "@/components/format-message";
import { MeoMark } from "@/components/meo-mark";
import {
  assignConversationToFolder,
  createFolder,
  deleteConversation,
  deleteConversations,
  deleteFolder,
  deleteMessage,
  exportConversationsAsText,
  forwardMessage,
  getConversationMessages,
  markAgentTyping,
  listConversations,
  resolveConversation,
  restartBotForConversation,
  sendAgentReply,
  setConversationArchived,
  setConversationBlocked,
  setMessageReaction,
  toggleMessageStar,
  type ConversationDetail,
  type ConversationSummary,
  type FolderSummary,
} from "@/lib/actions/inbox";
import { getLinkPreview, type LinkPreviewData } from "@/lib/actions/link-preview";
import { ChatComposer } from "@/components/chat/chat-composer";
import { VoiceNote } from "@/components/chat/voice-note";
import { Emoji, EmojiText } from "@/components/emoji";
import type { OutgoingAttachment } from "@/lib/chat/attachments";
import { isEmojiOnly } from "@/lib/emoji";
import { mediaPreview, type MessageContentTypeDto } from "@/lib/message-preview";

// A familiar quick-reaction set, so the seller's reaction options look native rather than
// invented.
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const FIRST_URL_PATTERN = /https?:\/\/[^\s<>"']+/i;
const TRAILING_URL_PUNCTUATION = /[.,!?;:'")\]]+$/;

/** The first http(s) URL in a plain-text message, if any — trimmed of trailing punctuation a
 * sentence would naturally end the URL with (a period, a closing paren, ...) so that doesn't get
 * fetched as part of the address. Used to decide whether to show a link preview card. */
function extractFirstUrl(text: string): string | null {
  const match = FIRST_URL_PATTERN.exec(text);
  return match ? match[0].replace(TRAILING_URL_PUNCTUATION, "") : null;
}

type DetailMessage = ConversationDetail["messages"][number];

export type { ConversationSummary };

// How often the conversation list and an open conversation's transcript re-fetch from the
// server, so an incoming message shows up without the seller having to reload — plain polling
// rather than a websocket/SSE channel, consistent with the rest of this app's beta-scale "keep
// it simple" approach (no queue/websocket infrastructure). Skipped while the tab
// is hidden (see the `document.hidden` checks below) so a backgrounded Inbox tab doesn't spend a
// request every few seconds for nothing.
const LIST_POLL_MS = 6000;
const DETAIL_POLL_MS = 3000;
const BASE_TITLE = "Inbox — Chatmeo";
// Scroll container is considered "at the bottom" within this many px — new messages keep
// auto-scrolling if the seller is basically already there, but not if they've scrolled up to
// read history (matches how every mainstream messaging app behaves).
const NEAR_BOTTOM_PX = 80;
// How far (px) a touch-swipe on a message has to travel before releasing it counts as "reply to
// this", rather than snapping back — matches the familiar swipe-to-reply gesture of messaging apps. Capped at
// SWIPE_MAX_PX so the row can't be dragged further than the reply icon needs to fully reveal.
const SWIPE_REPLY_THRESHOLD_PX = 44;
const SWIPE_MAX_PX = 64;

function dayDividerLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

// Short, sender-labeled preview of a quoted message — used both for the compose box's "replying
// to" bar and the inline quote rendered inside a reply bubble.
function quotePreviewText(message: { role: "BOT" | "USER" | "AGENT"; content: string; contentType: MessageContentTypeDto; caption: string | null }): string {
  return mediaPreview(message.contentType, message.content, message.caption);
}

function quotePreviewLabel(role: "BOT" | "USER" | "AGENT", visitorId: string): string {
  if (role === "USER") return visitorId;
  if (role === "AGENT") return "You";
  return "Bot";
}

type RenderItem =
  | { kind: "divider"; key: string; label: string }
  | { kind: "message"; message: DetailMessage; firstInRun: boolean };

// Groups a flat message list into day-divider + message render items — a fresh list every call
// rather than memoized, matching this file's existing "just recompute it" style for derived view
// state (see `filtered` in InboxView below).
function buildRenderItems(messages: DetailMessage[]): RenderItem[] {
  const items: RenderItem[] = [];
  let lastDay: string | null = null;
  let lastSideMine: boolean | null = null;
  for (const message of messages) {
    const day = new Date(message.createdAt).toDateString();
    if (day !== lastDay) {
      items.push({ kind: "divider", key: `divider-${message.id}`, label: dayDividerLabel(message.createdAt) });
      lastDay = day;
      lastSideMine = null;
    }
    const mine = message.role !== "USER";
    // Only the first bubble of a run from one side gets a tail, like WhatsApp.
    items.push({ kind: "message", message, firstInRun: lastSideMine !== mine });
    lastSideMine = mine;
  }
  return items;
}

// Triggers a browser download of `text` as a local file — no server round trip beyond the
// exportConversationsAsText call that already produced it. The object URL is revoked right after
// the click since the browser has already grabbed what it needs by then.
function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// "all" | "HANDOFF" | "OPEN" | "RESOLVED" | "ARCHIVED" | `folder:${id}` — kept as plain string
// rather than a template-literal union since it's compared, never pattern-matched.
type Filter = string;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "UNREAD", label: "Unread" },
  { value: "HANDOFF", label: "Needs a human" },
  { value: "OPEN", label: "Active" },
  { value: "RESOLVED", label: "Resolved" },
];

/** "14:05" for today, "Yesterday", a weekday within the last week, else a short date — the
 * WhatsApp chat-list timestamp convention. */
function listTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;
  if (date.getTime() >= startOfToday) return clockTime(iso);
  if (date.getTime() >= startOfToday - dayMs) return "Yesterday";
  if (date.getTime() >= startOfToday - 6 * dayMs) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "numeric", year: "2-digit" });
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// Warm, on-brand avatar backgrounds — picked per customer from their id so the same person
// always gets the same one, and a list of them reads as distinct people at a glance.
const AVATAR_GRADIENTS = [
  ["#FF8A3C", "#FF5C16"],
  ["#FFB067", "#FF7A1F"],
  ["#FF6A3D", "#D93A0B"],
  ["#FFC48A", "#FF9440"],
  ["#F2733A", "#B8420F"],
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return hash;
}

function CustomerAvatar({ seed, size, tone = "onCard" }: { seed: string; size: number; tone?: "onCard" | "onOrange" }) {
  const [from, to] = AVATAR_GRADIENTS[hashSeed(seed) % AVATAR_GRADIENTS.length];
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        background: tone === "onOrange" ? "#140700" : `linear-gradient(145deg, ${from}, ${to})`,
        color: tone === "onOrange" ? from : "#1a0b00",
      }}
    >
      <CommsUserIcon size={Math.round(size * 0.46)} />
    </span>
  );
}

const SWIPE_REVEAL_PX = 116;

/**
 * One Inbox list row, in the reference's style: big avatar with a square unread badge, bold name
 * + time, two-line preview. Swipe left (touch or mouse drag) to reveal round Archive/Delete
 * actions; on devices with a mouse they also fade in on hover. Rows fade up in a short stagger
 * when the list first appears.
 */
function ConversationTile({
  conversation,
  index,
  unread,
  open,
  onOpenChange,
  onSelect,
  onArchive,
  onDelete,
}: {
  conversation: ConversationSummary;
  index: number;
  unread: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const [dragX, setDragX] = useState<number | null>(null);
  const startRef = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null);
  const movedRef = useRef(false);

  const offset = dragX ?? (open ? -SWIPE_REVEAL_PX : 0);
  const progress = Math.min(1, Math.abs(offset) / SWIPE_REVEAL_PX);
  const handoff = conversation.status === "HANDOFF";

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    startRef.current = { x: event.clientX, y: event.clientY, base: open ? -SWIPE_REVEAL_PX : 0, horizontal: null };
    movedRef.current = false;
  }

  function onPointerMove(event: React.PointerEvent) {
    const start = startRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (start.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.horizontal = Math.abs(dx) > Math.abs(dy);
      if (start.horizontal) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    if (!start.horizontal) return;
    movedRef.current = true;
    setDragX(Math.max(-SWIPE_REVEAL_PX - 24, Math.min(0, start.base + dx)));
  }

  function onPointerUp() {
    const start = startRef.current;
    startRef.current = null;
    if (dragX === null || !start?.horizontal) {
      setDragX(null);
      return;
    }
    const shouldOpen = dragX < -SWIPE_REVEAL_PX / 2;
    setDragX(null);
    if (shouldOpen !== open) onOpenChange(shouldOpen);
  }

  function onClick() {
    if (movedRef.current) return;
    if (open) {
      onOpenChange(false);
      return;
    }
    onSelect();
  }

  return (
    <div
      className="inbox-tile-in group relative overflow-hidden"
      style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}
    >
      <div
        className="absolute inset-y-0 right-3 flex items-center gap-2.5 transition-opacity [@media(hover:hover)]:group-hover:!scale-100 [@media(hover:hover)]:group-hover:!opacity-100"
        style={{ opacity: progress, transform: `scale(${0.6 + 0.4 * progress})` }}
      >
        <button
          type="button"
          data-fx-skip
          onClick={onArchive}
          aria-label={conversation.archived ? "Unarchive conversation" : "Archive conversation"}
          title={conversation.archived ? "Unarchive" : "Archive"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-card-2 text-text ring-1 ring-line-2 transition hover:bg-[#252525]"
        >
          {conversation.archived ? <ActionsUndoIcon size={17} /> : <ActionsArchiveIcon size={17} />}
        </button>
        <button
          type="button"
          data-fx-skip
          onClick={onDelete}
          aria-label="Delete conversation"
          title="Delete"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-grad-orange text-white shadow-[0_8px_20px_-8px_rgba(255,92,22,.7)]"
        >
          <ActionsTrashIcon size={17} />
        </button>
      </div>

      <button
        type="button"
        data-fx-skip
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        className={`relative flex w-full touch-pan-y select-none items-center gap-[14px] bg-[#0b0b0b] py-[11px] pl-[14px] pr-[18px] text-left hover:bg-white/[.03] [@media(hover:hover)]:group-hover:pr-[128px] ${
          dragX === null ? "transition-[transform,background-color] duration-300 ease-[cubic-bezier(.22,1,.36,1)]" : ""
        }`}
        style={{ transform: `translateX(${offset}px)` }}
      >
        <CustomerAvatar seed={conversation.visitorId} size={54} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[17px] font-bold text-text">
              Customer {conversation.visitorId.slice(0, 8)}
              <span className="ml-1.5 text-[12.5px] font-medium text-muted">· {conversation.botName}</span>
            </span>
            <span className={`flex-shrink-0 text-[12.5px] ${unread || handoff ? "font-semibold text-orange-2" : "text-muted"}`}>
              {listTimestamp(conversation.lastMessageAt)}
            </span>
          </span>
          <span className="mt-[3px] flex items-center gap-2">
            <span className={`flex min-w-0 flex-1 items-center gap-1 truncate text-[15px] ${unread ? "text-text/85" : "text-muted"}`}>
              {conversation.lastMessageRole && conversation.lastMessageRole !== "USER" && (
                <ActionsCheckIcon size={14} className="flex-shrink-0 text-orange-2" />
              )}
              <span className="truncate">
                <EmojiText text={conversation.lastMessagePreview} />
              </span>
            </span>
            {unread || handoff ? (
              <span
                className="flex h-[22px] min-w-[22px] flex-shrink-0 items-center justify-center rounded-full bg-orange px-1.5 text-[12px] font-bold text-[#140700]"
                title={handoff ? "Needs a human" : "Unread messages"}
                aria-label={
                  unread && conversation.unreadCount > 0
                    ? `${conversation.unreadCount} unread message${conversation.unreadCount === 1 ? "" : "s"}`
                    : "Needs a human"
                }
              >
                {unread && conversation.unreadCount > 0
                  ? conversation.unreadCount > 999
                    ? "999+"
                    : conversation.unreadCount
                  : "!"}
              </span>
            ) : conversation.status === "RESOLVED" ? (
              <ActionsCheckIcon size={14} className="flex-shrink-0 text-muted" />
            ) : null}
          </span>
        </span>
      </button>
    </div>
  );
}

export function InboxView({
  conversations: initialConversations,
  folders: initialFolders,
  initialConversationId = null,
}: {
  conversations: ConversationSummary[];
  folders: FolderSummary[];
  /** From the Inbox's `?c=` query param — set by a push notification's deep link (see
   * public/sw.js), so tapping "New message from …" lands straight in that conversation. */
  initialConversationId?: string | null;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [folders, setFolders] = useState(initialFolders);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  // Set right before opening the "new folder" modal — null means it was opened from the general
  // folder-management chip row, an id means it was opened from a specific conversation's "Move
  // to folder" menu, so the new folder gets assigned to that conversation immediately on create.
  const [newFolderTarget, setNewFolderTarget] = useState<string | null | "closed">("closed");
  const [creatingFolder, setCreatingFolder] = useState(false);
  // Session-only "have I looked at this conversation's latest message" tracking, keyed by
  // conversation id → the lastMessageAt it had the moment it was last opened. Not persisted (no
  // schema for it) — resets on reload, which is an acceptable trade for something this cheap.
  const [lastSeenAt, setLastSeenAt] = useState<Record<string, string>>({});
  // The message currently being swiped/hover-replied-to, quoted above the compose box until sent
  // or cancelled. A lightweight snapshot rather than a live message reference, since the original
  // could scroll out, get starred/deleted, etc. while this is pending.
  const [replyingTo, setReplyingTo] = useState<DetailMessage | null>(null);
  const [starredOnly, setStarredOnly] = useState(false);
  const [starringId, setStarringId] = useState<string | null>(null);
  const [messagePendingDeleteId, setMessagePendingDeleteId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  // Briefly highlighted after jumping to a message (clicking a quote, or an in-chat search
  // match) so the seller's eye actually catches which one it landed on.
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  // In-progress touch swipe on one message row — dx is the live horizontal drag offset in px.
  const [swipe, setSwipe] = useState<{ id: string; dx: number } | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [reactingId, setReactingId] = useState<string | null>(null);
  const [forwardingMessageId, setForwardingMessageId] = useState<string | null>(null);
  const [forwardPending, setForwardPending] = useState(false);
  const [forwardError, setForwardError] = useState<string | null>(null);
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingConversationId, setExportingConversationId] = useState<string | null>(null);

  // Which list row is swiped open to reveal its Archive/Delete actions (one at a time, like the
  // reference design) and which row's Delete is awaiting confirmation.
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [rowDeleteTarget, setRowDeleteTarget] = useState<{ id: string; visitorId: string } | null>(null);
  const [rowDeleting, setRowDeleting] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const lastTypingPingRef = useRef(0);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const sendingReplyRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());
  const swipeStartRef = useRef<{ id: string; x: number } | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = conversations
    .filter((c) => {
      if (filter === "ARCHIVED") return c.archived;
      if (filter.startsWith("folder:")) return !c.archived && c.folderId === filter.slice("folder:".length);
      if (c.archived) return false;
      if (filter === "UNREAD") return isUnread(c);
      return filter === "all" || c.status === filter;
    })
    .filter((c) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return (
        c.visitorId.toLowerCase().includes(query) ||
        c.botName.toLowerCase().includes(query) ||
        c.lastMessagePreview.toLowerCase().includes(query)
      );
    });

  function isUnread(c: ConversationSummary): boolean {
    if (c.lastMessageRole !== "USER") return false;
    const seenAt = lastSeenAt[c.id];
    return !seenAt || c.lastMessageAt > seenAt;
  }

  // Backgrounded-tab affordance, same idea as an unread email count in a browser tab — only
  // counts what's actually visible under the current filter/search so it matches what a click on
  // the tab would show, not every unread conversation buried behind a different filter.
  useEffect(() => {
    const unreadCount = filtered.filter(isUnread).length;
    document.title = unreadCount > 0 ? `(${unreadCount}) ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filtered` is a fresh array every render; its length/roles are what actually matter here, not identity
  }, [conversations, lastSeenAt, filter, search]);

  // List refresh — catches a new conversation, or an existing one's new message, without a
  // manual reload. Skipped while a conversation is open (its own faster poll below covers that
  // row's own change) only in the sense that both run; this one still needs to run regardless so
  // *other* rows update too.
  useEffect(() => {
    const interval = setInterval(async () => {
      if (document.hidden) return;
      const result = await listConversations();
      setConversations(result);
    }, LIST_POLL_MS);
    return () => clearInterval(interval);
  }, []);

  // Open-conversation transcript refresh — this is the one that actually shows an incoming
  // message live while the seller is looking at that conversation. Paused mid-send (see
  // sendingReplyRef) so a poll can't land between the optimistic append in handleSendReply and
  // that call's own response and make the just-sent message flicker away and back.
  useEffect(() => {
    if (!activeId) return;
    const interval = setInterval(async () => {
      if (document.hidden || sendingReplyRef.current) return;
      const result = await getConversationMessages(activeId);
      if (!result || activeIdRef.current !== activeId) return;
      setDetail((prev) =>
        prev &&
        prev.messages.length === result.messages.length &&
        prev.status === result.status &&
        prev.visitorTyping === result.visitorTyping &&
        prev.visitorLastSeenAt === result.visitorLastSeenAt
          ? prev
          : result,
      );
    }, DETAIL_POLL_MS);
    return () => clearInterval(interval);
  }, [activeId]);

  useEffect(() => {
    if (initialConversationId) void openConversation(initialConversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deep link is consumed once, on mount
  }, [initialConversationId]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  }

  // Auto-scroll to the newest message — always on first opening a conversation (nearBottomRef
  // starts true), otherwise only if the seller was already near the bottom, so a poll-driven
  // update never yanks them away from history they scrolled up to read.
  useEffect(() => {
    if (!detail) return;
    const el = scrollRef.current;
    if (el && nearBottomRef.current) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately keyed on message *count*, not `detail` itself, so an in-place status/folder patch doesn't re-trigger a scroll
  }, [detail?.messages.length, activeId]);

  // Escape closes the conversation panel, same as clicking the backdrop — a small but
  // near-universal messaging-app convention.
  useEffect(() => {
    if (!activeId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeId]);

  function patchConversation(id: string, patch: Partial<ConversationSummary>) {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function openConversation(id: string) {
    setActiveId(id);
    setDetail(null);
    setReplyText("");
    setReplyError(null);
    setReplyingTo(null);
    setStarredOnly(false);
    setSearchOpen(false);
    setMessageQuery("");
    nearBottomRef.current = true;
    setLoadingDetail(true);
    const result = await getConversationMessages(id);
    setLoadingDetail(false);
    setDetail(result);
    const summary = conversations.find((c) => c.id === id);
    if (summary) setLastSeenAt((prev) => ({ ...prev, [id]: summary.lastMessageAt }));
    patchConversation(id, { unreadCount: 0 });
  }

  function close() {
    setActiveId(null);
    setDetail(null);
    setReplyingTo(null);
  }

  function jumpToMessage(id: string) {
    const el = messageRefs.current.get(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    setHighlightedMessageId(id);
    highlightTimeoutRef.current = setTimeout(() => setHighlightedMessageId(null), 1400);
  }

  async function handleToggleStar(message: DetailMessage) {
    const next = !message.starred;
    setStarringId(message.id);
    setDetail((prev) =>
      prev ? { ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, starred: next } : m)) } : prev,
    );
    const result = await toggleMessageStar(message.id, next);
    setStarringId(null);
    if (result.error) {
      // Roll back — a failed toggle shouldn't silently leave the UI showing the wrong state.
      setDetail((prev) =>
        prev ? { ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, starred: !next } : m)) } : prev,
      );
      setReplyError(result.error);
    }
  }

  async function handleDeleteMessage(messageId: string) {
    setDeletingMessageId(messageId);
    const result = await deleteMessage(messageId);
    setDeletingMessageId(null);
    setMessagePendingDeleteId(null);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages
              .filter((m) => m.id !== messageId)
              // A message that quoted the one just deleted loses its quote (matches the FK's
              // SetNull) rather than pointing at nothing.
              .map((m) => (m.replyToId === messageId ? { ...m, replyToId: null, replyTo: null } : m)),
          }
        : prev,
    );
    if (replyingTo?.id === messageId) setReplyingTo(null);
  }

  async function handleCopyMessage(message: DetailMessage) {
    const text = message.contentType === "TEXT" ? message.content : (message.caption ?? "");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard access can be denied (permissions, insecure context) — nothing useful to do
      // beyond not crashing; the seller can still select-and-copy manually.
    }
  }

  // Touch-only (see the pointerType guard in the row's handlers below) swipe-to-reply — desktop
  // gets the hover action row instead, matching how desktop messaging apps split the two.
  function handleSwipeMove(message: DetailMessage, clientX: number) {
    if (swipeStartRef.current?.id !== message.id) return;
    const dx = Math.max(0, Math.min(SWIPE_MAX_PX, clientX - swipeStartRef.current.x));
    setSwipe({ id: message.id, dx });
  }

  function handleSwipeEnd(message: DetailMessage) {
    if (swipeStartRef.current?.id !== message.id) return;
    swipeStartRef.current = null;
    if (swipe && swipe.id === message.id && swipe.dx >= SWIPE_REPLY_THRESHOLD_PX) {
      setReplyingTo(message);
    }
    setSwipe(null);
  }

  function searchMatchesFor(query: string): DetailMessage[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || !detail) return [];
    return detail.messages.filter((m) =>
      (m.contentType === "TEXT" ? m.content : (m.caption ?? "")).toLowerCase().includes(trimmed),
    );
  }

  function handleSearchStep(direction: 1 | -1) {
    const matches = searchMatchesFor(messageQuery);
    if (matches.length === 0) return;
    const next = (matchIndex + direction + matches.length) % matches.length;
    setMatchIndex(next);
    jumpToMessage(matches[next].id);
  }

  function handleSendReply() {
    return sendReply();
  }

  async function sendReply(attachment?: OutgoingAttachment) {
    const trimmed = replyText.trim();
    if ((!trimmed && !attachment) || !activeId) return;

    const quoting = replyingTo;

    // Optimistic: shows up instantly instead of waiting on the round trip (server write +
    // DB write) — rolled back below if the send actually fails.
    const optimisticId = `optimistic-${Date.now()}`;
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: optimisticId,
                role: "AGENT",
                content: attachment ? attachment.dataUri : trimmed,
                contentType: attachment ? attachment.kind : "TEXT",
                caption: attachment ? trimmed || null : null,
                fileName: attachment?.fileName ?? null,
                createdAt: new Date().toISOString(),
                starred: false,
                replyToId: quoting?.id ?? null,
                replyTo: quoting
                  ? {
                      id: quoting.id,
                      role: quoting.role,
                      content: quoting.content,
                      contentType: quoting.contentType,
                      caption: quoting.caption,
                      fileName: quoting.fileName,
                    }
                  : null,
                agentReaction: null,
                forwarded: false,
              },
            ],
          }
        : prev,
    );
    setReplyText("");
    setReplyingTo(null);
    setSendingReply(true);
    sendingReplyRef.current = true;
    setReplyError(null);
    patchConversation(activeId, { unreadCount: 0 });
    const result = await sendAgentReply(activeId, trimmed, quoting?.id, attachment);
    setSendingReply(false);
    sendingReplyRef.current = false;
    if (result.error) {
      setReplyError(result.error);
      setDetail((prev) => (prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== optimisticId) } : prev));
      setReplyText(trimmed);
      setReplyingTo(quoting);
      return;
    }
    setDetail(await getConversationMessages(activeId));
  }

  async function handleResolve() {
    if (!activeId) return;
    setResolving(true);
    const result = await resolveConversation(activeId);
    setResolving(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) => (prev ? { ...prev, status: "RESOLVED" } : prev));
    patchConversation(activeId, { status: "RESOLVED" });
  }

  async function handleRestart() {
    if (!activeId) return;
    setRestarting(true);
    const result = await restartBotForConversation(activeId);
    setRestarting(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) => (prev ? { ...prev, status: "OPEN" } : prev));
    patchConversation(activeId, { status: "OPEN" });
  }

  async function handleArchiveToggle() {
    if (!activeId || !detail) return;
    const next = !detail.archived;
    setArchiving(true);
    const result = await setConversationArchived(activeId, next);
    setArchiving(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) => (prev ? { ...prev, archived: next } : prev));
    patchConversation(activeId, { archived: next });
  }

  async function handleBlockToggle() {
    if (!activeId || !detail) return;
    const next = !detail.blocked;
    setBlocking(true);
    const result = await setConversationBlocked(activeId, next);
    setBlocking(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) => (prev ? { ...prev, blocked: next } : prev));
    patchConversation(activeId, { blocked: next });
  }

  async function handleSetReaction(message: DetailMessage, emoji: string) {
    const next = message.agentReaction === emoji ? null : emoji;
    setReactingId(message.id);
    setDetail((prev) =>
      prev ? { ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, agentReaction: next } : m)) } : prev,
    );
    const result = await setMessageReaction(message.id, next);
    setReactingId(null);
    if (result.error) {
      setDetail((prev) =>
        prev
          ? { ...prev, messages: prev.messages.map((m) => (m.id === message.id ? { ...m, agentReaction: message.agentReaction } : m)) }
          : prev,
      );
      setReplyError(result.error);
    }
  }

  async function handleForward(targetConversationId: string) {
    if (!forwardingMessageId) return;
    setForwardPending(true);
    setForwardError(null);
    const result = await forwardMessage(forwardingMessageId, targetConversationId);
    setForwardPending(false);
    if (result.error) {
      setForwardError(result.error);
      return;
    }
    setForwardingMessageId(null);
    if (activeId === targetConversationId) setDetail(await getConversationMessages(targetConversationId));
  }

  async function handleExportAll() {
    setExportingAll(true);
    const result = await exportConversationsAsText();
    setExportingAll(false);
    if (result.error || !result.text) {
      setReplyError(result.error ?? "Nothing to export.");
      return;
    }
    downloadTextFile(`chatmeo-export-${new Date().toISOString().slice(0, 10)}.txt`, result.text);
  }

  async function handleExportConversation(conversationId: string, visitorId: string) {
    setExportingConversationId(conversationId);
    const result = await exportConversationsAsText([conversationId]);
    setExportingConversationId(null);
    if (result.error || !result.text) {
      setReplyError(result.error ?? "Nothing to export.");
      return;
    }
    downloadTextFile(`chatmeo-${visitorId}-${new Date().toISOString().slice(0, 10)}.txt`, result.text);
  }

  async function handleRowArchive(conversation: ConversationSummary) {
    setSwipeOpenId(null);
    const next = !conversation.archived;
    const result = await setConversationArchived(conversation.id, next);
    if (result.error) return;
    patchConversation(conversation.id, { archived: next });
    if (activeId === conversation.id) setDetail((prev) => (prev ? { ...prev, archived: next } : prev));
  }

  async function handleRowDelete() {
    if (!rowDeleteTarget) return;
    const { id } = rowDeleteTarget;
    setRowDeleting(true);
    const result = await deleteConversation(id);
    setRowDeleting(false);
    setRowDeleteTarget(null);
    if (result.error) return;
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) close();
  }

  async function handleDelete() {
    if (!activeId) return;
    setDeleting(true);
    const result = await deleteConversation(activeId);
    setDeleting(false);
    setShowDeleteConfirm(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setConversations((prev) => prev.filter((c) => c.id !== activeId));
    close();
  }

  // Deletes every conversation matching the current filter/search/folder — same "everything
  // currently shown" scope as `filtered` below, snapshotted at confirm time so a poll landing
  // mid-request can't change which ids actually get deleted out from under the user.
  async function handleDeleteAll() {
    const idsToDelete = filtered.map((c) => c.id);
    if (idsToDelete.length === 0) {
      setShowDeleteAllConfirm(false);
      return;
    }
    setDeletingAll(true);
    const result = await deleteConversations(idsToDelete);
    setDeletingAll(false);
    setShowDeleteAllConfirm(false);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    const deletedIds = new Set(idsToDelete);
    setConversations((prev) => prev.filter((c) => !deletedIds.has(c.id)));
    if (activeId && deletedIds.has(activeId)) close();
  }

  async function handleMoveToFolder(folderId: string | null) {
    if (!activeId) return;
    const result = await assignConversationToFolder(activeId, folderId);
    if (result.error) {
      setReplyError(result.error);
      return;
    }
    setDetail((prev) => (prev ? { ...prev, folderId } : prev));
    patchConversation(activeId, { folderId });
  }

  async function handleCreateFolder(name: string) {
    setCreatingFolder(true);
    const result = await createFolder(name);
    setCreatingFolder(false);
    if (result.error || !result.folder) return result.error ?? "Couldn't create folder.";

    const folder = result.folder;
    setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
    if (typeof newFolderTarget === "string") {
      const conversationId = newFolderTarget;
      const assign = await assignConversationToFolder(conversationId, folder.id);
      if (!assign.error) {
        setDetail((prev) => (prev && prev.id === conversationId ? { ...prev, folderId: folder.id } : prev));
        patchConversation(conversationId, { folderId: folder.id });
      }
    }
    setNewFolderTarget("closed");
    return null;
  }

  async function handleDeleteFolder(folderId: string) {
    const result = await deleteFolder(folderId);
    if (result.error) return;
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setConversations((prev) => prev.map((c) => (c.folderId === folderId ? { ...c, folderId: null } : c)));
    if (detail?.folderId === folderId) setDetail((prev) => (prev ? { ...prev, folderId: null } : prev));
    if (filter === `folder:${folderId}`) setFilter("all");
  }

  if (conversations.length === 0) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-card p-8 text-center">
        <MeoMark size={36} />
        <h2 className="text-[15px] font-bold">No conversations yet</h2>
        <p className="max-w-[36ch] text-[13px] text-muted">
          Once a visitor chats with one of your bots, their conversation will show up here.
        </p>
      </div>
    );
  }

  const unreadCount = conversations.filter((c) => !c.archived && isUnread(c)).length;
  const handoffCount = conversations.filter((c) => !c.archived && c.status === "HANDOFF").length;
  const archivedCount = conversations.filter((c) => c.archived).length;

  function chipCount(value: Filter): number | null {
    if (value === "UNREAD") return unreadCount || null;
    if (value === "HANDOFF") return handoffCount || null;
    return null;
  }

  function chipClass(selected: boolean): string {
    return `flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-[7px] text-[14px] font-medium transition ${
      selected
        ? "border-orange-2/30 bg-orange/20 text-orange-2"
        : "border-line-2 text-text/75 hover:bg-white/[.04] hover:text-text"
    }`;
  }

  return (
    <>
      {/* WhatsApp-style chat list: title bar, pill search, filter chips, Archived row, rows. */}
      <section className="-mx-[22px] -mt-[26px] min-h-[calc(100vh-64px)] bg-[#0b0b0b] pb-8 min-[760px]:mx-0 min-[760px]:mt-0 min-[760px]:rounded-[24px] min-[760px]:border min-[760px]:border-line">
        <div className="flex items-center justify-between px-[18px] pb-2 pt-4">
          <h1 className="text-[28px] font-bold tracking-tight text-text min-[760px]:invisible">Inbox</h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-fx-skip
              onClick={handleExportAll}
              disabled={exportingAll}
              aria-label="Export all chats"
              title="Export all chats"
              className="flex h-10 w-10 items-center justify-center rounded-full text-text transition hover:bg-white/[.06] disabled:opacity-50"
            >
              {exportingAll ? <AnimatedSpinnerIcon size={19} /> : <ActionsDownloadIcon size={19} />}
            </button>
            {filtered.length > 0 && (
              <button
                type="button"
                data-fx-skip
                onClick={() => setShowDeleteAllConfirm(true)}
                aria-label="Delete all shown"
                title="Delete all shown"
                className="flex h-10 w-10 items-center justify-center rounded-full text-text transition hover:bg-white/[.06] hover:text-bad"
              >
                <ActionsTrashIcon size={19} />
              </button>
            )}
          </div>
        </div>

        <div className="relative mx-[14px] mb-3">
          <ActionsSearchIcon size={18} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={searchInputRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers or messages"
            aria-label="Search conversations"
            className="w-full rounded-full bg-[#1d1d1d] py-3.5 pl-[52px] pr-4 text-[16px] text-text placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-orange-2/40"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto px-[14px] pb-2 [scrollbar-width:none]">
          {FILTERS.map((f) => {
            const count = chipCount(f.value);
            return (
              <button key={f.value} type="button" data-fx-skip onClick={() => setFilter(f.value)} className={chipClass(filter === f.value)}>
                {f.label}
                {count !== null && <span className="text-[12.5px] opacity-80">{count}</span>}
              </button>
            );
          })}
          {folders.map((folder) => (
            <span key={folder.id} className={chipClass(filter === `folder:${folder.id}`)}>
              <button type="button" data-fx-skip onClick={() => setFilter(`folder:${folder.id}`)} className="flex items-center gap-1.5">
                <ActionsFolderIcon size={13} />
                {folder.name}
              </button>
              <button
                type="button"
                data-fx-skip
                onClick={() => handleDeleteFolder(folder.id)}
                aria-label={`Delete folder ${folder.name}`}
                className="-mr-1.5 flex h-5 w-5 items-center justify-center rounded-full opacity-60 transition hover:bg-white/10 hover:text-bad hover:opacity-100"
              >
                <ActionsCloseIcon size={10} />
              </button>
            </span>
          ))}
          <button type="button" data-fx-skip onClick={() => setNewFolderTarget(null)} className={chipClass(false)}>
            <ActionsPlusIcon size={13} />
            Folder
          </button>
        </div>

        <button
          type="button"
          data-fx-skip
          onClick={() => setFilter(filter === "ARCHIVED" ? "all" : "ARCHIVED")}
          className={`mt-1 flex w-full items-center gap-[22px] px-[26px] py-3.5 text-left transition hover:bg-white/[.03] ${
            filter === "ARCHIVED" ? "text-orange-2" : "text-text/85"
          }`}
        >
          <ActionsArchiveIcon size={20} className="text-muted" />
          <span className="flex-1 text-[16px] font-semibold">{filter === "ARCHIVED" ? "Back to all chats" : "Archived"}</span>
          {filter !== "ARCHIVED" && archivedCount > 0 && <span className="text-[13px] font-semibold text-orange-2">{archivedCount}</span>}
        </button>

        {filtered.length === 0 ? (
          <div className="flex min-h-[30vh] flex-col items-center justify-center gap-2 p-8 text-center">
            <p className="text-[14px] text-muted">
              {search.trim()
                ? "No conversations match your search."
                : filter === "UNREAD"
                  ? "You're all caught up."
                  : "No conversations here."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            {filtered.map((conversation, index) => (
              <ConversationTile
                key={conversation.id}
                conversation={conversation}
                index={index}
                unread={isUnread(conversation)}
                open={swipeOpenId === conversation.id}
                onOpenChange={(open) => setSwipeOpenId(open ? conversation.id : null)}
                onSelect={() => openConversation(conversation.id)}
                onArchive={() => void handleRowArchive(conversation)}
                onDelete={() => {
                  setSwipeOpenId(null);
                  setRowDeleteTarget({ id: conversation.id, visitorId: conversation.visitorId });
                }}
              />
            ))}
          </div>
        )}
      </section>

      <div
        onClick={close}
        aria-hidden="true"
        className={`fixed inset-0 z-[75] bg-black/50 transition-opacity duration-200 ${
          activeId ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Conversation"
        className={`wa-wallpaper fixed inset-y-0 right-0 z-[80] flex w-full max-w-[560px] flex-col border-l border-line pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-out ${
          activeId ? "translate-x-0 shadow-[-24px_0_60px_-24px_rgba(0,0,0,.8)]" : "translate-x-full"
        }`}
      >
        {/* WhatsApp-style chat header: back, avatar, name + status, actions. */}
        <div className="flex flex-shrink-0 items-center gap-1 bg-[#141414] py-2 pl-1 pr-1.5 pt-[calc(8px+env(safe-area-inset-top))]">
          <button
            type="button"
            data-fx-skip
            onClick={close}
            aria-label="Back to Inbox"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-text transition hover:bg-white/[.06]"
          >
            <ArrowLeft size={22} />
          </button>
          {detail ? <CustomerAvatar seed={detail.visitorId} size={40} /> : <span className="h-10 w-10 flex-shrink-0 rounded-full bg-card-2" />}
          <div className="ml-2 min-w-0 flex-1">
            <h3 className="truncate text-[17px] font-semibold leading-tight text-text">
              {detail ? `Customer ${detail.visitorId.slice(0, 8)}` : "Conversation"}
            </h3>
            {detail && (
              <p className="truncate text-[12.5px] leading-tight text-muted">
                {detail.visitorTyping ? (
                  <span className="font-semibold text-orange-2">typing…</span>
                ) : (
                  <>
                    {detail.botName} ·{" "}
                    <span className={detail.status === "HANDOFF" ? "font-semibold text-orange-2" : ""}>
                      {detail.status === "HANDOFF" ? "needs you" : detail.status === "RESOLVED" ? "resolved" : "with the bot"}
                    </span>
                    {detail.visitorLastSeenAt && Date.now() - new Date(detail.visitorLastSeenAt).getTime() < 60_000 && (
                      <span className="text-ok"> · online</span>
                    )}
                    {detail.blocked && <span className="text-bad"> · blocked</span>}
                  </>
                )}
              </p>
            )}
          </div>
          {detail && (
            <>
              <button
                type="button"
                data-fx-skip
                onClick={() => {
                  setSearchOpen((v) => !v);
                  setMessageQuery("");
                }}
                aria-label={searchOpen ? "Close search" : "Search in conversation"}
                aria-pressed={searchOpen}
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition ${
                  searchOpen ? "text-orange-2" : "text-text hover:bg-white/[.06]"
                }`}
              >
                <ActionsSearchIcon size={19} />
              </button>
              <button
                type="button"
                data-fx-skip
                onClick={() => setStarredOnly((v) => !v)}
                aria-label={starredOnly ? "Show all messages" : "Show starred messages"}
                aria-pressed={starredOnly}
                className={`hidden h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition min-[380px]:flex ${
                  starredOnly ? "text-orange-2" : "text-text hover:bg-white/[.06]"
                }`}
              >
                <ActionsStarIcon size={19} filled={starredOnly} />
              </button>
              <ConversationMenu
                folders={folders}
                currentFolderId={detail.folderId}
                archived={detail.archived}
                blocked={detail.blocked}
                restarting={restarting}
                archiving={archiving}
                blocking={blocking}
                exporting={exportingConversationId === activeId}
                onRestart={handleRestart}
                onArchiveToggle={handleArchiveToggle}
                onBlockToggle={handleBlockToggle}
                onExport={() => activeId && handleExportConversation(activeId, detail.visitorId)}
                onDelete={() => setShowDeleteConfirm(true)}
                onMoveToFolder={handleMoveToFolder}
                onNewFolder={() => setNewFolderTarget(activeId)}
              />
            </>
          )}
        </div>

        {detail && detail.status !== "RESOLVED" && (
          <div
            className={`flex flex-shrink-0 items-center gap-3 px-4 py-2 text-[12.5px] ${
              detail.status === "HANDOFF" ? "bg-[#2a1407] text-orange-2" : "bg-[#141414]/90 text-muted"
            }`}
          >
            <span className="min-w-0 flex-1">
              {detail.status === "HANDOFF"
                ? "This customer is waiting for you — the bot has stepped back."
                : "The bot is handling this chat. Reply any time to step in."}
            </span>
            <button
              type="button"
              data-fx-skip
              onClick={handleResolve}
              disabled={resolving}
              className="flex flex-shrink-0 items-center gap-1 rounded-full bg-white/[.08] px-3 py-1.5 text-[12px] font-semibold text-text transition hover:bg-white/[.14] disabled:opacity-50"
            >
              {resolving ? <AnimatedSpinnerIcon size={12} /> : <ActionsCheckIcon size={12} />}
              Mark resolved
            </button>
          </div>
        )}

        {detail && searchOpen && (
          <div className="flex flex-shrink-0 items-center gap-2 bg-[#141414] px-4 py-2">
            <ActionsSearchIcon size={12} className="flex-shrink-0 text-muted" />
            <input
              autoFocus
              value={messageQuery}
              onChange={(event) => {
                setMessageQuery(event.target.value);
                setMatchIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleSearchStep(event.shiftKey ? -1 : 1);
                if (event.key === "Escape") setSearchOpen(false);
              }}
              placeholder="Search this conversation…"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-text placeholder:text-muted focus:outline-none"
            />
            {messageQuery.trim() && (
              <span className="flex-shrink-0 text-[11px] text-muted">
                {searchMatchesFor(messageQuery).length > 0 ? `${matchIndex + 1}/${searchMatchesFor(messageQuery).length}` : "0/0"}
              </span>
            )}
            <button
              type="button"
              data-fx-skip
              onClick={() => handleSearchStep(-1)}
              aria-label="Previous match"
              className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-white/[.06] hover:text-text"
            >
              <ActionsUndoIcon size={11} className="rotate-90" />
            </button>
            <button
              type="button"
              data-fx-skip
              onClick={() => handleSearchStep(1)}
              aria-label="Next match"
              className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-white/[.06] hover:text-text"
            >
              <ActionsUndoIcon size={11} className="-rotate-90" />
            </button>
          </div>
        )}

        <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-[14px] py-3">
          {loadingDetail && (
            <div className="flex h-full items-center justify-center">
              <AnimatedSpinnerIcon size={20} className="text-muted" />
            </div>
          )}
          {!loadingDetail && detail && detail.messages.length === 0 && (
            <p className="py-8 text-center text-[13px] text-muted">No messages in this conversation.</p>
          )}
          {!loadingDetail && detail && detail.messages.length > 0 && starredOnly && !detail.messages.some((m) => m.starred) && (
            <p className="py-8 text-center text-[13px] text-muted">No starred messages yet.</p>
          )}
          {!loadingDetail && detail && (
            <div className="flex flex-col">
              {buildRenderItems(starredOnly ? detail.messages.filter((m) => m.starred) : detail.messages).map((item) =>
                item.kind === "divider" ? (
                  <div key={item.key} className="my-3 flex items-center justify-center">
                    <span className="rounded-lg bg-[#1d1d1d] px-3 py-1.5 text-[12.5px] font-medium text-text/75 shadow-[0_1px_1px_rgba(0,0,0,.4)]">
                      {item.label}
                    </span>
                  </div>
                ) : (
                  <MessageRow
                    key={item.message.id}
                    message={item.message}
                    isMine={item.message.role !== "USER"}
                    firstInRun={item.firstInRun}
                    seenByCustomer={
                      Boolean(detail.visitorLastSeenAt) &&
                      new Date(item.message.createdAt).getTime() <= new Date(detail.visitorLastSeenAt!).getTime()
                    }
                    visitorId={detail.visitorId}
                    starring={starringId === item.message.id}
                    deleting={deletingMessageId === item.message.id}
                    reacting={reactingId === item.message.id}
                    highlighted={highlightedMessageId === item.message.id}
                    swipeDx={swipe?.id === item.message.id ? swipe.dx : 0}
                    registerRef={(el) => {
                      if (el) messageRefs.current.set(item.message.id, el);
                      else messageRefs.current.delete(item.message.id);
                    }}
                    onReply={() => setReplyingTo(item.message)}
                    onStar={() => handleToggleStar(item.message)}
                    onCopy={() => handleCopyMessage(item.message)}
                    onReact={(emoji) => handleSetReaction(item.message, emoji)}
                    onForward={() => setForwardingMessageId(item.message.id)}
                    onDeleteRequest={() => setMessagePendingDeleteId(item.message.id)}
                    onJumpToQuote={item.message.replyTo ? () => jumpToMessage(item.message.replyTo!.id) : undefined}
                    onSwipeStart={(x) => {
                      swipeStartRef.current = { id: item.message.id, x };
                    }}
                    onSwipeMove={(x) => handleSwipeMove(item.message, x)}
                    onSwipeEnd={() => handleSwipeEnd(item.message)}
                  />
                ),
              )}
            </div>
          )}
          {!loadingDetail && !detail && (
            <p className="py-8 text-center text-[13px] text-muted">Couldn&apos;t load this conversation.</p>
          )}
        </div>

        {detail && (
          <div className="flex-shrink-0 pt-1" style={{ ["--chat-accent" as string]: "#ff5c16", ["--chat-accent-2" as string]: "#ff8a3c" }}>
            {replyError && <p className="mx-2.5 mb-1.5 rounded-lg bg-[#1d1d1d] px-3 py-1.5 text-[12px] text-bad">{replyError}</p>}
            <ChatComposer
              value={replyText}
              onChange={(value) => {
                setReplyText(value);
                // Throttled "typing…" heartbeat for the customer's chat.
                if (activeId && value.trim() && Date.now() - lastTypingPingRef.current > 3000) {
                  lastTypingPingRef.current = Date.now();
                  void markAgentTyping(activeId);
                }
              }}
              onSendText={() => void handleSendReply()}
              onSendAttachment={(attachment) => sendReply(attachment)}
              busy={sendingReply}
              above={
                replyingTo ? (
                  <div className="m-1.5 mb-0 flex items-start gap-2 rounded-[14px] border-l-4 border-orange-2 bg-black/30 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-orange-2">
                        {quotePreviewLabel(replyingTo.role, detail.visitorId)}
                      </p>
                      <p className="truncate text-[12.5px] text-muted">
                        <EmojiText text={quotePreviewText(replyingTo)} />
                      </p>
                    </div>
                    <button
                      type="button"
                      data-fx-skip
                      onClick={() => setReplyingTo(null)}
                      aria-label="Cancel reply"
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-white/[.08] hover:text-text"
                    >
                      <ActionsCloseIcon size={12} />
                    </button>
                  </div>
                ) : null
              }
            />
          </div>
        )}
      </aside>

      {rowDeleteTarget && (
        <DeleteConversationConfirmModal
          visitorId={rowDeleteTarget.visitorId}
          pending={rowDeleting}
          onCancel={() => setRowDeleteTarget(null)}
          onConfirm={handleRowDelete}
        />
      )}

      {showDeleteConfirm && detail && (
        <DeleteConversationConfirmModal
          visitorId={detail.visitorId}
          pending={deleting}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
        />
      )}

      {messagePendingDeleteId && (
        <DeleteMessageConfirmModal
          pending={deletingMessageId === messagePendingDeleteId}
          onCancel={() => setMessagePendingDeleteId(null)}
          onConfirm={() => handleDeleteMessage(messagePendingDeleteId)}
        />
      )}

      {forwardingMessageId && (
        <ForwardMessageModal
          conversations={conversations.filter((c) => c.id !== activeId)}
          pending={forwardPending}
          error={forwardError}
          onCancel={() => {
            setForwardingMessageId(null);
            setForwardError(null);
          }}
          onForward={handleForward}
        />
      )}

      {showDeleteAllConfirm && (
        <DeleteAllConfirmModal
          count={filtered.length}
          scopeLabel={
            filter === "all" && !search.trim()
              ? "every conversation in your Inbox"
              : "every conversation currently shown (matching your active filter/search)"
          }
          pending={deletingAll}
          onCancel={() => setShowDeleteAllConfirm(false)}
          onConfirm={handleDeleteAll}
        />
      )}

      {newFolderTarget !== "closed" && (
        <NewFolderModal
          pending={creatingFolder}
          onCancel={() => setNewFolderTarget("closed")}
          onCreate={handleCreateFolder}
        />
      )}
    </>
  );
}

// One message bubble, plus its swipe-to-reply gesture (touch) and hover action row (Reply, React,
// Star, Copy, Forward, Delete — desktop's equivalent of a right-click/long-press context menu).
/** WhatsApp-style receipt: one tick = sent, two orange ticks = the customer has seen it. */
function DoubleTick({ read }: { read: boolean }) {
  return (
    <svg width={read ? 17 : 12} height="11" viewBox={read ? "0 0 17 11" : "0 0 12 11"} fill="none" aria-label={read ? "Seen" : "Sent"}>
      <path d="M1 6l3.2 3.2L11 2" stroke={read ? "#ff8a3c" : "currentColor"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {read && <path d="M6.5 9.2L13.5 2" stroke="#ff8a3c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/** Invisible run of space at the end of a bubble's text, so the absolutely-positioned time in the
 * bottom-right corner never overlaps the last line (the WhatsApp "float the time" trick). */
function MetaSpacer({ wide = false }: { wide?: boolean }) {
  return <span aria-hidden="true" className={`inline-block h-3 align-bottom ${wide ? "w-[118px]" : "w-[92px]"}`} />;
}

// `isMine` covers both AGENT and BOT — from the seller's point of view in their own Inbox, the
// bot speaks for the business the same way a typed agent reply does, so both sit on "our" side,
// opposite the customer (USER).
function MessageRow({
  message,
  isMine,
  firstInRun,
  seenByCustomer,
  visitorId,
  starring,
  deleting,
  reacting,
  highlighted,
  swipeDx,
  registerRef,
  onReply,
  onStar,
  onCopy,
  onReact,
  onForward,
  onDeleteRequest,
  onJumpToQuote,
  onSwipeStart,
  onSwipeMove,
  onSwipeEnd,
}: {
  message: DetailMessage;
  isMine: boolean;
  /** First bubble of a run from this side — gets the tail and a little extra space above. */
  firstInRun: boolean;
  /** The customer has had the chat open since this was sent — shown as read ticks. */
  seenByCustomer: boolean;
  visitorId: string;
  starring: boolean;
  deleting: boolean;
  reacting: boolean;
  highlighted: boolean;
  swipeDx: number;
  registerRef: (el: HTMLDivElement | null) => void;
  onReply: () => void;
  onStar: () => void;
  onCopy: () => void;
  onReact: (emoji: string) => void;
  onForward: () => void;
  onDeleteRequest: () => void;
  onJumpToQuote?: () => void;
  onSwipeStart: (clientX: number) => void;
  onSwipeMove: (clientX: number) => void;
  onSwipeEnd: () => void;
}) {
  const canCopy = message.contentType === "TEXT" || Boolean(message.caption);
  const linkPreviewUrl = message.contentType === "TEXT" ? extractFirstUrl(message.content) : null;
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    function handleClick(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setPickerOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [pickerOpen]);

  return (
    <div
      ref={registerRef}
      data-message-id={message.id}
      className={`group flex items-end ${isMine ? "flex-row-reverse" : ""} ${firstInRun ? "mt-2.5" : "mt-[3px]"}`}
    >
      <div className={`relative max-w-[82%] ${isMine ? "mr-2" : "ml-2"}`}>
        {swipeDx > 0 && (
          <span
            className="absolute left-[-32px] top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-card-2 text-orange-2"
            style={{ opacity: Math.min(1, swipeDx / SWIPE_REPLY_THRESHOLD_PX) }}
            aria-hidden="true"
          >
            <ActionsUndoIcon size={12} />
          </span>
        )}
        <div
          onPointerDown={(event) => {
            if (event.pointerType === "touch") onSwipeStart(event.clientX);
          }}
          onPointerMove={(event) => {
            if (event.pointerType === "touch") onSwipeMove(event.clientX);
          }}
          onPointerUp={(event) => {
            if (event.pointerType === "touch") onSwipeEnd();
          }}
          onPointerCancel={() => onSwipeEnd()}
          className="relative"
          style={{
            transform: swipeDx ? `translateX(${swipeDx}px)` : undefined,
            transition: swipeDx ? "none" : "transform 150ms ease-out",
          }}
        >
          {firstInRun && <span aria-hidden="true" className={`wa-tail ${isMine ? "wa-tail-out bg-[#6b2d0c]" : "wa-tail-in bg-[#1f1f1f]"}`} />}
        <div
          className={`relative overflow-hidden rounded-[10px] text-[15px] leading-[1.38] shadow-[0_1px_1px_rgba(0,0,0,.45)] ${
            isMine ? "bg-[#6b2d0c] text-white" : "bg-[#1f1f1f] text-text"
          } ${firstInRun ? (isMine ? "rounded-tr-none" : "rounded-tl-none") : ""} ${
            highlighted ? "ring-2 ring-orange-2 ring-offset-2 ring-offset-[#0b0b0b]" : ""
          }`}
        >
          {message.forwarded && (
            <p className="flex items-center gap-1 px-2.5 pt-1.5 text-[12.5px] italic text-white/55">
              <ActionsUndoIcon size={12} className="-scale-x-100" />
              Forwarded
            </p>
          )}
          {message.replyTo && (
            <button
              type="button"
              data-fx-skip
              onClick={onJumpToQuote}
              className={`m-1 mb-0 block w-[calc(100%-8px)] rounded-[7px] border-l-4 border-orange-2 px-2.5 py-1.5 text-left text-[12.5px] transition hover:brightness-110 ${
                isMine ? "bg-black/20" : "bg-white/[.05]"
              }`}
            >
              <span className="block font-semibold text-orange-2">
                {quotePreviewLabel(message.replyTo.role, visitorId)}
              </span>
              <span className="block truncate opacity-80">{quotePreviewText(message.replyTo)}</span>
            </button>
          )}

          {message.contentType === "IMAGE" ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, next/image can't optimize it */}
              <img src={message.content} alt={message.caption ?? "Photo"} className="block max-h-80 w-full object-cover" />
              {message.caption ? (
                <p className="whitespace-pre-wrap break-words px-2.5 pb-1.5 pt-1.5">
                  {message.caption}
                  <MetaSpacer wide={message.role === "BOT"} />
                </p>
              ) : null}
            </>
          ) : message.contentType === "VIDEO" ? (
            <>
              <video src={message.content} controls className="block max-h-80 w-full" />
              {message.caption ? (
                <p className="whitespace-pre-wrap break-words px-2.5 pb-1.5 pt-1.5">
                  {message.caption}
                  <MetaSpacer wide={message.role === "BOT"} />
                </p>
              ) : null}
            </>
          ) : message.contentType === "AUDIO" ? (
            <div className="px-1.5 pt-1">
              <VoiceNote src={message.content} />
            </div>
          ) : message.contentType === "DOCUMENT" ? (
            <a
              href={message.content}
              download={message.fileName ?? "document"}
              className="m-1 flex items-center gap-2.5 rounded-[8px] bg-black/20 px-3 py-3 pb-5 transition hover:brightness-110"
            >
              <span
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${isMine ? "bg-black/15" : "bg-white/10"}`}
              >
                <ActionsDownloadIcon size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{message.fileName ?? "Document"}</span>
                {message.caption && <span className="block truncate text-[11.5px] opacity-80">{message.caption}</span>}
              </span>
            </a>
          ) : (
            <div
              className={`whitespace-pre-wrap break-words px-2.5 pb-1.5 pt-1.5 ${isEmojiOnly(message.content) ? "text-[38px] leading-[1.15]" : ""}`}
            >
              {formatMessage(
                message.content,
                "underline decoration-1 underline-offset-2 opacity-90 hover:opacity-100",
              )}
              <MetaSpacer wide={message.role === "BOT"} />
              {linkPreviewUrl && <MessageLinkPreview url={linkPreviewUrl} />}
            </div>
          )}

          {/* Time (and who sent it, on our side) tucked into the bubble's corner, WhatsApp-style. */}
          <span
            className={`pointer-events-none absolute bottom-1 right-2 flex items-center gap-1 text-[11px] leading-none ${
              message.contentType === "IMAGE" && !message.caption
                ? "rounded-full bg-black/45 px-1.5 py-1 text-white/90"
                : isMine
                  ? "text-white/60"
                  : "text-muted"
            }`}
          >
            {message.role === "BOT" && <span className="font-semibold">Bot ·</span>}
            {clockTime(message.createdAt)}
            {isMine && <DoubleTick read={seenByCustomer} />}
          </span>

          {message.starred && (
            <span className="absolute -top-1.5 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#161616]">
              <ActionsStarIcon size={9} filled className="text-orange-2" />
            </span>
          )}
          {message.agentReaction && (
            <span
              className={`absolute -bottom-2 flex items-center gap-0.5 rounded-full border border-line-2 bg-[#161616] px-1 py-0.5 text-[10px] ${
                isMine ? "left-1.5" : "right-1.5"
              }`}
            >
              <Emoji emoji={message.agentReaction} size={16} />
            </span>
          )}
        </div>
        </div>

        <div
          className={`absolute top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-full border border-line-2 bg-[#161616] p-0.5 opacity-0 shadow-[0_8px_20px_-8px_rgba(0,0,0,.6)] transition-opacity group-hover:opacity-100 min-[640px]:flex ${
            isMine ? "right-full mr-1.5" : "left-full ml-1.5"
          }`}
        >
          <button
            type="button"
            data-fx-skip
            onClick={onReply}
            aria-label="Reply"
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-white/[.08] hover:text-text"
          >
            <ActionsUndoIcon size={11} />
          </button>
          <div ref={pickerRef} className="relative">
            <button
              type="button"
              data-fx-skip
              onClick={() => setPickerOpen((v) => !v)}
              disabled={reacting}
              aria-label="React"
              aria-pressed={pickerOpen}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] leading-none transition hover:bg-white/[.08] disabled:opacity-50"
            >
              {reacting ? <AnimatedSpinnerIcon size={10} className="text-muted" /> : <Emoji emoji="🙂" size={14} />}
            </button>
            {pickerOpen && (
              <div
                className={`absolute top-[calc(100%+6px)] z-[90] flex items-center gap-0.5 rounded-full border border-line-2 bg-[#161616] p-1 shadow-[0_20px_50px_-16px_rgba(0,0,0,.9)] ${
                  isMine ? "right-0" : "left-0"
                }`}
              >
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    data-fx-skip
                    onClick={() => {
                      onReact(emoji);
                      setPickerOpen(false);
                    }}
                    aria-label={`React with ${emoji}`}
                    aria-pressed={message.agentReaction === emoji}
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[15px] transition hover:bg-white/[.1] ${
                      message.agentReaction === emoji ? "bg-orange/15" : ""
                    }`}
                  >
                    <Emoji emoji={emoji} size={20} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            data-fx-skip
            onClick={onStar}
            disabled={starring}
            aria-label={message.starred ? "Unstar" : "Star"}
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-white/[.08] hover:text-text disabled:opacity-50"
          >
            {starring ? (
              <AnimatedSpinnerIcon size={10} />
            ) : (
              <ActionsStarIcon size={11} filled={message.starred} className={message.starred ? "text-orange-2" : undefined} />
            )}
          </button>
          {canCopy && (
            <button
              type="button"
              data-fx-skip
              onClick={onCopy}
              aria-label="Copy"
              className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-white/[.08] hover:text-text"
            >
              <ActionsDuplicateIcon size={11} />
            </button>
          )}
          <button
            type="button"
            data-fx-skip
            onClick={onForward}
            aria-label="Forward"
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-white/[.08] hover:text-text"
          >
            <ActionsUndoIcon size={11} className="-scale-x-100" />
          </button>
          <button
            type="button"
            data-fx-skip
            onClick={onDeleteRequest}
            disabled={deleting}
            aria-label="Delete message"
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-bad/15 hover:text-bad disabled:opacity-50"
          >
            {deleting ? <AnimatedSpinnerIcon size={10} /> : <ActionsTrashIcon size={11} />}
          </button>
        </div>
      </div>
    </div>
  );
}

// Fetches (once per url, via getLinkPreview's session-gated, SSRF-guarded server action — see
// src/lib/actions/link-preview.ts) and renders an OpenGraph-style card for a link found in a
// TEXT message. Renders nothing while loading or if no preview could be built — a missing card
// just means the plain text (already shown above it) is all there is, never an error state.
function MessageLinkPreview({ url }: { url: string }) {
  const [preview, setPreview] = useState<LinkPreviewData | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setPreview(undefined);
    getLinkPreview(url).then((data) => {
      if (!cancelled) setPreview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!preview) return null;

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      data-fx-skip
      className="mt-1.5 flex gap-2 overflow-hidden rounded-xl border border-white/10 bg-black/10 no-underline transition hover:brightness-110"
    >
      {preview.image && (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote URL, next/image can't optimize it
        <img src={preview.image} alt="" className="h-16 w-16 flex-shrink-0 object-cover" />
      )}
      <span className="min-w-0 flex-1 py-1.5 pr-2">
        <span className="block truncate text-[10px] uppercase tracking-wide opacity-60">{preview.siteName}</span>
        {preview.title && <span className="block truncate text-[12px] font-semibold">{preview.title}</span>}
        {preview.description && <span className="line-clamp-2 block text-[11px] opacity-75">{preview.description}</span>}
      </span>
    </a>
  );
}

function ConversationMenu({
  folders,
  currentFolderId,
  archived,
  blocked,
  restarting,
  archiving,
  blocking,
  exporting,
  onRestart,
  onArchiveToggle,
  onBlockToggle,
  onExport,
  onDelete,
  onMoveToFolder,
  onNewFolder,
}: {
  folders: FolderSummary[];
  currentFolderId: string | null;
  archived: boolean;
  blocked: boolean;
  restarting: boolean;
  archiving: boolean;
  blocking: boolean;
  exporting: boolean;
  onRestart: () => void;
  onArchiveToggle: () => void;
  onBlockToggle: () => void;
  onExport: () => void;
  onDelete: () => void;
  onMoveToFolder: (folderId: string | null) => void;
  onNewFolder: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const itemClass =
    "flex w-full items-center gap-2 rounded-[11px] px-3 py-2 text-left text-[12.5px] transition-colors hover:bg-card-2 disabled:opacity-50";
  const checkSlot = (selected: boolean) => (
    <span className="flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center">
      {selected && <ActionsCheckIcon size={11} className="text-orange-2" />}
    </span>
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-fx-skip
        onClick={() => setOpen((v) => !v)}
        aria-label="Conversation actions"
        className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition hover:bg-white/[.06] hover:text-text"
      >
        <ActionsMoreIcon size={14} />
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-[90] w-56 rounded-2xl border border-line-2 bg-[#161616] p-1.5 shadow-[0_30px_60px_-20px_rgba(0,0,0,.9)]">
          <button
            type="button"
            data-fx-skip
            disabled={restarting}
            onClick={() => {
              onRestart();
              setOpen(false);
            }}
            className={itemClass}
          >
            {restarting ? <AnimatedSpinnerIcon size={13} /> : <ActionsRestartIcon size={13} />}
            Restart bot
          </button>

          <div className="my-1 border-t border-line" />
          <div className="px-3 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted">
            Folder
          </div>
          <button
            type="button"
            data-fx-skip
            onClick={() => {
              onMoveToFolder(null);
              setOpen(false);
            }}
            className={itemClass}
          >
            {checkSlot(currentFolderId === null)}
            No folder
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              data-fx-skip
              onClick={() => {
                onMoveToFolder(folder.id);
                setOpen(false);
              }}
              className={itemClass}
            >
              {checkSlot(currentFolderId === folder.id)}
              <span className="truncate">{folder.name}</span>
            </button>
          ))}
          <button
            type="button"
            data-fx-skip
            onClick={() => {
              onNewFolder();
              setOpen(false);
            }}
            className={`${itemClass} text-orange-2`}
          >
            <span className="flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center">
              <ActionsPlusIcon size={10} />
            </span>
            New folder…
          </button>

          <div className="my-1 border-t border-line" />
          <button
            type="button"
            data-fx-skip
            disabled={archiving}
            onClick={() => {
              onArchiveToggle();
              setOpen(false);
            }}
            className={itemClass}
          >
            {archiving ? <AnimatedSpinnerIcon size={13} /> : <ActionsArchiveIcon size={13} />}
            {archived ? "Unarchive" : "Archive"}
          </button>
          <button
            type="button"
            data-fx-skip
            disabled={exporting}
            onClick={() => {
              onExport();
              setOpen(false);
            }}
            className={itemClass}
          >
            {exporting ? <AnimatedSpinnerIcon size={13} /> : <ActionsDownloadIcon size={13} />}
            Export chat
          </button>
          <button
            type="button"
            data-fx-skip
            disabled={blocking}
            onClick={() => {
              onBlockToggle();
              setOpen(false);
            }}
            className={`${itemClass} ${blocked ? "" : "text-bad"}`}
          >
            {blocking ? <AnimatedSpinnerIcon size={13} /> : <ActionsBlockIcon size={13} />}
            {blocked ? "Unblock" : "Block"}
          </button>
          <button
            type="button"
            data-fx-skip
            onClick={() => {
              onDelete();
              setOpen(false);
            }}
            className={`${itemClass} text-bad`}
          >
            <ActionsTrashIcon size={13} />
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function DeleteConversationConfirmModal({
  visitorId,
  pending,
  onCancel,
  onConfirm,
}: {
  visitorId: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div onClick={pending ? undefined : onCancel} aria-hidden="true" className="fixed inset-0 z-[105] bg-black/60" />
      <div className="fixed inset-0 z-[106] flex items-center justify-center p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Delete conversation"
          className="w-full max-w-[380px] rounded-2xl border border-line bg-[#111] p-5 shadow-[0_24px_80px_-16px_rgba(0,0,0,.7)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-bad/30 bg-bad/10 text-bad">
              <StatusWarningIcon size={16} />
            </span>
            <h3 className="text-[14px] font-semibold">Delete conversation?</h3>
          </div>
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
            This permanently deletes the full transcript with{" "}
            <strong className="text-text">{visitorId}</strong>. Unlike archiving, this can&apos;t be undone —
            consider archiving instead if you just want it out of the way.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-full border border-line-2 bg-card-2 px-3.5 py-2 text-[12.5px] font-semibold text-text transition hover:border-orange-2/50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className="rounded-full bg-bad px-3.5 py-2 text-[12.5px] font-semibold text-white transition disabled:opacity-50"
            >
              {pending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function DeleteMessageConfirmModal({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div onClick={pending ? undefined : onCancel} aria-hidden="true" className="fixed inset-0 z-[105] bg-black/60" />
      <div className="fixed inset-0 z-[106] flex items-center justify-center p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Delete message"
          className="w-full max-w-[380px] rounded-2xl border border-line bg-[#111] p-5 shadow-[0_24px_80px_-16px_rgba(0,0,0,.7)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-bad/30 bg-bad/10 text-bad">
              <StatusWarningIcon size={16} />
            </span>
            <h3 className="text-[14px] font-semibold">Delete this message?</h3>
          </div>
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
            This removes it from the transcript here. It doesn&apos;t un-send anything already
            delivered to the customer.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-full border border-line-2 bg-card-2 px-3.5 py-2 text-[12.5px] font-semibold text-text transition hover:border-orange-2/50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className="rounded-full bg-bad px-3.5 py-2 text-[12.5px] font-semibold text-white transition disabled:opacity-50"
            >
              {pending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function ForwardMessageModal({
  conversations,
  pending,
  error,
  onCancel,
  onForward,
}: {
  conversations: ConversationSummary[];
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onForward: (conversationId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? conversations.filter(
        (c) => c.visitorId.toLowerCase().includes(trimmed) || c.botName.toLowerCase().includes(trimmed),
      )
    : conversations;

  return (
    <>
      <div onClick={pending ? undefined : onCancel} aria-hidden="true" className="fixed inset-0 z-[105] bg-black/60" />
      <div className="fixed inset-0 z-[106] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Forward message"
          className="flex max-h-[70vh] w-full max-w-[380px] flex-col rounded-2xl border border-line bg-[#111] p-5 shadow-[0_24px_80px_-16px_rgba(0,0,0,.7)]"
        >
          <h3 className="text-[14px] font-semibold">Forward to…</h3>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by visitor or bot"
            className="mt-3 w-full rounded-xl border border-line-2 bg-card-2 px-3.5 py-2.5 text-[13px] text-text placeholder:text-muted focus:border-orange-2/50 focus:outline-none"
          />
          {error && <p className="mt-2 text-[11.5px] text-bad">{error}</p>}
          <div className="mt-3 flex-1 overflow-y-auto">
            {matches.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-muted">No conversations match.</p>
            ) : (
              <div className="flex flex-col gap-1">
                {matches.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-fx-skip
                    disabled={pending}
                    onClick={() => onForward(c.id)}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-card-2 disabled:opacity-50"
                  >
                    <span
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                      style={{ background: "rgba(255,92,22,.15)" }}
                    >
                      <ChannelsWidgetIcon size={14} className="text-orange-2" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-text">{c.botName}</span>
                      <span className="block truncate text-[11px] text-muted">{c.visitorId}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-full border border-line-2 bg-card-2 px-3.5 py-2 text-[12.5px] font-semibold text-text transition hover:border-orange-2/50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function DeleteAllConfirmModal({
  count,
  scopeLabel,
  pending,
  onCancel,
  onConfirm,
}: {
  count: number;
  scopeLabel: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div onClick={pending ? undefined : onCancel} aria-hidden="true" className="fixed inset-0 z-[105] bg-black/60" />
      <div className="fixed inset-0 z-[106] flex items-center justify-center p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Delete all conversations"
          className="w-full max-w-[380px] rounded-2xl border border-line bg-[#111] p-5 shadow-[0_24px_80px_-16px_rgba(0,0,0,.7)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-bad/30 bg-bad/10 text-bad">
              <StatusWarningIcon size={16} />
            </span>
            <h3 className="text-[14px] font-semibold">
              Delete {count} conversation{count === 1 ? "" : "s"}?
            </h3>
          </div>
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
            This permanently deletes the full transcripts for {scopeLabel}. Unlike archiving, this
            can&apos;t be undone — consider narrowing the filter first, or archiving instead if you
            just want them out of the way.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-full border border-line-2 bg-card-2 px-3.5 py-2 text-[12.5px] font-semibold text-text transition hover:border-orange-2/50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              className="rounded-full bg-bad px-3.5 py-2 text-[12.5px] font-semibold text-white transition disabled:opacity-50"
            >
              {pending ? "Deleting…" : `Delete all ${count}`}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function NewFolderModal({
  pending,
  onCancel,
  onCreate,
}: {
  pending: boolean;
  onCancel: () => void;
  onCreate: (name: string) => Promise<string | null>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!name.trim()) return;
    const result = await onCreate(name);
    if (result) setError(result);
  }

  return (
    <>
      <div onClick={pending ? undefined : onCancel} aria-hidden="true" className="fixed inset-0 z-[105] bg-black/60" />
      <div className="fixed inset-0 z-[106] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New folder"
          className="w-full max-w-[380px] rounded-2xl border border-line bg-[#111] p-5 shadow-[0_24px_80px_-16px_rgba(0,0,0,.7)]"
        >
          <h3 className="text-[14px] font-semibold">New folder</h3>
          <input
            autoFocus
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSubmit();
            }}
            placeholder="Folder name"
            className="mt-3 w-full rounded-xl border border-line-2 bg-card-2 px-3.5 py-2.5 text-[13px] text-text placeholder:text-muted focus:border-orange-2/50 focus:outline-none"
          />
          {error && <p className="mt-2 text-[11.5px] text-bad">{error}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-full border border-line-2 bg-card-2 px-3.5 py-2 text-[12.5px] font-semibold text-text transition hover:border-orange-2/50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={pending || !name.trim()}
              className="rounded-full bg-grad-orange px-3.5 py-2 text-[12.5px] font-semibold text-white transition disabled:opacity-50"
            >
              {pending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
