"use client";

import { Inbox } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationList } from "@/components/app/inbox/conversation-list";
import { ConversationThread, ThreadPlaceholder, type ThreadBusy } from "@/components/app/inbox/conversation-thread";
import { customerName, downloadTextFile, isUnread, type DetailMessage, type Filter } from "@/components/app/inbox/helpers";
import { ForwardMessageModal, NewFolderModal } from "@/components/app/inbox/inbox-modals";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/modal";
import { Toast } from "@/components/ui/toast";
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
  listConversations,
  markAgentTyping,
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
import type { OutgoingAttachment } from "@/lib/chat/attachments";

// How often the list and the open conversation re-fetch, so an incoming message shows up without
// a reload — plain polling rather than a websocket, in keeping with the rest of this app. Skipped
// while the tab is hidden.
const LIST_POLL_MS = 6000;
const DETAIL_POLL_MS = 3000;
const BASE_TITLE = "Inbox — Chatmeo";

/** Whether a freshly fetched transcript shows anything the one on screen doesn't — new or
 * removed messages, a star or reaction changed (here or on another device), or the conversation's
 * own state. When nothing differs the old object is kept, so the thread doesn't re-render. */
function sameDetail(a: ConversationDetail, b: ConversationDetail): boolean {
  return (
    a.status === b.status &&
    a.archived === b.archived &&
    a.blocked === b.blocked &&
    a.folderId === b.folderId &&
    a.visitorTyping === b.visitorTyping &&
    a.visitorLastSeenAt === b.visitorLastSeenAt &&
    a.messages.length === b.messages.length &&
    a.messages.every((message, index) => {
      const other = b.messages[index];
      return message.id === other.id && message.starred === other.starred && message.agentReaction === other.agentReaction;
    })
  );
}

type Confirm =
  | { kind: "conversation"; id: string; visitorId: string }
  | { kind: "message"; id: string }
  | { kind: "all"; ids: string[] }
  | { kind: "folder"; id: string; name: string };

/**
 * The Inbox: every conversation across the seller's bots on the left, the open one on the right
 * (on phones the open conversation takes over the screen). This component owns the data and
 * every action on it; ConversationList and ConversationThread render it.
 */
