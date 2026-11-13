"use client";

import { ArrowDown, ChevronDown, Copy, CornerUpLeft, Download, FileText, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatComposer } from "@/components/chat/chat-composer";
import { VoiceNote } from "@/components/chat/voice-note";
import { EmojiText } from "@/components/emoji";
import { formatMessage } from "@/components/format-message";
import { NotifyBell, NotifyStrip, useCustomerNotifications } from "@/components/widget/customer-notifications";
import { NotificationGate } from "@/components/widget/notification-gate";
import { attachmentLabel, type OutgoingAttachment } from "@/lib/chat/attachments";
import { isEmojiOnly } from "@/lib/emoji";

type Role = "user" | "bot" | "agent";

type ContentType = "TEXT" | "IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO";

type Quote = { id: string; role: Role; contentType: ContentType; text: string | null };

/** Outgoing (customer) messages only: still in flight, delivered, or failed (tap to retry). */
type SendState = "sending" | "sent" | "failed";

type ChatMessage = {
  /** The server's message id once known (a temporary local one before that). */
  id: string;
  /** Stable React key — survives the id being swapped for the server's, so bubbles never
   * remount (and images never flicker) when a sync adopts real ids. */
  key: string;
  role: Role;
  /** Text, or a data: URI for media (see Message.content). */
  content: string;
  contentType?: ContentType;
  caption?: string | null;
  /** Only for DOCUMENT/VIDEO — the original file name. */
  fileName?: string | null;
  /** When it was sent (ms) — the server's createdAt for loaded history, now for live messages. */
  at: number;
  replyTo?: Quote | null;
  sendState?: SendState;
  /** What to resend when a failed message is tapped. */
  retry?: { text?: string; attachment?: OutgoingAttachment; replyToId?: string };
};

type ConversationStatus = "OPEN" | "RESOLVED" | "HANDOFF";

type HistoryMessage = {
  id: string;
  role: "USER" | "BOT" | "AGENT";
  content: string;
  contentType?: ContentType;
  caption?: string | null;
  fileName?: string | null;
  createdAt?: string;
  replyTo?: { id: string; role: "USER" | "BOT" | "AGENT"; contentType: ContentType; text: string | null } | null;
};

type HistoryResponse = {
  found: boolean;
  messages: HistoryMessage[];
  status: ConversationStatus | null;
  agentTyping?: boolean;
  sellerReadAt?: string | null;
  hasEmail?: boolean;
};

type ChatReply = { content: string; contentType?: ContentType; caption?: string };

type ChatResponse = { replies: ChatReply[]; status: string };

/** How often an open, visible chat checks for a human's reply. Faster while a human has the
 * conversation, since that's exactly when a reply (and "typing…") is expected. */
const POLL_MS = 8000;
const HANDOFF_POLL_MS = 3000;
/** Heartbeat for "the customer is typing" in the seller's Inbox. */
const TYPING_PING_MS = 3000;
/** Near enough to the bottom that new messages should scroll into view on their own. */
const NEAR_BOTTOM_PX = 120;

const STRIP_DISMISS_KEY = "chatmeo_notify_strip_dismissed";
const GATE_DONE_KEY = "chatmeo_gate_done";
const EMBED_PROMPT_KEY = "chatmeo_embed_prompt_seen";

const ROLE_MAP: Record<HistoryMessage["role"], Role> = { USER: "user", BOT: "bot", AGENT: "agent" };

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toChatMessage(
  role: Role,
  content: string,
  contentType?: ContentType,
  caption?: string | null,
  id: string = newId(),
  at: number = Date.now(),
): ChatMessage {
  return { id, key: id, role, content, contentType, caption, at };
}

function fromHistory(m: HistoryMessage): ChatMessage {
  return {
    ...toChatMessage(
      ROLE_MAP[m.role],
      m.content,
      m.contentType,
      m.caption,
      m.id,
      m.createdAt ? new Date(m.createdAt).getTime() : Date.now(),
    ),
    fileName: m.fileName ?? null,
    replyTo: m.replyTo ? { ...m.replyTo, role: ROLE_MAP[m.replyTo.role] } : null,
    sendState: m.role === "USER" ? "sent" : undefined,
  };
}

function quoteOf(message: ChatMessage): Quote {
  return {
    id: message.id,
    role: message.role,
    contentType: message.contentType ?? "TEXT",
    text: (message.contentType ?? "TEXT") === "TEXT" ? message.content.slice(0, 160) : (message.caption ?? message.fileName ?? null),
  };
}

