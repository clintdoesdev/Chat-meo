"use client";

import { Archive, ArchiveRestore, Check, Download, Ellipsis, Folder, FolderPlus, Search, Trash2, UserRound, X } from "lucide-react";
import { useRef, useState } from "react";
import { customerName, FILTERS, isUnread, listTimestamp, type Filter } from "@/components/app/inbox/helpers";
import { EmojiText } from "@/components/emoji";
import { Avatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";
import type { ConversationSummary, FolderSummary } from "@/lib/actions/inbox";
import { useHydrated } from "@/lib/use-hydrated";

const SWIPE_REVEAL_PX = 104;

/**
 * One conversation in the list. Swipe left on a touch screen to reveal Archive and Delete; with
 * a mouse the same two buttons appear on hover.
 */
function ConversationRow({
  conversation,
  active,
  swipedOpen,
  onSwipeChange,
  onSelect,
  onArchive,
  onDelete,
}: {
  conversation: ConversationSummary;
  active: boolean;
  swipedOpen: boolean;
  onSwipeChange: (open: boolean) => void;
  onSelect: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const [dragX, setDragX] = useState<number | null>(null);
  const startRef = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null);
  const movedRef = useRef(false);

  // The time is formatted in the viewer's own time zone, so only once we're in their browser.
  const hydrated = useHydrated();
  const offset = dragX ?? (swipedOpen ? -SWIPE_REVEAL_PX : 0);
  const unread = isUnread(conversation);
  const needsYou = conversation.status === "HANDOFF";

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse") return;
    startRef.current = { x: event.clientX, y: event.clientY, base: swipedOpen ? -SWIPE_REVEAL_PX : 0, horizontal: null };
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
    setDragX(Math.max(-SWIPE_REVEAL_PX - 20, Math.min(0, start.base + dx)));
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
    if (shouldOpen !== swipedOpen) onSwipeChange(shouldOpen);
  }

  function onClick() {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if (swipedOpen) {
      onSwipeChange(false);
      return;
    }
    onSelect();
  }

  const actionClass = "flex h-9 w-9 items-center justify-center rounded-full transition-colors";

  return (
    <li className="group relative overflow-hidden">
      {/* Revealed by swiping the row left (touch). */}
      <div className="absolute inset-y-0 right-0 flex items-center gap-2 pr-3" aria-hidden={!swipedOpen}>
        <button
          type="button"
          tabIndex={swipedOpen ? 0 : -1}
          onClick={onArchive}
          aria-label={conversation.archived ? "Unarchive conversation" : "Archive conversation"}
          className={cn(actionClass, "bg-surface-3 text-text")}
        >
          {conversation.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
        <button type="button" tabIndex={swipedOpen ? 0 : -1} onClick={onDelete} aria-label="Delete conversation" className={cn(actionClass, "bg-danger text-white")}>
          <Trash2 size={16} />
        </button>
      </div>

      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "relative flex w-full touch-pan-y select-none items-center gap-3 px-4 py-3 text-left",
          dragX === null && "transition-transform duration-200 ease-out",
          active ? "bg-surface-3" : "bg-surface hover:bg-surface-2",
        )}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
      >
        <span className="relative flex-shrink-0">
          <Avatar name="" seed={conversation.visitorId} size={40} fallback={<UserRound size={18} />} />
          {needsYou && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-accent ring-2 ring-surface" title="Needs you" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-[14px]", unread ? "font-semibold" : "font-medium")}>
              {customerName(conversation.visitorId)}
            </span>
            <span className={cn("flex-shrink-0 text-[11.5px] tabular-nums", unread ? "font-medium text-accent-text" : "text-faint")}>
              {hydrated ? listTimestamp(conversation.lastMessageAt) : ""}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cn("flex min-w-0 flex-1 items-center gap-1 text-[13px]", unread ? "text-text" : "text-muted")}>
              {conversation.lastMessageRole && conversation.lastMessageRole !== "USER" && (
                <span className="flex-shrink-0 text-faint">{conversation.lastMessageRole === "BOT" ? "Bot:" : "You:"}</span>
              )}
              <span className="truncate">
                <EmojiText text={conversation.lastMessagePreview} />
              </span>
            </span>
            {unread ? (
              <span
                className="flex h-[18px] min-w-[18px] flex-shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-ink"
                aria-label={`${conversation.unreadCount} unread`}
              >
                {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
              </span>
            ) : conversation.status === "RESOLVED" ? (
              <Check size={14} className="flex-shrink-0 text-faint" aria-label="Resolved" />
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-[11.5px] text-faint">
            {conversation.botName}
            {needsYou && <span className="font-medium text-accent-text"> · Needs you</span>}
            {conversation.blocked && <span className="text-bad"> · Blocked</span>}
          </span>
        </span>
      </button>

      {/* Mouse: the same actions, on hover. */}
      <div className="absolute right-2 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded-control border border-line-strong bg-surface p-0.5 shadow-pop [@media(hover:hover)]:group-hover:flex">
        <IconButton size="sm" label={conversation.archived ? "Unarchive" : "Archive"} onClick={onArchive}>
          {conversation.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
        </IconButton>
        <IconButton size="sm" tone="danger" label="Delete" onClick={onDelete}>
          <Trash2 size={14} />
        </IconButton>
      </div>
    </li>
  );
}

export function ConversationList({
  conversations,
  totalCount,
  folders,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  counts,
  activeId,
  exportingAll,
  onSelect,
  onArchive,
  onDelete,
  onExportAll,
  onDeleteAllShown,
  onNewFolder,
  onDeleteFolder,
  className,
}: {
  /** Already filtered and searched. */
  conversations: ConversationSummary[];
  totalCount: number;
  folders: FolderSummary[];
  filter: Filter;
  onFilterChange: (filter: Filter) => void;
  search: string;
  onSearchChange: (value: string) => void;
  counts: { unread: number; handoff: number; archived: number };
  activeId: string | null;
  exportingAll: boolean;
  onSelect: (id: string) => void;
  onArchive: (conversation: ConversationSummary) => void;
  onDelete: (conversation: ConversationSummary) => void;
  onExportAll: () => void;
  onDeleteAllShown: () => void;
  onNewFolder: () => void;
  onDeleteFolder: (folderId: string) => void;
  className?: string;
}) {
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);

  function chip(value: Filter, label: React.ReactNode, count?: number) {
    const selected = filter === value;
    return (
      <button
        key={value}
        type="button"
        aria-pressed={selected}
        onClick={() => onFilterChange(value)}
        className={cn(
          "flex h-7 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-medium transition-colors",
          selected ? "bg-text text-bg" : "bg-surface-2 text-muted ring-1 ring-inset ring-line hover:text-text",
        )}
      >
        {label}
        {count ? <span className={cn("tabular-nums", selected ? "opacity-70" : "text-accent-text")}>{count}</span> : null}
      </button>
    );
  }

  const activeFolder = filter.startsWith("folder:") ? folders.find((folder) => `folder:${folder.id}` === filter) : null;

  return (
    <section aria-label="Conversations" className={cn("min-h-0 w-full flex-col border-line bg-surface min-[900px]:w-[360px] min-[900px]:flex-shrink-0 min-[900px]:border-r", className)}>
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="h-9 w-full rounded-control bg-surface-2 pl-9 pr-8 text-[16px] text-text ring-1 ring-inset ring-line placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-accent min-[640px]:text-[13.5px]"
          />
          {search && (
            <button type="button" onClick={() => onSearchChange("")} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-text">
              <X size={13} />
            </button>
          )}
        </div>
        <Menu
          trigger={({ toggle, open }) => (
            <IconButton label="Inbox actions" onClick={toggle} active={open} size="lg" className="h-9 w-9" aria-haspopup="menu">
              {exportingAll ? <Spinner size={16} /> : <Ellipsis size={17} />}
            </IconButton>
          )}
        >
          <MenuItem icon={<FolderPlus size={15} />} onClick={onNewFolder}>
            New folder
          </MenuItem>
          {activeFolder && (
            <MenuItem icon={<Folder size={15} />} tone="danger" onClick={() => onDeleteFolder(activeFolder.id)}>
              Delete folder “{activeFolder.name}”
            </MenuItem>
          )}
          <MenuItem icon={<Download size={15} />} onClick={onExportAll} disabled={exportingAll || totalCount === 0}>
            Export all chats
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 size={15} />} tone="danger" onClick={onDeleteAllShown} disabled={conversations.length === 0}>
            Delete all shown ({conversations.length})
          </MenuItem>
        </Menu>
      </div>

      <div className="scroll-none flex gap-1.5 overflow-x-auto border-b border-line px-3 pb-2.5">
        {FILTERS.map((item) => chip(item.value, item.label, item.value === "UNREAD" ? counts.unread : item.value === "HANDOFF" ? counts.handoff : undefined))}
        {chip("ARCHIVED", "Archived", counts.archived)}
        {folders.map((folder) =>
          chip(
            `folder:${folder.id}`,
            <>
              <Folder size={12} />
              {folder.name}
            </>,
          ),
        )}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {conversations.length === 0 ? (
          <p className="px-6 py-14 text-center text-[13.5px] text-muted">
            {search.trim()
              ? "No conversations match your search."
              : filter === "UNREAD"
                ? "You're all caught up."
                : filter === "HANDOFF"
                  ? "No one is waiting on you."
                  : "No conversations here."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {conversations.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                active={conversation.id === activeId}
                swipedOpen={swipeOpenId === conversation.id}
                onSwipeChange={(open) => setSwipeOpenId(open ? conversation.id : null)}
                onSelect={() => onSelect(conversation.id)}
                onArchive={() => {
                  setSwipeOpenId(null);
                  onArchive(conversation);
                }}
                onDelete={() => {
                  setSwipeOpenId(null);
                  onDelete(conversation);
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
