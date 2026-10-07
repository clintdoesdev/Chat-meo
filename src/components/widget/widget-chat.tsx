"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { ChatComposer } from "@/components/chat/chat-composer";
import { VoiceNote } from "@/components/chat/voice-note";
import { formatMessage } from "@/components/format-message";
import type { OutgoingAttachment } from "@/lib/chat/attachments";
import { isEmojiOnly } from "@/lib/emoji";
import { NotifyBell, NotifyStrip, useCustomerNotifications } from "@/components/widget/customer-notifications";

type Role = "user" | "bot" | "agent";

type ContentType = "TEXT" | "IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO";

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  // A Reply node's attached image (see ReplyNode.data.imageDataUri in src/lib/flow-types.ts) —
  // `content` is then the image's `data:` URI, and `caption` (if any) is shown beneath it.
  // Undefined/omitted means plain text, same as Message.contentType's default.
  contentType?: ContentType;
  caption?: string | null;
  /** Only for DOCUMENT/VIDEO — the original file name. */
  fileName?: string | null;
  /** When it was sent (ms) — the server's createdAt for loaded history, now for live messages. */
  at: number;
};

type ConversationStatus = "OPEN" | "RESOLVED" | "HANDOFF";

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

type HistoryMessage = {
  id: string;
  role: "USER" | "BOT" | "AGENT";
  content: string;
  contentType?: ContentType;
  caption?: string | null;
  fileName?: string | null;
  createdAt?: string;
};

type HistoryResponse = {
  found: boolean;
  messages: HistoryMessage[];
  status: ConversationStatus | null;
};

type ChatReply = {
  content: string;
  contentType?: ContentType;
  caption?: string;
};

type ChatResponse = { replies: ChatReply[]; status: string };

/** How often an open, visible chat checks for a human's reply. Faster while a human has the
 * conversation, since that's exactly when a reply is expected and nobody else will answer. */
const POLL_MS = 8000;
const HANDOFF_POLL_MS = 3000;

const STRIP_DISMISS_KEY = "chatmeo_notify_strip_dismissed";

const ROLE_MAP: Record<HistoryMessage["role"], Role> = {
  USER: "user",
  BOT: "bot",
  AGENT: "agent",
};

function toChatMessage(
  role: Role,
  content: string,
  contentType?: ContentType,
  caption?: string | null,
  id: string = newId(),
  at: number = Date.now(),
): ChatMessage {
  return { id, role, content, contentType, caption, at };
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
  };
}