function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "Today" / "Yesterday" / "September 12, 2026" — the date pills between days. */
function dayLabel(at: number): string {
  const date = new Date(at);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (at >= startOfToday) return "Today";
  if (at >= startOfToday - 86_400_000) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

type LogItem =
  | { kind: "day"; key: string; label: string }
  | { kind: "message"; message: ChatMessage; first: boolean; last: boolean };

/** Day labels, plus where each run of messages from one sender starts and ends — the first
 * bubble of a run gets the sender's name, the last one the time, and the corners in between are
 * squared off so the run reads as one block. */
function buildLog(messages: ChatMessage[]): LogItem[] {
  const items: LogItem[] = [];
  let lastDay = "";
  let lastRole: Role | null = null;
  let previous: Extract<LogItem, { kind: "message" }> | null = null;
  for (const message of messages) {
    const day = new Date(message.at).toDateString();
    if (day !== lastDay) {
      items.push({ kind: "day", key: `day-${message.id}`, label: dayLabel(message.at) });
      lastDay = day;
      lastRole = null;
    }
    const first = message.role !== lastRole;
    if (first && previous) previous.last = true;
    const item: Extract<LogItem, { kind: "message" }> = { kind: "message", message, first, last: false };
    items.push(item);
    previous = item;
    lastRole = message.role;
  }
  if (previous) previous.last = true;
  return items;
}

/** Two transcripts read the same to the customer — used so a poll that brings back nothing new
 * doesn't re-render (and re-key) every bubble. */
function sameTranscript(a: ChatMessage[], b: ChatMessage[]): boolean {
  return a.length === b.length && a.every((m, i) => m.role === b[i].role && m.content === b[i].content);
}

/** Which statuses the /api/chat turn response maps onto the conversation's own status. */
function statusFromTurn(status: string): ConversationStatus {
  if (status === "HANDOFF") return "HANDOFF";
  if (status === "ENDED") return "RESOLVED";
  return "OPEN";
}

/** A short two-note chime for a reply that arrives while the chat isn't in front of the
 * customer — generated, so there's no audio file to load. Silently does nothing where audio
 * can't play yet (before any tap on the page). */
function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const context = new AudioCtx();
    [880, 1320].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "sine";
      const start = context.currentTime + index * 0.12;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.25);
    });
    setTimeout(() => void context.close(), 800);
  } catch {
    // No audio available — the badge and notification still carry the news.
  }
}

/**
 * The customer-facing chat UI, used by every public surface (see ChatPage): the iframe widget on
 * a seller's site (`mode: "embed"`), the installable full-screen chat app (`mode: "app"`), and the
 * bot owner's own live preview in bot settings (`mode: "preview"` — nothing is stored).
 *
 * Replies come two ways. The bot answers inline, in the response to the customer's own message
 * (streamed from /api/chat). A *human* — the seller replying from the Inbox — answers later, so
 * the chat polls /api/chat/history while it's on screen (immediately on a service-worker nudge
 * when a push arrives), and the app keeps a push subscription (made unavoidable by the
 * NotificationGate) so the customer is reached when the chat isn't open at all.
 */