export function InboxView({
  conversations: initialConversations,
  folders: initialFolders,
  initialConversationId = null,
}: {
  conversations: ConversationSummary[];
  folders: FolderSummary[];
  /** From `?c=` — set by a push notification's deep link, so tapping "New message from …" lands
   * straight in that conversation. */
  initialConversationId?: string | null;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [folders, setFolders] = useState(initialFolders);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "bad" } | null>(null);

  const [sending, setSending] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [starringId, setStarringId] = useState<string | null>(null);
  const [reactingId, setReactingId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [forwarding, setForwarding] = useState<DetailMessage | null>(null);
  const [forwardPending, setForwardPending] = useState(false);
  const [forwardError, setForwardError] = useState<string | null>(null);
  // "closed", or what the new folder is for: null = just create it; an id = also file that
  // conversation into it (opened from a conversation's "New folder…").
  const [newFolderFor, setNewFolderFor] = useState<string | null | "closed">("closed");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const sendingRef = useRef(false);
  // Edits to the open conversation that are still on their way to the server (a star, a
  // reaction, a folder move…). While any is in flight, a transcript fetched from the server may
  // predate it, so refreshes are skipped rather than allowed to undo what's on screen.
  const pendingEditsRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  function flash(message: string, tone: "ok" | "bad" = "ok") {
    setToast({ message, tone });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === "ARCHIVED") {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
        if (filter.startsWith("folder:")) {
          if (c.folderId !== filter.slice("folder:".length)) return false;
        } else if (filter === "UNREAD") {
          if (!isUnread(c)) return false;
        } else if (filter !== "all" && c.status !== filter) {
          return false;
        }
      }
      if (!query) return true;
      return (
        c.visitorId.toLowerCase().includes(query) ||
        customerName(c.visitorId).toLowerCase().includes(query) ||
        c.botName.toLowerCase().includes(query) ||
        c.lastMessagePreview.toLowerCase().includes(query)
      );
    });
  }, [conversations, filter, search]);

  const counts = useMemo(
    () => ({
      unread: conversations.filter((c) => !c.archived && isUnread(c)).length,
      handoff: conversations.filter((c) => !c.archived && c.status === "HANDOFF").length,
      archived: conversations.filter((c) => c.archived).length,
    }),
    [conversations],
  );

  // Unread count in the tab title, like an email client — so a backgrounded Inbox tab still
  // says when something needs attention.
  useEffect(() => {
    document.title = counts.unread > 0 ? `(${counts.unread}) ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [counts.unread]);

  // List refresh — a new conversation, or a new message in an existing one.
  useEffect(() => {
    const interval = setInterval(async () => {
      if (document.hidden) return;
      const result = await listConversations();
      // The open conversation is read as it's polled, so it never comes back as unread.
      setConversations(result.map((c) => (c.id === activeIdRef.current ? { ...c, unread: false, unreadCount: 0 } : c)));
    }, LIST_POLL_MS);
    return () => clearInterval(interval);
  }, []);

  // Open-conversation refresh — what shows an incoming message live. Paused mid-send so a poll
  // can't land between the optimistic append and the send's own response and make the just-sent
  // message flicker away and back.
  useEffect(() => {
    if (!activeId) return;
    const interval = setInterval(async () => {
      if (document.hidden || sendingRef.current || pendingEditsRef.current > 0) return;
      const result = await getConversationMessages(activeId);
      // Anything that started while the fetch was in flight wins over what it brought back.
      if (!result || activeIdRef.current !== activeId || sendingRef.current || pendingEditsRef.current > 0) return;
      setDetail((prev) => (prev && sameDetail(prev, result) ? prev : result));
    }, DETAIL_POLL_MS);
    return () => clearInterval(interval);
  }, [activeId]);

  const patchConversation = useCallback((id: string, patch: Partial<ConversationSummary>) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  /** Keeps `?c=<id>` in the address bar in step with the open conversation, without a navigation
   * — so a reload (or a copied link) comes back to the same one. */
  function syncUrl(id: string | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("c", id);
    else url.searchParams.delete("c");
    window.history.replaceState(null, "", url.toString());
  }

  const openConversation = useCallback(
    async (id: string) => {
      setActiveId(id);
      setDetail(null);
      setError(null);
      setLoadingDetail(true);
      syncUrl(id);
      const result = await getConversationMessages(id);
      if (activeIdRef.current !== id) return;
      setLoadingDetail(false);
      setDetail(result);
      patchConversation(id, { unread: false, unreadCount: 0 });
    },
    [patchConversation],
  );

  const close = useCallback(() => {
    setActiveId(null);
    setDetail(null);
    setError(null);
    syncUrl(null);
  }, []);

  useEffect(() => {
    if (initialConversationId) void openConversation(initialConversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the deep link is consumed once, on mount
  }, [initialConversationId]);

  // Escape closes the open conversation (menus and dialogs handle their own Escape first).
  useEffect(() => {
    if (!activeId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeId, close]);

  function patchMessage(messageId: string, patch: Partial<DetailMessage>) {
    setDetail((prev) => (prev ? { ...prev, messages: prev.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)) } : prev));
  }

  async function handleSend(text: string, attachment: OutgoingAttachment | undefined, replyTo: DetailMessage | null): Promise<boolean> {
    const conversationId = activeId;
    if (!conversationId) return false;

    // Optimistic: shows up instantly rather than after the round trip; rolled back on failure.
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
                content: attachment ? attachment.dataUri : text,
                contentType: attachment ? attachment.kind : "TEXT",
                caption: attachment ? text || null : null,
                fileName: attachment?.fileName ?? null,
                createdAt: new Date().toISOString(),
                starred: false,
                replyToId: replyTo?.id ?? null,
                replyTo: replyTo
                  ? {
                      id: replyTo.id,
                      role: replyTo.role,
                      content: replyTo.content,
                      contentType: replyTo.contentType,
                      caption: replyTo.caption,
                      fileName: replyTo.fileName,
                    }
                  : null,
                agentReaction: null,
                forwarded: false,
              },
            ],
          }
        : prev,
    );
    setSending(true);
    sendingRef.current = true;
    setError(null);
    const result = await sendAgentReply(conversationId, text, replyTo?.id, attachment);
    setSending(false);
    sendingRef.current = false;
    if (result.error) {
      setError(result.error);
      setDetail((prev) => (prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== optimisticId) } : prev));
      return false;
    }
    const fresh = await getConversationMessages(conversationId);
    if (fresh && activeIdRef.current === conversationId && pendingEditsRef.current === 0) setDetail(fresh);
    return true;
  }

  async function handleResolve() {
    if (!activeId) return;
    setResolving(true);
    const result = await resolveConversation(activeId);
    setResolving(false);
    if (result.error) return setError(result.error);
    setDetail((prev) => (prev ? { ...prev, status: "RESOLVED" } : prev));
    patchConversation(activeId, { status: "RESOLVED" });
  }

  async function handleRestart() {
    if (!activeId) return;
    setRestarting(true);
    const result = await restartBotForConversation(activeId);
    setRestarting(false);
    if (result.error) return setError(result.error);
    setDetail((prev) => (prev ? { ...prev, status: "OPEN" } : prev));
    patchConversation(activeId, { status: "OPEN" });
    flash("The bot has picked this chat back up");
  }

  async function setArchived(id: string, archived: boolean) {
    if (id === activeId) setArchiving(true);
    const result = await setConversationArchived(id, archived);
    setArchiving(false);
    if (result.error) return flash(result.error, "bad");
    patchConversation(id, { archived });
    if (id === activeId) setDetail((prev) => (prev ? { ...prev, archived } : prev));
    flash(archived ? "Conversation archived" : "Conversation unarchived");
  }

  async function handleBlockToggle() {
    if (!activeId || !detail) return;
    const next = !detail.blocked;
    setBlocking(true);
    const result = await setConversationBlocked(activeId, next);
    setBlocking(false);
    if (result.error) return setError(result.error);
    setDetail((prev) => (prev ? { ...prev, blocked: next } : prev));
    patchConversation(activeId, { blocked: next });
  }

  async function handleToggleStar(message: DetailMessage) {
    const next = !message.starred;
    setStarringId(message.id);
    patchMessage(message.id, { starred: next });
    pendingEditsRef.current += 1;
    const result = await toggleMessageStar(message.id, next);
    pendingEditsRef.current -= 1;
    setStarringId(null);
    if (result.error) {
      patchMessage(message.id, { starred: !next });
      setError(result.error);
    }
  }

  async function handleReact(message: DetailMessage, emoji: string) {
    const next = message.agentReaction === emoji ? null : emoji;
    setReactingId(message.id);
    patchMessage(message.id, { agentReaction: next });
    pendingEditsRef.current += 1;
    const result = await setMessageReaction(message.id, next);
    pendingEditsRef.current -= 1;
    setReactingId(null);
    if (result.error) {
      patchMessage(message.id, { agentReaction: message.agentReaction });
      setError(result.error);
    }
  }

  async function handleForward(targetConversationId: string) {
    if (!forwarding) return;
    setForwardPending(true);
    setForwardError(null);
    const result = await forwardMessage(forwarding.id, targetConversationId);
    setForwardPending(false);
    if (result.error) return setForwardError(result.error);
    setForwarding(null);
    flash("Message forwarded");
  }

  async function handleExport(ids: string[] | undefined, filename: string) {
    const result = await exportConversationsAsText(ids);
    if (result.error || !result.text) return flash(result.error ?? "Nothing to export.", "bad");
    downloadTextFile(filename, result.text);
  }

  async function handleMoveToFolder(folderId: string | null) {
    if (!activeId) return;
    const result = await assignConversationToFolder(activeId, folderId);
    if (result.error) return setError(result.error);
    setDetail((prev) => (prev ? { ...prev, folderId } : prev));
    patchConversation(activeId, { folderId });
  }

  async function handleCreateFolder(name: string): Promise<string | null> {
    setCreatingFolder(true);
    const result = await createFolder(name);
    setCreatingFolder(false);
    if (result.error || !result.folder) return result.error ?? "Couldn't create the folder.";

    const folder = result.folder;
    setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
    if (typeof newFolderFor === "string") {
      const conversationId = newFolderFor;
      const assign = await assignConversationToFolder(conversationId, folder.id);
      if (!assign.error) {
        setDetail((prev) => (prev && prev.id === conversationId ? { ...prev, folderId: folder.id } : prev));
        patchConversation(conversationId, { folderId: folder.id });
      }
    }
    setNewFolderFor("closed");
    return null;
  }

  async function runConfirm() {
    if (!confirm) return;
    setConfirmPending(true);

    if (confirm.kind === "conversation") {
      const result = await deleteConversation(confirm.id);
      if (result.error) flash(result.error, "bad");
      else {
        setConversations((prev) => prev.filter((c) => c.id !== confirm.id));
        if (activeId === confirm.id) close();
      }
    } else if (confirm.kind === "message") {
      setDeletingMessageId(confirm.id);
      const result = await deleteMessage(confirm.id);
      setDeletingMessageId(null);
      if (result.error) setError(result.error);
      else {
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                messages: prev.messages
                  .filter((m) => m.id !== confirm.id)
                  // A message that quoted the one just deleted loses its quote rather than
                  // pointing at nothing (matches the foreign key's SET NULL).
                  .map((m) => (m.replyToId === confirm.id ? { ...m, replyToId: null, replyTo: null } : m)),
              }
            : prev,
        );
      }
    } else if (confirm.kind === "all") {
      const result = await deleteConversations(confirm.ids);
      if (result.error) flash(result.error, "bad");
      else {
        const deleted = new Set(confirm.ids);
        setConversations((prev) => prev.filter((c) => !deleted.has(c.id)));
        if (activeId && deleted.has(activeId)) close();
      }
    } else {
      const result = await deleteFolder(confirm.id);
      if (result.error) flash(result.error, "bad");
      else {
        setFolders((prev) => prev.filter((f) => f.id !== confirm.id));
        setConversations((prev) => prev.map((c) => (c.folderId === confirm.id ? { ...c, folderId: null } : c)));
        setDetail((prev) => (prev?.folderId === confirm.id ? { ...prev, folderId: null } : prev));
        if (filter === `folder:${confirm.id}`) setFilter("all");
      }
    }

    setConfirmPending(false);
    setConfirm(null);
  }

  if (conversations.length === 0) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--shell-top)-var(--shell-bottom))] items-center justify-center">
        <EmptyState
          icon={<Inbox size={20} />}
          title="No conversations yet"
          description="Once a customer chats with one of your bots, the conversation shows up here — and you can step in whenever a human is needed."
        />
      </div>
    );
  }

  const busy: ThreadBusy = {
    sending,
    resolving,
    restarting,
    archiving,
    blocking,
    exporting: exportingId !== null && exportingId === activeId,
    starringId,
    reactingId,
    deletingMessageId,
  };

  return (
    <div className="flex h-[calc(100dvh-var(--shell-top)-var(--shell-bottom))]">
      <ConversationList
        className="flex"
        conversations={filtered}
        totalCount={conversations.length}
        folders={folders}
        filter={filter}
        onFilterChange={setFilter}
        search={search}
        onSearchChange={setSearch}
        counts={counts}
        activeId={activeId}
        exportingAll={exportingAll}
        onSelect={(id) => void openConversation(id)}
        onArchive={(conversation) => void setArchived(conversation.id, !conversation.archived)}
        onDelete={(conversation) => setConfirm({ kind: "conversation", id: conversation.id, visitorId: conversation.visitorId })}
        onExportAll={async () => {
          setExportingAll(true);
          await handleExport(undefined, `chatmeo-export-${new Date().toISOString().slice(0, 10)}.txt`);
          setExportingAll(false);
        }}
        onDeleteAllShown={() => setConfirm({ kind: "all", ids: filtered.map((c) => c.id) })}
        onNewFolder={() => setNewFolderFor(null)}
        onDeleteFolder={(folderId) => {
          const folder = folders.find((f) => f.id === folderId);
          if (folder) setConfirm({ kind: "folder", id: folder.id, name: folder.name });
        }}
      />

      {activeId ? (
        <ConversationThread
          key={activeId}
          detail={detail}
          loading={loadingDetail}
          folders={folders}
          busy={busy}
          error={error}
          onClose={close}
          onSend={handleSend}
          onTyping={() => void markAgentTyping(activeId)}
          onResolve={() => void handleResolve()}
          onRestart={() => void handleRestart()}
          onArchiveToggle={() => detail && void setArchived(activeId, !detail.archived)}
          onBlockToggle={() => void handleBlockToggle()}
          onExport={async () => {
            if (!detail) return;
            setExportingId(activeId);
            await handleExport([activeId], `chatmeo-${detail.visitorId.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.txt`);
            setExportingId(null);
          }}
          onDelete={() => detail && setConfirm({ kind: "conversation", id: activeId, visitorId: detail.visitorId })}
          onMoveToFolder={(folderId) => void handleMoveToFolder(folderId)}
          onNewFolder={() => setNewFolderFor(activeId)}
          onToggleStar={(message) => void handleToggleStar(message)}
          onReact={(message, emoji) => void handleReact(message, emoji)}
          onForward={(message) => {
            setForwardError(null);
            setForwarding(message);
          }}
          onDeleteMessage={(message) => setConfirm({ kind: "message", id: message.id })}
        />
      ) : (
        <ThreadPlaceholder />
      )}

      {confirm?.kind === "conversation" && (
        <ConfirmDialog
          title="Delete this conversation?"
          description={`This permanently deletes the whole chat with ${customerName(confirm.visitorId)}. If you just want it out of the way, archive it instead.`}
          confirmLabel="Delete"
          pending={confirmPending}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "message" && (
        <ConfirmDialog
          title="Delete this message?"
          description="It's removed from the transcript here. Anything already delivered to the customer stays delivered."
          confirmLabel="Delete"
          pending={confirmPending}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "all" && (
        <ConfirmDialog
          title={`Delete ${confirm.ids.length} conversation${confirm.ids.length === 1 ? "" : "s"}?`}
          description={
            filter === "all" && !search.trim()
              ? "This permanently deletes every conversation in your Inbox that isn't archived. It can't be undone."
              : "This permanently deletes every conversation in the list right now — the ones matching your current filter and search. It can't be undone."
          }
          confirmLabel={`Delete ${confirm.ids.length}`}
          pending={confirmPending}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === "folder" && (
        <ConfirmDialog
          title={`Delete the folder “${confirm.name}”?`}
          description="The conversations in it are kept — they just won't be in a folder any more."
          confirmLabel="Delete folder"
          pending={confirmPending}
          onConfirm={() => void runConfirm()}
          onCancel={() => setConfirm(null)}
        />
      )}

      {forwarding && (
        <ForwardMessageModal
          conversations={conversations.filter((c) => c.id !== activeId)}
          pending={forwardPending}
          error={forwardError}
          onCancel={() => setForwarding(null)}
          onForward={(conversationId) => void handleForward(conversationId)}
        />
      )}

      {newFolderFor !== "closed" && <NewFolderModal pending={creatingFolder} onCancel={() => setNewFolderFor("closed")} onCreate={handleCreateFolder} />}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}
