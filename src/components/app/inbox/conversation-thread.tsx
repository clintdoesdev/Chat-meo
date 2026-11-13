"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Copy,
  Download,
  Ellipsis,
  FolderPlus,
  Info,
  Mail,
  MessageSquare,
  RotateCcw,
  Search,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildRenderItems, customerName, quotePreviewLabel, quotePreviewText, type DetailMessage } from "@/components/app/inbox/helpers";
import { MessageRow } from "@/components/app/inbox/message-row";
import { ChatComposer } from "@/components/chat/chat-composer";
import { EmojiText } from "@/components/emoji";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";
import type { ConversationDetail, FolderSummary } from "@/lib/actions/inbox";
import type { OutgoingAttachment } from "@/lib/chat/attachments";

// The thread is "at the bottom" within this many px — new messages keep it scrolled down if the
// seller is basically already there, but never yank them away from history they scrolled up to read.
const NEAR_BOTTOM_PX = 80;
const ONLINE_WINDOW_MS = 60_000;
const TYPING_PING_MS = 3000;

export type ThreadBusy = {
  sending: boolean;
  resolving: boolean;
  restarting: boolean;
  archiving: boolean;
  blocking: boolean;
  exporting: boolean;
  starringId: string | null;
  reactingId: string | null;
  deletingMessageId: string | null;
};

/** Shown in the thread pane on wide screens while no conversation is open. */
export function ThreadPlaceholder() {
  return (
    <div className="hidden min-w-0 flex-1 items-center justify-center bg-bg min-[900px]:flex">
      <EmptyState icon={<MessageSquare size={20} />} title="Select a conversation" description="Pick a chat on the left to read it and reply." />
    </div>
  );
}

function StatusLine({ detail }: { detail: ConversationDetail }) {
  if (detail.visitorTyping) return <span className="font-medium text-accent-text">typing…</span>;
  const online = detail.visitorLastSeenAt && Date.now() - new Date(detail.visitorLastSeenAt).getTime() < ONLINE_WINDOW_MS;
  return (
    <>
      {detail.botName}
      {online && <span className="text-ok"> · online</span>}
      {detail.blocked && <span className="text-bad"> · blocked</span>}
    </>
  );
}

/**
 * One open conversation: who it's with, what state it's in, the messages, and the reply box.
 * Mounted with `key={conversationId}`, so its own state (draft, search, the message being
 * replied to) starts fresh for each conversation.
 */