export function WidgetChat({
  botPublicKey,
  botName,
  visitorId: initialVisitorId,
  welcomeMessage,
  mode,
}: {
  botPublicKey: string;
  botName: string;
  /** Passed by the embed loader (widget.js), which persists its own per-host-page id in the
   * parent page's localStorage, or by the widget's "Get notified" link into the app. Direct visits
   * without one generate and remember their own, so two people opening the same shared link
   * don't land in the same conversation. */
  visitorId: string | null;
  welcomeMessage: string | null;
  mode: "embed" | "app" | "preview";
}) {
  const isApp = mode === "app";
  const isPreview = mode === "preview";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ConversationStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [resolvedVisitorId, setResolvedVisitorId] = useState<string | null>(null);
  const [stripDismissed, setStripDismissed] = useState(false);
  const [agentTyping, setAgentTyping] = useState(false);
  const [sellerReadAt, setSellerReadAt] = useState<number | null>(null);
  const [hasEmail, setHasEmail] = useState(false);
  const [gateDone, setGateDone] = useState(false);
  const [embedPrompt, setEmbedPrompt] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [menuFor, setMenuFor] = useState<ChatMessage | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const loadedOnce = useRef(false);
  const sendingRef = useRef(false);
  const syncingRef = useRef(false);
  const lastTypingPing = useRef(0);
  const atBottomRef = useRef(true);
  const baseTitle = useRef<string>("");
  const previewState = useRef<unknown>(null);

  const handoff = status === "HANDOFF";
  const leadIn = useRef<ChatMessage[]>(
    welcomeMessage ? [toChatMessage("bot", welcomeMessage, undefined, null, "welcome")] : [],
  );

  /** Requests from the iframe tell the server which site embedded it (document.referrer is the
   * parent page — see resolveEmbedHostname in src/lib/chat/origin-check.ts). The app is a
   * top-level page on our own domain, where the referrer is just whatever link was tapped to get
   * here (Instagram, an email…), so it must not claim that as its embedding site. */
  const embedHostHeader = useCallback((): Record<string, string> => {
    if (mode !== "embed") return {};
    try {
      const hostname = document.referrer ? new URL(document.referrer).hostname : "";
      return hostname ? { "X-Embed-Host": hostname } : {};
    } catch {
      return {};
    }
  }, [mode]);

  // Resolve (and remember) who this visitor is. The preview has no identity at all.
  useEffect(() => {
    if (isPreview) {
      setResolvedVisitorId("preview");
      return;
    }
    const storageKey = `chatmeo_visitor_${botPublicKey}`;
    let id = initialVisitorId;
    if (!id) {
      try {
        id = window.localStorage.getItem(storageKey);
      } catch {
        // Storage may be unavailable (private browsing, etc.) — fall through to an in-memory id.
      }
    }
    if (!id) id = newId();
    // The app always remembers the id — including one handed over from the widget via ?v= — so
    // reopening it (or the installed icon) lands back in the same conversation.
    if (isApp || !initialVisitorId) {
      try {
        window.localStorage.setItem(storageKey, id);
      } catch {
        // Nothing to persist to — the id still works for this page load.
      }
    }
    if (isApp) {
      // Keep the id in the address bar and the manifest link too: on iOS a home-screen app gets
      // storage separate from Safari's, so the URL is the only thing that carries it over.
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get("v") !== id) {
          url.searchParams.set("v", id);
          window.history.replaceState(null, "", url.toString());
        }
        const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
        if (manifest) {
          const manifestUrl = new URL(manifest.href);
          manifestUrl.searchParams.set("v", id);
          manifest.href = manifestUrl.toString();
        }
      } catch {
        // Cosmetic — the conversation still works without it.
      }
    }
    setResolvedVisitorId(id);
  }, [initialVisitorId, botPublicKey, isApp, isPreview]);

  useEffect(() => {
    baseTitle.current = document.title;
    try {
      setStripDismissed(window.localStorage.getItem(STRIP_DISMISS_KEY) === "1");
      setGateDone(window.localStorage.getItem(`${GATE_DONE_KEY}_${botPublicKey}`) === "1");
    } catch {
      // Not remembered — the gate just shows until notifications are on.
    }
  }, [botPublicKey]);

  // Scrolling: follow new messages when the customer is at the bottom; otherwise count them on
  // the jump-to-latest button instead of yanking the view away from what they're reading.
  const scrollToBottom = useCallback((smooth = true) => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setUnseen(0);
  }, []);

  useEffect(() => {
    if (atBottomRef.current) scrollToBottom();
  }, [messages, sending, agentTyping, scrollToBottom]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    atBottomRef.current = near;
    setAtBottom(near);
    if (near) setUnseen(0);
  }

  // Unread badge in the tab title while the chat is hidden; cleared on return.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && baseTitle.current) document.title = baseTitle.current;
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const fetchHistory = useCallback(async (): Promise<HistoryResponse | null> => {
    if (!resolvedVisitorId || isPreview) return null;
    try {
      const seen = document.visibilityState === "visible" ? "&seen=1" : "";
      const res = await fetch(
        `/api/chat/history?botPublicKey=${encodeURIComponent(botPublicKey)}&visitorId=${encodeURIComponent(resolvedVisitorId)}${seen}`,
        { headers: embedHostHeader(), cache: "no-store" },
      );
      if (!res.ok) return null;
      return (await res.json()) as HistoryResponse;
    } catch {
      return null;
    }
  }, [botPublicKey, resolvedVisitorId, embedHostHeader, isPreview]);

  const applyPresence = useCallback((data: HistoryResponse) => {
    setAgentTyping(Boolean(data.agentTyping));
    setSellerReadAt(data.sellerReadAt ? new Date(data.sellerReadAt).getTime() : null);
    setHasEmail(Boolean(data.hasEmail));
  }, []);

  /** Pulls the server's transcript and adopts it if anything changed — how a human's reply
   * shows up. Never runs mid-send, where the server is a step behind what's already on screen. */
  const syncFromServer = useCallback(async () => {
    if (sendingRef.current || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const data = await fetchHistory();
      if (!data?.found || sendingRef.current) return;
      applyPresence(data);
      const next = [...leadIn.current, ...data.messages.map(fromHistory)];
      setMessages((prev) => {
        if (sameTranscript(prev, next)) {
          // Same conversation on screen — just adopt the server's ids (so replies to messages the
          // bot sent inline point at real rows), keeping each bubble's key and send state.
          return prev.every((m, i) => m.id === next[i].id)
            ? prev
            : prev.map((m, i) => ({ ...m, id: next[i].id }));
        }
        // Keep any failed sends visible (with their retry) — they never reached the server.
        const failed = prev.filter((m) => m.sendState === "failed");
        const arrived = next.length - prev.filter((m) => m.sendState !== "failed").length;
        const incoming = arrived > 0 ? next.slice(-arrived).filter((m) => m.role !== "user").length : 0;
        if (incoming > 0) {
          if (!atBottomRef.current) setUnseen((count) => count + incoming);
          if (document.visibilityState !== "visible" || !document.hasFocus()) {
            playChime();
            navigator.vibrate?.(120);
            if (baseTitle.current) document.title = `(${incoming}) New message · ${baseTitle.current}`;
          }
        }
        // Keep existing bubbles' keys so only genuinely new messages mount.
        const keyed = next.map((m, i) =>
          prev[i] && prev[i].role === m.role && prev[i].content === m.content ? { ...m, key: prev[i].key } : m,
        );
        return [...keyed, ...failed];
      });
      setStatus(data.status);
    } finally {
      syncingRef.current = false;
    }
  }, [fetchHistory, applyPresence]);

  const notifications = useCustomerNotifications({
    botPublicKey,
    visitorId: isPreview ? null : resolvedVisitorId,
    enabled: isApp,
    onServiceWorkerMessage: () => void syncFromServer(),
  });

  // Gate is satisfied once notifications are on (remembered), or an email fallback is on file.
  useEffect(() => {
    if (notifications.state !== "on") return;
    setGateDone(true);
    try {
      window.localStorage.setItem(`${GATE_DONE_KEY}_${botPublicKey}`, "1");
    } catch {
      // Fine — the state check will satisfy it again next time.
    }
  }, [notifications.state, botPublicKey]);

  // Initial load: restore the conversation, or start a fresh one.
  useEffect(() => {
    if (!resolvedVisitorId || loadedOnce.current) return;
    loadedOnce.current = true;

    (async () => {
      const data = await fetchHistory();
      if (data?.found) {
        const firstAt = data.messages[0]?.createdAt ? new Date(data.messages[0].createdAt).getTime() : Date.now();
        leadIn.current = leadIn.current.map((m) => ({ ...m, at: firstAt }));
        setMessages([...leadIn.current, ...data.messages.map(fromHistory)]);
        setStatus(data.status);
        applyPresence(data);
        setReady(true);
        requestAnimationFrame(() => scrollToBottom(false));
        return;
      }
      setMessages(leadIn.current);
      setReady(true);
      await sendTurn(undefined);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedVisitorId]);

  // Live updates while the chat is on screen, plus an immediate check whenever it comes back
  // into view (switching back to the tab/app is exactly when someone expects to see a reply).
  useEffect(() => {
    if (!ready || isPreview) return;
    const interval = setInterval(
      () => {
        if (document.visibilityState === "visible") void syncFromServer();
      },
      handoff ? HANDOFF_POLL_MS : POLL_MS,
    );
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncFromServer();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [ready, handoff, syncFromServer, isPreview]);

  // The website widget can't hold notifications (browsers block them in embedded frames), so the
  // first time a human takes over it asks the customer to move to the app (same conversation).
  useEffect(() => {
    if (mode !== "embed" || !handoff || hasEmail) return;
    try {
      if (window.sessionStorage.getItem(EMBED_PROMPT_KEY) === "1") return;
      window.sessionStorage.setItem(EMBED_PROMPT_KEY, "1");
    } catch {
      // Show it anyway.
    }
    setEmbedPrompt(true);
  }, [mode, handoff, hasEmail]);

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 1800);
  }

  function markSent(id: string, state: SendState) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, sendState: state } : m)));
  }

  /** The bot owner's live preview: the saved flow runs for real, nothing is stored. */
  async function previewTurn(userMessage: string | undefined) {
    const history = messages
      .filter((m) => (m.contentType ?? "TEXT") === "TEXT" && m.id !== "welcome")
      .map((m) => ({ role: m.role === "user" ? ("user" as const) : ("assistant" as const), content: m.content }))
      .slice(-20);
    const res = await fetch("/api/chat/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ botPublicKey, message: userMessage, state: previewState.current, priorHistory: history }),
    });
    const data: { replies?: ChatReply[]; state?: unknown; status?: string; error?: string } | null = await res
      .json()
      .catch(() => null);
    if (!res.ok || !data?.replies) throw new Error(data?.error ?? "Preview failed.");
    previewState.current = data.state ?? null;
    return { replies: data.replies, status: data.status ?? "AWAITING_INPUT" };
  }

  async function sendTurn(userMessage: string | undefined, replyTo: ChatMessage | null = null, retryOf?: string) {
    if (!resolvedVisitorId) return;
    sendingRef.current = true;
    setSending(true);
    const outgoingId = retryOf ?? newId();
    if (userMessage) {
      atBottomRef.current = true;
      if (retryOf) {
        markSent(retryOf, "sending");
      } else {
        setMessages((prev) => [
          ...prev,
          {
            ...toChatMessage("user", userMessage, "TEXT", null, outgoingId),
            replyTo: replyTo ? quoteOf(replyTo) : null,
            sendState: "sending",
            retry: { text: userMessage, replyToId: replyTo?.id },
          },
        ]);
      }
    }

    try {
      if (isPreview) {
        const result = await previewTurn(userMessage);
        if (userMessage) markSent(outgoingId, "sent");
        setMessages((prev) => [...prev, ...result.replies.map((r) => toChatMessage("bot", r.content, r.contentType, r.caption))]);
        setStatus(statusFromTurn(result.status));
        return;
      }

      const res = await fetch("/api/chat?stream=1", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...embedHostHeader() },
        body: JSON.stringify({
          botPublicKey,
          visitorId: resolvedVisitorId,
          message: userMessage,
          replyToId: replyTo && !replyTo.id.startsWith("welcome") ? replyTo.id : undefined,
        }),
      });

      // Rejections (bot not found, origin not allowed, rate limited) are decided before the
      // route ever starts streaming, so they come back as plain JSON — only a 200 with an
      // event-stream body is the real SSE path.
      const isStream = res.headers.get("content-type")?.includes("text/event-stream");
      if (!isStream || !res.body) {
        const fallback: ChatResponse | null = await res.json().catch(() => null);
        if (res.status === 429 && fallback?.replies?.length) {
          if (userMessage) markSent(outgoingId, "failed");
          setMessages((prev) => [...prev, ...fallback.replies.map((r) => toChatMessage("bot", r.content))]);
          return;
        }
        throw new Error("Request failed");
      }

      if (userMessage) markSent(outgoingId, "sent");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const line = frame.trim();
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim());

          if (payload.type === "done") {
            const replies: ChatReply[] = payload.replies ?? [];
            setMessages((prev) => [...prev, ...replies.map((r) => toChatMessage("bot", r.content, r.contentType, r.caption))]);
            setStatus(statusFromTurn(payload.status));
            finished = true;
          } else if (payload.type === "error") {
            setMessages((prev) => [...prev, toChatMessage("bot", payload.error || "Something went wrong.")]);
            finished = true;
          }
        }
      }
    } catch {
      if (userMessage) {
        markSent(outgoingId, "failed");
      } else {
        setMessages((prev) => [...prev, toChatMessage("bot", "Sorry, something went wrong. Please try again in a moment.")]);
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
      // Pick up the server's ids for what was just sent and replied right away.
      if (!isPreview) setTimeout(() => void syncFromServer(), 300);
    }
  }

  function handleSend() {
    const trimmed = input.trim();
    if (!trimmed || sending || !ready) return;
    setInput("");
    const quoting = replyingTo;
    setReplyingTo(null);
    void sendTurn(trimmed, quoting);
  }

  /** A photo/video/document/voice note: shown right away, then stored for the business (the bot
   * only reads text — see storeVisitorAttachment on the server). The preview just shows it. */
  async function sendAttachment(attachment: OutgoingAttachment, caption: string, retryOf?: string, replyToId?: string) {
    if (!resolvedVisitorId || !ready) return;
    const quoting = retryOf ? null : replyingTo;
    const id = retryOf ?? newId();
    if (retryOf) {
      markSent(retryOf, "sending");
    } else {
      setMessages((prev) => [
        ...prev,
        {
          ...toChatMessage("user", attachment.dataUri, attachment.kind, caption || null, id),
          fileName: attachment.fileName ?? null,
          replyTo: quoting ? quoteOf(quoting) : null,
          sendState: "sending",
          retry: { attachment, text: caption, replyToId: quoting?.id },
        },
      ]);
      setInput("");
      setReplyingTo(null);
    }
    atBottomRef.current = true;

    if (isPreview) {
      markSent(id, "sent");
      setMessages((prev) => [
        ...prev,
        toChatMessage("bot", "(Preview: attachments aren't sent anywhere — in a real chat this goes straight to your Inbox.)"),
      ]);
      return;
    }

    sendingRef.current = true;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...embedHostHeader() },
        body: JSON.stringify({
          botPublicKey,
          visitorId: resolvedVisitorId,
          message: caption || undefined,
          attachment,
          replyToId: replyToId ?? quoting?.id,
        }),
      });
      const data: ChatResponse | null = await res.json().catch(() => null);
      if (!res.ok) throw new Error();
      markSent(id, "sent");
      if (data?.status) setStatus(statusFromTurn(data.status));
    } catch {
      markSent(id, "failed");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function retry(message: ChatMessage) {
    if (!message.retry || sending) return;
    if (message.retry.attachment) {
      void sendAttachment(message.retry.attachment, message.retry.text ?? "", message.id, message.retry.replyToId);
    } else if (message.retry.text) {
      const target = messages.find((m) => m.id === message.retry?.replyToId) ?? null;
      void sendTurn(message.retry.text, target, message.id);
    }
  }

  function handleInputChange(value: string) {
    setInput(value);
    if (isPreview || !resolvedVisitorId || !value.trim()) return;
    if (Date.now() - lastTypingPing.current < TYPING_PING_MS) return;
    lastTypingPing.current = Date.now();
    void fetch("/api/chat/typing", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...embedHostHeader() },
      body: JSON.stringify({ botPublicKey, visitorId: resolvedVisitorId }),
    }).catch(() => undefined);
  }

  async function saveEmail(email: string): Promise<string | null> {
    if (!resolvedVisitorId) return "Please try again in a moment.";
    try {
      const res = await fetch("/api/chat/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...embedHostHeader() },
        body: JSON.stringify({ botPublicKey, visitorId: resolvedVisitorId, email }),
      });
      if (!res.ok) {
        const data: { error?: string } | null = await res.json().catch(() => null);
        return data?.error ?? "Couldn't save that — please try again.";
      }
      setHasEmail(true);
      return null;
    } catch {
      return "Couldn't save that — check your connection and try again.";
    }
  }

  function dismissStrip() {
    setStripDismissed(true);
    try {
      window.localStorage.setItem(STRIP_DISMISS_KEY, "1");
    } catch {
      // Only hidden for this page load then.
    }
  }

  async function copyMessage(message: ChatMessage) {
    const text = (message.contentType ?? "TEXT") === "TEXT" ? message.content : (message.caption ?? "");
    if (!text) return;
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    showToast("Copied");
  }

  function restartPreview() {
    previewState.current = null;
    setStatus(null);
    setMessages(leadIn.current);
    void sendTurn(undefined);
  }

  const appLink = resolvedVisitorId
    ? `/c/${encodeURIComponent(botPublicKey)}?v=${encodeURIComponent(resolvedVisitorId)}`
    : `/c/${encodeURIComponent(botPublicKey)}`;

  // The app's notification gate: shown until notifications are on, or until there's an email to
  // reach the customer at when notifications are impossible on this device right now.
  const gateNeeded =
    isApp &&
    ready &&
    !gateDone &&
    !hasEmail &&
    notifications.state !== "loading" &&
    notifications.state !== "unavailable" &&
    notifications.state !== "on";

  const lastIncomingAt = messages.reduce((latest, m) => (m.role !== "user" ? Math.max(latest, m.at) : latest), 0);

  return (
    <>
      {isApp && (
        <NotifyBell
          state={notifications.state}
          busy={notifications.busy}
          onTurnOn={() => void notifications.turnOn()}
          onTest={() => {
            void notifications.sendTest();
            showToast("Test notification sent");
          }}
        />
      )}

      {isPreview ? (
        <div className="cm-strip cm-preview-strip" role="status">
          <span className="cm-strip-text">
            <b>Preview</b> — runs your published flow. Nothing here is saved or sent to your Inbox.
          </span>
          <button type="button" className="cm-strip-btn" onClick={restartPreview} disabled={sending}>
            Restart
          </button>
        </div>
      ) : isApp ? (
        <NotifyStrip
          state={notifications.state}
          error={notifications.error}
          busy={notifications.busy}
          urgent={handoff}
          canInstall={notifications.canInstall}
          onTurnOn={() => void notifications.turnOn()}
          onInstall={() => void notifications.install()}
          dismissed={stripDismissed || gateNeeded}
          onDismiss={dismissStrip}
        />
      ) : (
        handoff && (
          <div className="cm-strip is-urgent" role="status">
            <span className="cm-strip-text">Don&apos;t want to wait here? Get notified when we reply.</span>
            <a className="cm-strip-btn" href={appLink} target="_blank" rel="noopener">
              Get notified
            </a>
          </div>
        )
      )}

      <div ref={listRef} className="cm-log" aria-live="polite" onScroll={handleScroll}>
        {buildLog(messages).map((item) =>
          item.kind === "day" ? (
            <div key={item.key} className="cm-day">
              {item.label}
            </div>
          ) : (
            <MessageBubble
              key={item.message.key}
              message={item.message}
              first={item.first}
              last={item.last}
              botName={botName}
              read={
                item.message.role === "user" &&
                item.message.sendState === "sent" &&
                ((sellerReadAt !== null && item.message.at <= sellerReadAt) || lastIncomingAt > item.message.at)
              }
              onReply={() => setReplyingTo(item.message)}
              onMenu={() => setMenuFor(item.message)}
              onOpenImage={setLightbox}
              onRetry={() => retry(item.message)}
            />
          ),
        )}
        {(sending || agentTyping) && (
          <div className="cm-row cm-first cm-last">
            <div className="cm-bubble-wrap">
              {agentTyping && !sending && <span className="cm-sender">{botName} team</span>}
              <div className="cm-bubble cm-bot" aria-label={`${botName} is typing`}>
                <span className="cm-typing">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </div>
          </div>
        )}
        {handoff && !sending && !agentTyping && (
          <div className="cm-system-note">You&apos;re chatting with our team now — we&apos;ll reply right here.</div>
        )}
      </div>

      {!atBottom && (
        <button type="button" className="cm-fab" onClick={() => scrollToBottom()} aria-label="Jump to latest messages">
          {unseen > 0 && <span className="cm-fab-badge">{unseen > 99 ? "99+" : unseen}</span>}
          <ArrowDown size={20} />
        </button>
      )}

      <ChatComposer
        value={input}
        onChange={handleInputChange}
        onSendText={handleSend}
        onSendAttachment={(attachment, caption) => sendAttachment(attachment, caption)}
        disabled={!ready}
        busy={sending}
        above={
          replyingTo ? (
            <div className="cm-reply-preview">
              <div className="cm-quote">
                <span className="cm-quote-who">{quoteAuthor(replyingTo.role, botName)}</span>
                <span className="cm-quote-text">
                  <QuoteText quote={quoteOf(replyingTo)} />
                </span>
              </div>
              <button type="button" className="cm-reply-close" onClick={() => setReplyingTo(null)} aria-label="Cancel reply">
                <X size={18} />
              </button>
            </div>
          ) : null
        }
      />

      {menuFor && (
        <div className="cm-sheet-backdrop" onClick={() => setMenuFor(null)} role="presentation">
          <div className="cm-sheet" role="menu" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setReplyingTo(menuFor);
                setMenuFor(null);
              }}
            >
              <CornerUpLeft size={19} /> Reply
            </button>
            {((menuFor.contentType ?? "TEXT") === "TEXT" || menuFor.caption) && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void copyMessage(menuFor);
                  setMenuFor(null);
                }}
              >
                <Copy size={19} /> Copy
              </button>
            )}
            {menuFor.sendState === "failed" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  retry(menuFor);
                  setMenuFor(null);
                }}
              >
                <RotateCcw size={19} /> Try again
              </button>
            )}
            <button type="button" className="cm-sheet-cancel" onClick={() => setMenuFor(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {lightbox && (
        <div className="cm-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="Photo">
          <div className="cm-lightbox-bar" onClick={(event) => event.stopPropagation()}>
            <a href={lightbox} download="photo" aria-label="Download photo">
              <Download size={22} />
            </a>
            <button type="button" onClick={() => setLightbox(null)} aria-label="Close">
              <X size={24} />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URI */}
          <img src={lightbox} alt="" onClick={(event) => event.stopPropagation()} />
        </div>
      )}

      {gateNeeded && (
        <NotificationGate
          botName={botName}
          state={notifications.state}
          busy={notifications.busy}
          error={notifications.error}
          canInstall={notifications.canInstall}
          onTurnOn={() => void notifications.turnOn()}
          onInstall={() => void notifications.install()}
          onRecheck={notifications.recheck}
          onEmailSaved={() => setGateDone(true)}
          saveEmail={saveEmail}
        />
      )}

      {embedPrompt && (
        <div className="cm-gate" role="dialog" aria-modal="true">
          <div className="cm-gate-card">
            <h2>A person will reply soon</h2>
            <p>Get a notification the moment we answer — even after you leave this page.</p>
            <a
              className="cm-gate-primary"
              href={appLink}
              target="_blank"
              rel="noopener"
              onClick={() => setEmbedPrompt(false)}
            >
              Get notified
            </a>
            <EmbedEmailForm saveEmail={saveEmail} onSaved={() => setEmbedPrompt(false)} />
            <button type="button" className="cm-gate-link" onClick={() => setEmbedPrompt(false)}>
              I&apos;ll keep this page open
            </button>
          </div>
        </div>
      )}

      {toast && <div className="cm-toast">{toast}</div>}
    </>
  );
}

