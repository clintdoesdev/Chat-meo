"use client";

import { Check, CheckCheck, Copy, CornerUpLeft, CornerUpRight, Download, FileText, SmilePlus, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { clockTime, extractFirstUrl, quotePreviewLabel, quotePreviewText, type DetailMessage } from "@/components/app/inbox/helpers";
import { VoiceNote } from "@/components/chat/voice-note";
import { Emoji } from "@/components/emoji";
import { formatMessage } from "@/components/format-message";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/spinner";
import { getLinkPreview, type LinkPreviewData } from "@/lib/actions/link-preview";
import { isEmojiOnly } from "@/lib/emoji";

// A familiar quick-reaction set, so the options look native rather than invented.
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// How far a touch-swipe on a message has to travel before releasing it counts as "reply to
// this" rather than snapping back, and how far the bubble can be dragged at most.
const SWIPE_REPLY_THRESHOLD_PX = 44;
const SWIPE_MAX_PX = 64;

const BUBBLE: Record<DetailMessage["role"], string> = {
  // The customer.
  USER: "bg-surface-2 text-text ring-1 ring-inset ring-line",
  // You, typing from the Inbox.
  AGENT: "bg-accent text-accent-ink",
  // The bot, speaking for the business — same side as you, in a softer tint.
  BOT: "bg-accent-soft text-text",
};

/**
 * One message in the thread: its bubble, a row of actions (reply, react, star, copy, forward,
 * delete) that appears on hover — or on tap, on a touch screen — and swipe-right-to-reply on
 * touch. `isMine` covers both AGENT and BOT: from the seller's side of the Inbox, the bot speaks
 * for the business just as a typed reply does, so both sit opposite the customer.
 */
export function MessageRow({
  message,
  firstInRun,
  lastInRun,
  seenByCustomer,
  visitorId,
  starring,
  deleting,
  reacting,
  highlighted,
  registerRef,
  onReply,
  onStar,
  onCopy,
  onReact,
  onForward,
  onDeleteRequest,
  onJumpToQuote,
}: {
  message: DetailMessage;
  firstInRun: boolean;
  lastInRun: boolean;
  /** The customer has had the chat open since this was sent. */
  seenByCustomer: boolean;
  visitorId: string;
  starring: boolean;
  deleting: boolean;
  reacting: boolean;
  highlighted: boolean;
  registerRef: (el: HTMLDivElement | null) => void;
  onReply: () => void;
  onStar: () => void;
  onCopy: () => void;
  onReact: (emoji: string) => void;
  onForward: () => void;
  onDeleteRequest: () => void;
  onJumpToQuote?: () => void;
}) {
  const isMine = message.role !== "USER";
  const pending = message.id.startsWith("optimistic-");
  const canCopy = message.contentType === "TEXT" || Boolean(message.caption);
  const linkPreviewUrl = message.contentType === "TEXT" ? extractFirstUrl(message.content) : null;
  const jumbo = message.contentType === "TEXT" && !message.replyTo && !message.forwarded && isEmojiOnly(message.content);

  const [active, setActive] = useState(false);
  const [picking, setPicking] = useState(false);
  const [swipeDx, setSwipeDx] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);

  // Tapping anywhere else puts the action row away again.
  useEffect(() => {
    if (!active) return;
    function onPointerDown(event: PointerEvent) {
      if (!rowRef.current?.contains(event.target as Node)) {
        setActive(false);
        setPicking(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [active]);

  function act(action: () => void) {
    action();
    setActive(false);
    setPicking(false);
  }

  const toolButton = "flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface-3 hover:text-text disabled:opacity-50";

  return (
    <div
      ref={(el) => {
        rowRef.current = el;
        registerRef(el);
      }}
      data-message-id={message.id}
      className={cn("group/msg flex", isMine && "justify-end", firstInRun ? "mt-3.5" : "mt-0.5", message.agentReaction && !lastInRun && !message.starred && "mb-3")}
    >
      <div className={cn("relative flex min-w-0 max-w-[82%] flex-col min-[640px]:max-w-[70%]", isMine ? "items-end" : "items-start")}>
        {swipeDx > 0 && (
          <span
            className="absolute -left-9 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-surface-3 text-accent-text"
            style={{ opacity: Math.min(1, swipeDx / SWIPE_REPLY_THRESHOLD_PX) }}
            aria-hidden="true"
          >
            <CornerUpLeft size={14} />
          </span>
        )}

        <div
          className="relative max-w-full"
          onPointerDown={(event) => {
            if (event.pointerType === "touch") swipeStartRef.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const start = swipeStartRef.current;
            if (!start || event.pointerType !== "touch") return;
            const dx = event.clientX - start.x;
            if (Math.abs(event.clientY - start.y) > Math.abs(dx)) return;
            setSwipeDx(Math.max(0, Math.min(SWIPE_MAX_PX, dx)));
          }}
          onPointerUp={() => {
            if (swipeStartRef.current && swipeDx >= SWIPE_REPLY_THRESHOLD_PX) onReply();
            swipeStartRef.current = null;
            setSwipeDx(0);
          }}
          onPointerCancel={() => {
            swipeStartRef.current = null;
            setSwipeDx(0);
          }}
          style={{ transform: swipeDx ? `translateX(${swipeDx}px)` : undefined, transition: swipeDx ? "none" : "transform 150ms ease-out", touchAction: "pan-y" }}
        >
          <div
            onClick={(event) => {
              // Links, media controls and the quote keep their own click; a tap on the bubble
              // itself toggles the action row (the only way to reach it on a touch screen).
              if ((event.target as HTMLElement).closest("a, button, video, audio, [role=slider]")) return;
              setActive((value) => !value);
              setPicking(false);
            }}
            title={new Date(message.createdAt).toLocaleString()}
            className={cn(
              "relative max-w-full overflow-hidden rounded-[18px] text-[14.5px] leading-[1.45]",
              jumbo ? "bg-transparent" : BUBBLE[message.role],
              !firstInRun && (isMine ? "rounded-tr-md" : "rounded-tl-md"),
              !lastInRun && (isMine ? "rounded-br-md" : "rounded-bl-md"),
              highlighted && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
              pending && "opacity-70",
            )}
          >
            {message.forwarded && (
              <p className="flex items-center gap-1 px-3.5 pt-2 text-[12px] italic opacity-70">
                <CornerUpRight size={12} />
                Forwarded
              </p>
            )}
            {message.replyTo && (
              <button
                type="button"
                onClick={onJumpToQuote}
                className="mx-1.5 mt-1.5 block w-[calc(100%-12px)] rounded-[12px] border-l-[3px] border-current bg-black/10 px-2.5 py-1.5 text-left text-[12.5px] transition hover:bg-black/15"
              >
                <span className="block font-semibold">{quotePreviewLabel(message.replyTo.role, visitorId)}</span>
                <span className="block truncate opacity-80">{quotePreviewText(message.replyTo)}</span>
              </button>
            )}

            {message.contentType === "IMAGE" ? (
              <div className="p-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, next/image can't optimize it */}
                <img src={message.content} alt={message.caption ?? "Photo"} className="block max-h-80 w-full rounded-[14px] object-cover" />
                {message.caption && <p className="whitespace-pre-wrap break-words px-2.5 pb-1 pt-1.5">{message.caption}</p>}
              </div>
            ) : message.contentType === "VIDEO" ? (
              <div className="p-1">
                <video src={message.content} controls className="block max-h-80 w-full rounded-[14px]" />
                {message.caption && <p className="whitespace-pre-wrap break-words px-2.5 pb-1 pt-1.5">{message.caption}</p>}
              </div>
            ) : message.contentType === "AUDIO" ? (
              <div className="px-3 py-2">
                <VoiceNote src={message.content} />
              </div>
            ) : message.contentType === "DOCUMENT" ? (
              <div className="p-1.5">
                <a
                  href={message.content}
                  download={message.fileName ?? "document"}
                  className="flex items-center gap-2.5 rounded-[12px] bg-black/10 px-2.5 py-2 transition hover:bg-black/15"
                >
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[9px] bg-black/10">
                    <FileText size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold">{message.fileName ?? "Document"}</span>
                    <span className="block text-[11.5px] opacity-70">Tap to download</span>
                  </span>
                  <Download size={15} className="flex-shrink-0 opacity-70" />
                </a>
                {message.caption && <p className="whitespace-pre-wrap break-words px-2 pb-0.5 pt-1.5">{message.caption}</p>}
              </div>
            ) : (
              <div className={cn("whitespace-pre-wrap break-words", jumbo ? "px-0.5 text-[40px] leading-[1.15]" : "px-3.5 py-2")}>
                {formatMessage(message.content, "underline decoration-1 underline-offset-2 hover:opacity-80")}
                {linkPreviewUrl && <MessageLinkPreview url={linkPreviewUrl} />}
              </div>
            )}
          </div>

          {message.agentReaction && (
            <span
              className={cn(
                "absolute -bottom-2.5 z-[1] flex items-center rounded-full border border-line-strong bg-surface px-1.5 py-0.5 shadow-card",
                isMine ? "left-2" : "right-2",
              )}
            >
              <Emoji emoji={message.agentReaction} size={15} />
            </span>
          )}

          {/* Actions: beside the bubble on hover (mouse), above it after a tap (touch). */}
          <div
            className={cn(
              "absolute z-10 items-center gap-0.5 rounded-control border border-line-strong bg-surface p-0.5 shadow-pop",
              "bottom-full mb-1 min-[640px]:bottom-auto min-[640px]:top-1/2 min-[640px]:mb-0 min-[640px]:-translate-y-1/2",
              isMine ? "right-0 min-[640px]:right-full min-[640px]:mr-2" : "left-0 min-[640px]:left-full min-[640px]:ml-2",
              active ? "flex" : "hidden [@media(hover:hover)]:group-hover/msg:flex",
              pending && "!hidden",
            )}
          >
            {picking ? (
              <>
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => act(() => onReact(emoji))}
                    aria-label={`React with ${emoji}`}
                    aria-pressed={message.agentReaction === emoji}
                    className={cn("flex h-7 w-7 items-center justify-center rounded-[7px] transition hover:bg-surface-3", message.agentReaction === emoji && "bg-accent-soft")}
                  >
                    <Emoji emoji={emoji} size={18} />
                  </button>
                ))}
                <button type="button" onClick={() => setPicking(false)} aria-label="Back" className={toolButton}>
                  <X size={14} />
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => act(onReply)} aria-label="Reply" title="Reply" className={toolButton}>
                  <CornerUpLeft size={14} />
                </button>
                <button type="button" onClick={() => setPicking(true)} disabled={reacting} aria-label="React" title="React" className={toolButton}>
                  {reacting ? <Spinner size={13} /> : <SmilePlus size={14} />}
                </button>
                <button type="button" onClick={() => act(onStar)} disabled={starring} aria-label={message.starred ? "Unstar" : "Star"} title={message.starred ? "Unstar" : "Star"} className={toolButton}>
                  {starring ? <Spinner size={13} /> : <Star size={14} className={message.starred ? "fill-current text-warn" : undefined} />}
                </button>
                {canCopy && (
                  <button type="button" onClick={() => act(onCopy)} aria-label="Copy" title="Copy text" className={toolButton}>
                    <Copy size={14} />
                  </button>
                )}
                <button type="button" onClick={() => act(onForward)} aria-label="Forward" title="Forward" className={toolButton}>
                  <CornerUpRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => act(onDeleteRequest)}
                  disabled={deleting}
                  aria-label="Delete message"
                  title="Delete"
                  className={cn(toolButton, "hover:bg-bad-soft hover:text-bad")}
                >
                  {deleting ? <Spinner size={13} /> : <Trash2 size={14} />}
                </button>
              </>
            )}
          </div>
        </div>

        {(lastInRun || message.starred) && (
          <span className={cn("flex items-center gap-1 px-1.5 text-[11px] leading-none text-faint", message.agentReaction ? "mt-3.5" : "mt-1.5")}>
            {message.starred && <Star size={10} className="fill-current text-warn" aria-label="Starred" />}
            {message.role === "BOT" && <span>Bot ·</span>}
            <span>{clockTime(message.createdAt)}</span>
            {isMine &&
              (pending ? (
                <span>· Sending…</span>
              ) : seenByCustomer ? (
                <CheckCheck size={13} className="text-accent-text" aria-label="Seen by the customer" />
              ) : (
                <Check size={13} aria-label="Sent" />
              ))}
          </span>
        )}
      </div>
    </div>
  );
}

// Fetches (once per url, via getLinkPreview's session-gated, SSRF-guarded server action) and
// renders an OpenGraph-style card for a link found in a text message. Renders nothing while
// loading or if no preview could be built — the plain text above it is then all there is.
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
      className="-mx-1.5 mb-0.5 mt-2 flex gap-2.5 overflow-hidden rounded-[12px] bg-black/10 no-underline transition hover:bg-black/15"
    >
      {preview.image && (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote URL, next/image can't optimize it
        <img src={preview.image} alt="" className="h-16 w-16 flex-shrink-0 object-cover" />
      )}
      <span className="min-w-0 flex-1 py-1.5 pr-2.5">
        <span className="block truncate text-[10.5px] uppercase tracking-wide opacity-60">{preview.siteName}</span>
        {preview.title && <span className="block truncate text-[12.5px] font-semibold">{preview.title}</span>}
        {preview.description && <span className="line-clamp-2 block text-[11.5px] opacity-75">{preview.description}</span>}
      </span>
    </a>
  );
}