export function ConversationThread({
  detail,
  loading,
  folders,
  busy,
  error,
  onClose,
  onSend,
  onTyping,
  onResolve,
  onRestart,
  onArchiveToggle,
  onBlockToggle,
  onExport,
  onDelete,
  onMoveToFolder,
  onNewFolder,
  onToggleStar,
  onReact,
  onForward,
  onDeleteMessage,
}: {
  detail: ConversationDetail | null;
  loading: boolean;
  folders: FolderSummary[];
  busy: ThreadBusy;
  error: string | null;
  onClose: () => void;
  /** Resolves to false if the send failed — the draft is then put back in the box. */
  onSend: (text: string, attachment: OutgoingAttachment | undefined, replyTo: DetailMessage | null) => Promise<boolean>;
  onTyping: () => void;
  onResolve: () => void;
  onRestart: () => void;
  onArchiveToggle: () => void;
  onBlockToggle: () => void;
  onExport: () => void;
  onDelete: () => void;
  onMoveToFolder: (folderId: string | null) => void;
  onNewFolder: () => void;
  onToggleStar: (message: DetailMessage) => void;
  onReact: (message: DetailMessage, emoji: string) => void;
  onForward: (message: DetailMessage) => void;
  onDeleteMessage: (message: DetailMessage) => void;
}) {
  const [replyText, setReplyText] = useState("");
  const [replyingTo, setReplyingTo] = useState<DetailMessage | null>(null);
  const [starredOnly, setStarredOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTypingPingRef = useRef(0);

  useEffect(() => () => clearTimeout(highlightTimerRef.current), []);

  // Follow new messages — always when the conversation first loads, afterwards only if the
  // seller is already at the bottom.
  const messageCount = detail?.messages.length ?? 0;
  useEffect(() => {
    const el = scrollRef.current;
    if (el && nearBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messageCount, detail?.visitorTyping]);

  function handleScroll() {
    const el = scrollRef.current;
    if (el) nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  }

  function jumpToMessage(id: string) {
    const el = messageRefs.current.get(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    clearTimeout(highlightTimerRef.current);
    setHighlightedId(id);
    highlightTimerRef.current = setTimeout(() => setHighlightedId(null), 1400);
  }

  const query = messageQuery.trim().toLowerCase();
  const matches =
    query && detail
      ? detail.messages.filter((m) => (m.contentType === "TEXT" ? m.content : (m.caption ?? "")).toLowerCase().includes(query))
      : [];

  function stepSearch(direction: 1 | -1) {
    if (matches.length === 0) return;
    const next = (matchIndex + direction + matches.length) % matches.length;
    setMatchIndex(next);
    jumpToMessage(matches[next].id);
  }

  async function send(attachment?: OutgoingAttachment) {
    const text = replyText.trim();
    if (!text && !attachment) return;
    const quoting = replyingTo;
    setReplyText("");
    setReplyingTo(null);
    nearBottomRef.current = true;
    const ok = await onSend(text, attachment, quoting);
    if (!ok) {
      setReplyText(text);
      setReplyingTo(quoting);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Clipboard access can be denied (permissions, insecure context) — the text can still be
      // selected and copied by hand.
      return false;
    }
  }

  const visibleMessages = detail ? (starredOnly ? detail.messages.filter((m) => m.starred) : detail.messages) : [];
  const seenAt = detail?.visitorLastSeenAt ? new Date(detail.visitorLastSeenAt).getTime() : null;

  return (
    <section
      aria-label="Conversation"
      className="fixed inset-0 z-[80] flex min-w-0 animate-slide-in flex-col bg-bg min-[900px]:static min-[900px]:z-auto min-[900px]:flex-1 min-[900px]:animate-none"
    >
      {/* Header */}
      <header className="flex h-14 flex-shrink-0 items-center gap-2 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)] min-[900px]:px-4 min-[900px]:pt-0" style={{ boxSizing: "content-box" }}>
        <IconButton label="Back to conversations" size="lg" onClick={onClose} className="min-[900px]:hidden">
          <ArrowLeft size={19} />
        </IconButton>
        {detail ? (
          <Avatar name="" seed={detail.visitorId} size={36} fallback={<UserRound size={16} />} />
        ) : (
          <span className="h-9 w-9 flex-shrink-0 rounded-full bg-surface-3" />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14.5px] font-semibold leading-tight">{detail ? customerName(detail.visitorId) : "Conversation"}</h2>
          {detail && (
            <p className="truncate text-[12px] leading-tight text-muted">
              <StatusLine detail={detail} />
            </p>
          )}
        </div>

        {detail && (
          <>
            <IconButton
              label={searchOpen ? "Close search" : "Search in conversation"}
              active={searchOpen}
              onClick={() => {
                setSearchOpen((value) => !value);
                setMessageQuery("");
              }}
            >
              <Search size={16} />
            </IconButton>

            {/* Customer details */}
            <Menu
              width={300}
              trigger={({ toggle, open }) => (
                <IconButton label="Customer details" active={open} onClick={toggle} aria-haspopup="menu">
                  <Info size={16} />
                </IconButton>
              )}
            >
              <div className="px-2.5 pb-2 pt-1.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name="" seed={detail.visitorId} size={38} fallback={<UserRound size={17} />} />
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-semibold">{customerName(detail.visitorId)}</div>
                    <div className="text-[12px] text-faint">via {detail.botName}</div>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[12.5px]">
                  <dt className="text-muted">Status</dt>
                  <dd>
                    <Badge tone={detail.status === "HANDOFF" ? "accent" : detail.status === "RESOLVED" ? "ok" : "neutral"}>
                      {detail.status === "HANDOFF" ? "Needs you" : detail.status === "RESOLVED" ? "Resolved" : "With the bot"}
                    </Badge>
                  </dd>
                  <dt className="text-muted">Started</dt>
                  <dd>{new Date(detail.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</dd>
                  <dt className="text-muted">Messages</dt>
                  <dd className="tabular-nums">{detail.messages.length}</dd>
                  <dt className="text-muted">Last seen</dt>
                  <dd>
                    {detail.visitorLastSeenAt
                      ? new Date(detail.visitorLastSeenAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
                      : "—"}
                  </dd>
                  <dt className="text-muted">Email</dt>
                  <dd className="truncate">{detail.visitorEmail ?? "Not provided"}</dd>
                </dl>
              </div>
              <MenuSeparator />
              {detail.visitorEmail && (
                <MenuItem icon={<Mail size={15} />} href={`mailto:${detail.visitorEmail}`} external>
                  Email this customer
                </MenuItem>
              )}
              <MenuItem
                icon={copiedId ? <Check size={15} className="text-ok" /> : <Copy size={15} />}
                keepOpen
                onClick={async () => {
                  if (await copyText(detail.visitorId)) {
                    setCopiedId(true);
                    setTimeout(() => setCopiedId(false), 1600);
                  }
                }}
              >
                {copiedId ? "Copied" : "Copy customer ID"}
              </MenuItem>
            </Menu>

            {/* Conversation actions */}
            <Menu
              width={232}
              trigger={({ toggle, open }) => (
                <IconButton label="Conversation actions" active={open} onClick={toggle} aria-haspopup="menu">
                  <Ellipsis size={17} />
                </IconButton>
              )}
            >
              <MenuItem icon={<Star size={15} />} selected={starredOnly} onClick={() => setStarredOnly((value) => !value)}>
                Starred messages only
              </MenuItem>
              <MenuItem icon={busy.restarting ? <Spinner size={14} /> : <RotateCcw size={15} />} disabled={busy.restarting} onClick={onRestart}>
                Restart the bot
              </MenuItem>
              <MenuSeparator />
              <MenuLabel>Folder</MenuLabel>
              <MenuItem selected={detail.folderId === null} onClick={() => onMoveToFolder(null)}>
                No folder
              </MenuItem>
              {folders.map((folder) => (
                <MenuItem key={folder.id} selected={detail.folderId === folder.id} onClick={() => onMoveToFolder(folder.id)}>
                  {folder.name}
                </MenuItem>
              ))}
              <MenuItem icon={<FolderPlus size={15} />} tone="accent" onClick={onNewFolder}>
                New folder…
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                icon={busy.archiving ? <Spinner size={14} /> : detail.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                disabled={busy.archiving}
                onClick={onArchiveToggle}
              >
                {detail.archived ? "Unarchive" : "Archive"}
              </MenuItem>
              <MenuItem icon={busy.exporting ? <Spinner size={14} /> : <Download size={15} />} disabled={busy.exporting} onClick={onExport}>
                Export chat
              </MenuItem>
              <MenuItem icon={busy.blocking ? <Spinner size={14} /> : <Ban size={15} />} tone={detail.blocked ? "default" : "danger"} disabled={busy.blocking} onClick={onBlockToggle}>
                {detail.blocked ? "Unblock customer" : "Block customer"}
              </MenuItem>
              <MenuItem icon={<Trash2 size={15} />} tone="danger" onClick={onDelete}>
                Delete conversation
              </MenuItem>
            </Menu>
          </>
        )}
      </header>

      {/* Where the conversation stands, and the one thing to do about it */}
      {detail && (
        <div
          className={cn(
            "flex flex-shrink-0 items-center gap-3 border-b border-line px-4 py-2 text-[12.5px]",
            detail.status === "HANDOFF" ? "bg-accent-soft text-text" : "bg-surface text-muted",
          )}
        >
          <span className="min-w-0 flex-1">
            {detail.status === "HANDOFF"
              ? "This customer is waiting for you — the bot has stepped back."
              : detail.status === "RESOLVED"
                ? "Resolved. The bot starts over if this customer writes again."
                : "The bot is handling this chat. Reply any time to step in."}
          </span>
          {detail.status === "RESOLVED" ? (
            <Button size="sm" icon={<RotateCcw size={13} />} loading={busy.restarting} onClick={onRestart}>
              Reopen
            </Button>
          ) : (
            <Button size="sm" variant={detail.status === "HANDOFF" ? "primary" : "secondary"} icon={<CircleCheck size={14} />} loading={busy.resolving} onClick={onResolve}>
              Resolve
            </Button>
          )}
        </div>
      )}

      {detail && searchOpen && (
        <div className="flex flex-shrink-0 items-center gap-2 border-b border-line bg-surface px-4 py-1.5">
          <Search size={14} className="flex-shrink-0 text-faint" />
          <input
            autoFocus
            value={messageQuery}
            onChange={(event) => {
              setMessageQuery(event.target.value);
              setMatchIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") stepSearch(event.shiftKey ? -1 : 1);
              if (event.key === "Escape") {
                event.stopPropagation();
                setSearchOpen(false);
              }
            }}
            placeholder="Search this conversation"
            aria-label="Search this conversation"
            className="h-8 min-w-0 flex-1 bg-transparent text-[16px] text-text placeholder:text-faint focus:outline-none min-[640px]:text-[13.5px]"
          />
          {query && (
            <span className="flex-shrink-0 text-[12px] tabular-nums text-muted">
              {matches.length > 0 ? `${Math.min(matchIndex + 1, matches.length)} of ${matches.length}` : "No matches"}
            </span>
          )}
          <IconButton size="sm" label="Previous match" disabled={matches.length === 0} onClick={() => stepSearch(-1)}>
            <ChevronUp size={15} />
          </IconButton>
          <IconButton size="sm" label="Next match" disabled={matches.length === 0} onClick={() => stepSearch(1)}>
            <ChevronDown size={15} />
          </IconButton>
          <IconButton size="sm" label="Close search" onClick={() => setSearchOpen(false)}>
            <X size={15} />
          </IconButton>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1 min-[900px]:px-6">
        {loading && (
          <div className="flex h-full items-center justify-center text-muted">
            <Spinner size={20} />
          </div>
        )}
        {!loading && !detail && <p className="py-12 text-center text-[13.5px] text-muted">Couldn&apos;t load this conversation.</p>}
        {!loading && detail && detail.messages.length === 0 && <p className="py-12 text-center text-[13.5px] text-muted">No messages in this conversation yet.</p>}
        {!loading && detail && starredOnly && visibleMessages.length === 0 && detail.messages.length > 0 && (
          <p className="py-12 text-center text-[13.5px] text-muted">
            No starred messages.{" "}
            <button type="button" onClick={() => setStarredOnly(false)} className="font-medium text-accent-text hover:underline">
              Show all
            </button>
          </p>
        )}
        {!loading && detail && (
          <div className="mx-auto flex max-w-[780px] flex-col">
            {buildRenderItems(visibleMessages).map((item) =>
              item.kind === "divider" ? (
                <div key={item.key} className="mb-1 mt-5 text-center text-[11.5px] font-medium text-faint">
                  {item.label}
                </div>
              ) : (
                <MessageRow
                  key={item.message.id}
                  message={item.message}
                  firstInRun={item.firstInRun}
                  lastInRun={item.lastInRun}
                  seenByCustomer={seenAt !== null && new Date(item.message.createdAt).getTime() <= seenAt}
                  visitorId={detail.visitorId}
                  starring={busy.starringId === item.message.id}
                  deleting={busy.deletingMessageId === item.message.id}
                  reacting={busy.reactingId === item.message.id}
                  highlighted={highlightedId === item.message.id}
                  registerRef={(el) => {
                    if (el) messageRefs.current.set(item.message.id, el);
                    else messageRefs.current.delete(item.message.id);
                  }}
                  onReply={() => setReplyingTo(item.message)}
                  onStar={() => onToggleStar(item.message)}
                  onCopy={() => void copyText(item.message.contentType === "TEXT" ? item.message.content : (item.message.caption ?? ""))}
                  onReact={(emoji) => onReact(item.message, emoji)}
                  onForward={() => onForward(item.message)}
                  onDeleteRequest={() => onDeleteMessage(item.message)}
                  onJumpToQuote={item.message.replyTo ? () => jumpToMessage(item.message.replyTo!.id) : undefined}
                />
              ),
            )}
            {detail.visitorTyping && (
              <div className="mt-3.5 flex">
                <span className="flex items-center gap-1 rounded-[18px] bg-surface-2 px-3.5 py-3 ring-1 ring-inset ring-line" aria-label="The customer is typing">
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Reply box */}
      {detail && (
        <div className="chat-vars flex-shrink-0">
          {detail.blocked ? (
            <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-[13px] text-muted">
              <span>You blocked this customer. The bot doesn&apos;t reply to them and you won&apos;t be notified.</span>
              <Button size="sm" loading={busy.blocking} onClick={onBlockToggle}>
                Unblock
              </Button>
            </div>
          ) : (
            <ChatComposer
              value={replyText}
              onChange={(value) => {
                setReplyText(value);
                // Throttled "typing…" heartbeat for the customer's chat.
                if (value.trim() && Date.now() - lastTypingPingRef.current > TYPING_PING_MS) {
                  lastTypingPingRef.current = Date.now();
                  onTyping();
                }
              }}
              onSendText={() => void send()}
              onSendAttachment={(attachment) => send(attachment)}
              busy={busy.sending}
              placeholder="Reply as yourself…"
              error={error}
              above={
                replyingTo ? (
                  <div className="m-1.5 mb-0 flex items-start gap-2 rounded-[14px] border-l-[3px] border-accent bg-surface-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-accent-text">Replying to {quotePreviewLabel(replyingTo.role, detail.visitorId)}</p>
                      <p className="truncate text-[12.5px] text-muted">
                        <EmojiText text={quotePreviewText(replyingTo)} />
                      </p>
                    </div>
                    <IconButton size="sm" label="Cancel reply" onClick={() => setReplyingTo(null)}>
                      <X size={14} />
                    </IconButton>
                  </div>
                ) : null
              }
            />
          )}
        </div>
      )}
    </section>
  );
}