function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "Today" / "Yesterday" / "September 12, 2026" — the date pills between days. */
function dayLabel(at: number): string {
  const date = new Date(at);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (at >= startOfToday) return "Today";
  if (at >= startOfToday - 86_400_000) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

type LogItem = { kind: "day"; key: string; label: string } | { kind: "message"; message: ChatMessage; first: boolean };

/** Day pills plus "first of a run from this side" (which gets the bubble tail), WhatsApp-style. */
function buildLog(messages: ChatMessage[]): LogItem[] {
  const items: LogItem[] = [];
  let lastDay = "";
  let lastSide: "us" | "them" | null = null;
  for (const message of messages) {
    const day = new Date(message.at).toDateString();
    if (day !== lastDay) {
      items.push({
        kind: "day",
        key: `day-${message.id}`,
        label: dayLabel(message.at),
      });
      lastDay = day;
      lastSide = null;
    }
    const side = message.role === "user" ? "us" : "them";
    items.push({ kind: "message", message, first: side !== lastSide });
    lastSide = side;
  }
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

/**
 * The customer-facing chat UI, used by both public surfaces (see ChatPage): the iframe widget on
 * a seller's site (`mode: "embed"`) and the installable full-screen chat app (`mode: "app"`).
 *
 * Replies come two ways. The bot answers inline, in the response to the customer's own message
 * (streamed from /api/chat). A *human* — the seller replying from the Inbox — answers later, so
 * the chat polls /api/chat/history while it's on screen (immediately on a service-worker nudge
 * when a push arrives), and the app mode keeps a push subscription so the customer is notified
 * when the chat isn't open at all.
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
  mode: "embed" | "app";
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ConversationStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [resolvedVisitorId, setResolvedVisitorId] = useState<string | null>(null);
  const [stripDismissed, setStripDismissed] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const loadedOnce = useRef(false);
  const sendingRef = useRef(false);
  const syncingRef = useRef(false);

  const isApp = mode === "app";
  const handoff = status === "HANDOFF";
  const leadIn = useRef<ChatMessage[]>(
    welcomeMessage ? [toChatMessage("bot", welcomeMessage, undefined, null, "welcome")] : [],
  );

  /** Requests from the iframe tell the server which site embedded it (document.referrer is the
   * parent page — see resolveEmbedHostname in src/lib/chat/origin-check.ts). The app is a
   * top-level page on our own domain, where the referrer is just whatever link was tapped to get
   * here (Instagram, an email…), so it must not claim that as its embedding site. */
  const embedHostHeader = useCallback((): Record<string, string> => {
    if (isApp) return {};
    try {
      const hostname = document.referrer ? new URL(document.referrer).hostname : "";
      return hostname ? { "X-Embed-Host": hostname } : {};
    } catch {
      return {};
    }
  }, [isApp]);

  // Resolve (and remember) who this visitor is.
  useEffect(() => {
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
  }, [initialVisitorId, botPublicKey, isApp]);

  useEffect(() => {
    try {
      setStripDismissed(window.localStorage.getItem(STRIP_DISMISS_KEY) === "1");
    } catch {
      // Dismissal just won't be remembered.
    }
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);

  const fetchHistory = useCallback(async (): Promise<HistoryResponse | null> => {
    if (!resolvedVisitorId) return null;
    try {
      const res = await fetch(
        `/api/chat/history?botPublicKey=${encodeURIComponent(botPublicKey)}&visitorId=${encodeURIComponent(resolvedVisitorId)}`,
        { headers: embedHostHeader(), cache: "no-store" },
      );
      if (!res.ok) return null;
      return (await res.json()) as HistoryResponse;
    } catch {
      return null;
    }
  }, [botPublicKey, resolvedVisitorId, embedHostHeader]);

  /** Pulls the server's transcript and adopts it if anything changed — how a human's reply
   * shows up. Never runs mid-send, where the server is a step behind what's already on screen. */
  const syncFromServer = useCallback(async () => {
    if (sendingRef.current || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const data = await fetchHistory();
      if (!data?.found || sendingRef.current) return;
      const next = [...leadIn.current, ...data.messages.map(fromHistory)];
      setMessages((prev) => (sameTranscript(prev, next) ? prev : next));
      setStatus(data.status);
    } finally {
      syncingRef.current = false;
    }
  }, [fetchHistory]);

  const notifications = useCustomerNotifications({
    botPublicKey,
    visitorId: resolvedVisitorId,
    enabled: isApp,
    onServiceWorkerMessage: () => void syncFromServer(),
  });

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
        setReady(true);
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
    if (!ready) return;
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
  }, [ready, handoff, syncFromServer]);

  async function sendTurn(userMessage: string | undefined) {
    if (!resolvedVisitorId) return;
    sendingRef.current = true;
    setSending(true);
    if (userMessage) {
      setMessages((prev) => [...prev, toChatMessage("user", userMessage)]);
    }

    try {
      const res = await fetch("/api/chat?stream=1", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...embedHostHeader() },
        body: JSON.stringify({
          botPublicKey,
          visitorId: resolvedVisitorId,
          message: userMessage,
        }),
      });

      // Rejections (bot not found, origin not allowed, rate limited) are decided before the
      // route ever starts streaming, so they come back as plain JSON — only a 200 with an
      // event-stream body is the real SSE path.
      const isStream = res.headers.get("content-type")?.includes("text/event-stream");
      if (!isStream || !res.body) {
        const fallback: ChatResponse | null = await res.json().catch(() => null);
        if (fallback?.replies?.length) {
          setMessages((prev) => [
            ...prev,
            ...fallback.replies.map((r) => toChatMessage("bot", r.content, r.contentType, r.caption)),
          ]);
          setStatus(statusFromTurn(fallback.status));
        } else {
          setMessages((prev) => [
            ...prev,
            toChatMessage("bot", "Sorry, something went wrong. Please try again in a moment."),
          ]);
        }
        return;
      }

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
            setMessages((prev) => [
              ...prev,
              ...replies.map((r) => toChatMessage("bot", r.content, r.contentType, r.caption)),
            ]);
            setStatus(statusFromTurn(payload.status));
            finished = true;
          } else if (payload.type === "error") {
            setMessages((prev) => [...prev, toChatMessage("bot", payload.error || "Something went wrong.")]);
            finished = true;
          }
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        toChatMessage("bot", "Sorry, something went wrong. Please try again in a moment."),
      ]);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function handleSend() {
    const trimmed = input.trim();
    if (!trimmed || sending || !ready) return;
    setInput("");
    void sendTurn(trimmed);
  }

  /** A photo/video/document/voice note: shown right away, then stored for the business (the bot
   * only reads text — see storeVisitorAttachment on the server). */
  async function sendAttachment(attachment: OutgoingAttachment, caption: string) {
    if (!resolvedVisitorId || !ready) return;
    const optimistic: ChatMessage = {
      ...toChatMessage("user", attachment.dataUri, attachment.kind, caption || null),
      fileName: attachment.fileName ?? null,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");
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
        }),
      });
      const data: ChatResponse | null = await res.json().catch(() => null);
      if (!res.ok) throw new Error();
      if (data?.status) setStatus(statusFromTurn(data.status));
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimistic.id),
        toChatMessage("bot", "Sorry, that file couldn't be sent. Please try again."),
      ]);
    } finally {
      sendingRef.current = false;
      setSending(false);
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

  const appLink = resolvedVisitorId
    ? `/c/${encodeURIComponent(botPublicKey)}?v=${encodeURIComponent(resolvedVisitorId)}`
    : `/c/${encodeURIComponent(botPublicKey)}`;

  return (
    <>
      {isApp && (
        <NotifyBell
          state={notifications.state}
          busy={notifications.busy}
          onTurnOn={() => void notifications.turnOn()}
          onTurnOff={() => void notifications.turnOff()}
        />
      )}

      {isApp ? (
        <NotifyStrip
          state={notifications.state}
          error={notifications.error}
          busy={notifications.busy}
          urgent={handoff}
          canInstall={notifications.canInstall}
          onTurnOn={() => void notifications.turnOn()}
          onInstall={() => void notifications.install()}
          dismissed={stripDismissed}
          onDismiss={dismissStrip}
        />
      ) : (
        handoff && (
          // Browsers don't allow notifications inside an embedded iframe, so the widget hands the
          // customer over to the app — same conversation (the visitor id rides along in ?v=).
          <div className="cm-strip is-urgent" role="status">
            <span className="cm-strip-text">Don&apos;t want to wait here? Get notified when we reply.</span>
            <a className="cm-strip-btn" href={appLink} target="_blank" rel="noopener">
              Get notified
            </a>
          </div>
        )
      )}

      <div ref={listRef} className="cm-log" aria-live="polite">
        {buildLog(messages).map((item) =>
          item.kind === "day" ? (
            <div key={item.key} className="cm-day">
              {item.label}
            </div>
          ) : (
            <MessageBubble key={item.message.id} message={item.message} first={item.first} botName={botName} />
          ),
        )}
        {sending && (
          <div className="cm-row cm-first">
            <div className="cm-bubble-wrap">
              <span className="cm-tail cm-tail-in" aria-hidden="true" />
              <div className="cm-bubble cm-bot cm-typing" aria-label={`${botName} is typing`}>
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}
        {handoff && !sending && (
          <div className="cm-system-note">You&apos;re chatting with our team now — we&apos;ll reply right here.</div>
        )}
      </div>

      <ChatComposer
        value={input}
        onChange={setInput}
        onSendText={handleSend}
        onSendAttachment={sendAttachment}
        disabled={!ready}
        busy={sending}
      />
    </>
  );
}

function MessageBubble({ message, first, botName }: { message: ChatMessage; first: boolean; botName: string }) {
  const mine = message.role === "user";
  const media = message.contentType === "IMAGE" || message.contentType === "VIDEO";
  const caption = message.caption ? (
    <div className="cm-caption">
      {formatMessage(message.caption, "cm-link")}
      <span className="cm-meta-spacer" aria-hidden="true" />
    </div>
  ) : null;

  let body: React.ReactNode;
  if (message.contentType === "IMAGE") {
    body = (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, next/image can't optimize it */}
        <img src={message.content} alt={message.caption ?? "Photo"} className="cm-image" />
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
            <FileText size={22} />
          </span>
          <span className="cm-doc-name">{message.fileName ?? "Document"}</span>
        </a>
        {caption ?? <span className="cm-meta-spacer cm-meta-line" aria-hidden="true" />}
      </>
    );
  } else {
    body = (
      <span className={isEmojiOnly(message.content) ? "cm-jumbo" : undefined}>
        {formatMessage(message.content, "cm-link")}
        <span className="cm-meta-spacer" aria-hidden="true" />
      </span>
    );
  }

  return (
    <div className={`cm-row${mine ? " cm-user" : ""}${first ? " cm-first" : ""}`}>
      <div className="cm-bubble-wrap">
        {first && <span className={`cm-tail ${mine ? "cm-tail-out" : "cm-tail-in"}`} aria-hidden="true" />}
        <div className={`cm-bubble ${mine ? "cm-user" : "cm-bot"}${media ? " cm-bubble-image" : ""}`}>
          {message.role === "agent" && <span className="cm-sender">{botName} team</span>}
          {body}
          <span className="cm-meta">{clockTime(message.at)}</span>
        </div>
      </div>
    </div>
  );
}