function EmbedEmailForm({ saveEmail, onSaved }: { saveEmail: (email: string) => Promise<string | null>; onSaved: () => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="cm-gate-email"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        const problem = await saveEmail(email);
        setSaving(false);
        if (problem) setError(problem);
        else onSaved();
      }}
    >
      <div className="cm-gate-email-row">
        <input type="email" required placeholder="Or your email" value={email} onChange={(event) => setEmail(event.target.value)} />
        <button type="submit" disabled={saving || !email.trim()}>
          {saving ? "…" : "Email me"}
        </button>
      </div>
      {error && <p className="cm-gate-error">{error}</p>}
    </form>
  );
}

function quoteAuthor(role: Role, botName: string): string {
  if (role === "user") return "You";
  if (role === "agent") return `${botName} team`;
  return botName;
}

function QuoteText({ quote }: { quote: Quote }) {
  if (quote.contentType === "TEXT") return <EmojiText text={quote.text ?? ""} />;
  const label = attachmentLabel(quote.contentType, quote.contentType === "DOCUMENT" ? quote.text : null);
  return <EmojiText text={quote.text && quote.contentType !== "DOCUMENT" ? `${label} · ${quote.text}` : label} />;
}

function Ticks({ state, read }: { state?: SendState; read: boolean }) {
  if (state === "sending") {
    return (
      <svg className="cm-ticks" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-label="Sending">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  return (
    <svg className={`cm-ticks${read ? " is-read" : ""}`} width={read ? 17 : 12} height="11" viewBox={read ? "0 0 17 11" : "0 0 12 11"} fill="none" aria-label={read ? "Read" : "Sent"}>
      <path d="M1 6l3.2 3.2L11 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {read && <path d="M6.5 9.2L13.5 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const LONG_PRESS_MS = 450;
const SWIPE_REPLY_PX = 64;

function MessageBubble({
  message,
  first,
  last,
  botName,
  read,
  onReply,
  onMenu,
  onOpenImage,
  onRetry,
}: {
  message: ChatMessage;
  /** First / last bubble of a run from the same sender — see buildLog. */
  first: boolean;
  last: boolean;
  botName: string;
  read: boolean;
  onReply: () => void;
  onMenu: () => void;
  onOpenImage: (src: string) => void;
  onRetry: () => void;
}) {
  const mine = message.role === "user";
  const media = message.contentType === "IMAGE" || message.contentType === "VIDEO";
  const [dx, setDx] = useState(0);
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> | null; swiping: boolean } | null>(null);
  const failed = message.sendState === "failed";

  // Swipe right to reply (touch), long-press for the menu (touch), right-click for the menu (mouse).
  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse") return;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      swiping: false,
      timer: setTimeout(() => {
        press.current = null;
        navigator.vibrate?.(15);
        onMenu();
      }, LONG_PRESS_MS),
    };
  }

  function onPointerMove(event: React.PointerEvent) {
    const p = press.current;
    if (!p) return;
    const moveX = event.clientX - p.x;
    const moveY = event.clientY - p.y;
    if (Math.abs(moveX) > 8 || Math.abs(moveY) > 8) {
      if (p.timer) clearTimeout(p.timer);
      p.timer = null;
    }
    if (!p.swiping && moveX > 12 && Math.abs(moveX) > Math.abs(moveY)) p.swiping = true;
    if (p.swiping) setDx(Math.max(0, Math.min(90, moveX)));
  }

  function onPointerUp() {
    const p = press.current;
    if (p?.timer) clearTimeout(p.timer);
    if (p?.swiping && dx >= SWIPE_REPLY_PX) {
      navigator.vibrate?.(10);
      onReply();
    }
    press.current = null;
    setDx(0);
  }

  const caption = message.caption ? <div className="cm-caption">{formatMessage(message.caption, "cm-link")}</div> : null;
  const jumbo = (message.contentType ?? "TEXT") === "TEXT" && !message.replyTo && isEmojiOnly(message.content);

  let body: React.ReactNode;
  if (message.contentType === "IMAGE") {
    body = (
      <>
        <button type="button" className="cm-image-btn" onClick={() => onOpenImage(message.content)} aria-label="Open photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, next/image can't optimize it */}
          <img src={message.content} alt={message.caption ?? "Photo"} className="cm-image" />
        </button>
        {caption}
      </>
    );
  } else if (message.contentType === "VIDEO") {
    body = (
      <>
        <video src={message.content} controls playsInline className="cm-image" />
        {caption}
      </>
    );
  } else if (message.contentType === "AUDIO") {
    body = <VoiceNote src={message.content} />;
  } else if (message.contentType === "DOCUMENT") {
    body = (
      <>
        <a className="cm-doc" href={message.content} download={message.fileName ?? "document"}>
          <span className="cm-doc-icon">
            <FileText size={20} />
          </span>
          <span className="cm-doc-name">{message.fileName ?? "Document"}</span>
        </a>
        {caption}
      </>
    );
  } else {
    body = <span className={jumbo ? "cm-jumbo" : undefined}>{formatMessage(message.content, "cm-link")}</span>;
  }

  return (
    <div className={`cm-row${mine ? " cm-user" : ""}${first ? " cm-first" : ""}${last ? " cm-last" : ""}`}>
      {dx > 0 && (
        <span className="cm-swipe-reply" style={{ opacity: Math.min(1, dx / SWIPE_REPLY_PX) }} aria-hidden="true">
          <CornerUpLeft size={16} />
        </span>
      )}
      <div
        className="cm-bubble-wrap"
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? "none" : "transform .18s ease-out" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu();
        }}
      >
        {first && message.role === "agent" && <span className="cm-sender">{botName} team</span>}
        <div
          className={`cm-bubble ${mine ? "cm-user" : "cm-bot"}${media ? " cm-bubble-image" : ""}${jumbo ? " cm-bubble-plain" : ""}${failed ? " is-failed" : ""}`}
          title={clockTime(message.at)}
        >
          {message.replyTo && (
            <div className="cm-quote cm-quote-in-bubble">
              <span className="cm-quote-who">{quoteAuthor(message.replyTo.role, botName)}</span>
              <span className="cm-quote-text">
                <QuoteText quote={message.replyTo} />
              </span>
            </div>
          )}
          {body}
        </div>
        <button type="button" className="cm-hover-menu" onClick={onMenu} aria-label="Message options">
          <ChevronDown size={15} />
        </button>
        {failed ? (
          <button type="button" className="cm-failed" onClick={onRetry}>
            <RotateCcw size={13} /> Not sent · tap to retry
          </button>
        ) : (
          last && (
            <span className="cm-meta">
              {clockTime(message.at)}
              {mine && <Ticks state={message.sendState} read={read} />}
            </span>
          )
        )}
      </div>
    </div>
  );
}
