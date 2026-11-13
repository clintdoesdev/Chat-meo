"use client";

import { ChevronDown, RotateCcw, SendHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatMessage } from "@/components/format-message";
import { MeoMark } from "@/components/meo-mark";
import type { EngineState } from "@/engine/types";
import type { FlowGraph } from "@/lib/flow-types";

type ChatMessage = {
  id: string;
  role: "user" | "bot";
  content: string;
  // A Reply node's attached image (see ReplyNode.data.imageDataUri in src/lib/flow-types.ts) —
  // `content` is then the image's `data:` URI, and `caption` (if any) shows beneath it. Omitted
  // means plain text, same as Message.contentType's default and widget-chat.tsx's own handling.
  contentType?: "TEXT" | "IMAGE";
  caption?: string;
};

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function postTestTurn(body: {
  graph: FlowGraph;
  state?: EngineState;
  message?: string;
  sessionId: string;
  flowId?: string;
  priorHistory?: { role: "user" | "assistant"; content: string }[];
}): Promise<{
  replies: { content: string; contentType?: "TEXT" | "IMAGE"; caption?: string }[];
  state: EngineState;
} | null> {
  const res = await fetch("/api/chat/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return res.json();
}

export function TestDrawer({
  open,
  onClose,
  graph,
  flowId,
}: {
  open: boolean;
  onClose: () => void;
  graph: FlowGraph;
  flowId?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [engineState, setEngineState] = useState<EngineState | null>(null);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [debugOpen, setDebugOpen] = useState(false);
  const [sessionId, setSessionId] = useState(() => newId());
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function sendTurn(userMessage: string | undefined) {
    setSending(true);
    // Read before appending this turn's own message below, same reasoning as runChatTurn's
    // priorMessages fetch — the Test drawer has no Message table to reload from (see
    // runTestTurn's priorHistory doc comment), so this client-side transcript is the only
    // memory an AI node has of anything before the current turn.
    const priorHistory = messages.map((message) => ({
      role: (message.role === "user" ? "user" : "assistant") as "user" | "assistant",
      content: message.content,
    }));
    if (userMessage) {
      setMessages((prev) => [...prev, { id: newId(), role: "user", content: userMessage }]);
    }
    const result = await postTestTurn({
      graph: graphRef.current,
      state: engineState ?? undefined,
      message: userMessage,
      sessionId,
      flowId,
      priorHistory,
    });
    setSending(false);

    if (!result) {
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: "bot", content: "Something went wrong running this flow. Try again." },
      ]);
      return;
    }

    setEngineState(result.state);
    if (result.state.lastError) setDebugOpen(true);
    if (result.replies.length > 0) {
      setMessages((prev) => [
        ...prev,
        ...result.replies.map((reply) => ({
          id: newId(),
          role: "bot" as const,
          content: reply.content,
          contentType: reply.contentType,
          caption: reply.caption,
        })),
      ]);
    } else if (result.state.status === "ENDED" && messages.length === 0 && !userMessage) {
      setMessages([
        { id: newId(), role: "bot", content: "This flow doesn't produce any replies yet — add nodes after Start to test it." },
      ]);
    }
  }

  useEffect(() => {
    if (open && messages.length === 0 && !engineState && !sending) {
      void sendTurn(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId]);

  function handleRestart() {
    setMessages([]);
    setEngineState(null);
    setInput("");
    setSessionId(newId());
  }

  function handleSend() {
    const trimmed = input.trim();
    if (!trimmed || sending || ended) return;
    setInput("");
    void sendTurn(trimmed);
  }

  const ended = engineState?.status === "ENDED" || engineState?.status === "HANDOFF";

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-[75] bg-overlay transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Test bot"
        className={`fixed inset-y-0 right-0 z-[80] flex w-full max-w-[380px] flex-col border-l border-line bg-surface pb-[env(safe-area-inset-bottom)] ${
          open
            ? "visible translate-x-0 shadow-pop [transition:transform_.3s_ease-out]"
            : "invisible translate-x-full [transition:transform_.3s_ease-out,visibility_0s_.3s]"
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft">
              <MeoMark size={16} />
            </span>
            <div>
              <h3 className="text-[13.5px] font-semibold leading-tight">Test your flow</h3>
              <p className="text-[11.5px] leading-tight text-faint">Runs the canvas as it is now</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Restart the conversation"
              title="Restart"
              className="flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-3 hover:text-text"
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-3 hover:text-text"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-5">
          <div className="flex flex-col gap-3.5">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex items-end gap-2 ${message.role === "user" ? "flex-row-reverse" : ""}`}
              >
                {message.role === "bot" && (
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-surface-2">
                    <MeoMark size={14} />
                  </span>
                )}
                <div
                  className={`max-w-[76%] overflow-hidden rounded-card text-[13px] leading-relaxed ${
                    message.role === "user"
                      ? "rounded-br-md bg-accent text-accent-ink"
                      : "rounded-bl-md bg-surface-2 text-text"
                  } ${message.contentType === "IMAGE" ? "" : "whitespace-pre-wrap break-words px-3.5 py-2.5"}`}
                >
                  {message.contentType === "IMAGE" ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, next/image can't optimize it */}
                      <img src={message.content} alt={message.caption ?? "Photo"} className="block max-h-72 w-full object-cover" />
                      {message.caption && (
                        <p className="whitespace-pre-wrap break-words px-3.5 py-2.5">{message.caption}</p>
                      )}
                    </>
                  ) : (
                    formatMessage(message.content, "underline decoration-1 underline-offset-2 opacity-90 hover:opacity-100")
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex items-end gap-2">
                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-surface-2">
                  <MeoMark size={14} />
                </span>
                <div className="flex items-center gap-1 rounded-card rounded-bl-md bg-surface-2 px-3.5 py-3">
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted" />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-line">
          <button
            type="button"
            onClick={() => setDebugOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-[12.5px] font-medium text-muted transition hover:text-text"
          >
            <span>Debug</span>
            <ChevronDown size={14} className={`transition-transform ${debugOpen ? "rotate-180" : ""}`} />
          </button>
          {debugOpen && (
            <div className="mx-4 mb-3 space-y-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 py-2.5 text-[12.5px]">
              <p className="flex justify-between gap-3 truncate">
                <span className="text-muted">Node</span>
                <span className="truncate text-text/80">{engineState?.currentNodeId ?? "—"}</span>
              </p>
              <p className="flex justify-between gap-3 truncate">
                <span className="text-muted">Status</span>
                <span className="text-text/80">{engineState?.status ?? "—"}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span className="flex-shrink-0 text-muted">Variables</span>
                <span className="break-words text-right text-text/80">
                  {engineState && Object.keys(engineState.variables).length > 0
                    ? JSON.stringify(engineState.variables)
                    : "{}"}
                </span>
              </p>
              {engineState?.lastError && (
                <p className="flex justify-between gap-3 border-t border-line-strong pt-1.5">
                  <span className="flex-shrink-0 text-muted">Last error</span>
                  <span className="break-words text-right text-bad">{engineState.lastError}</span>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-line p-3.5">
          <div className="flex items-center gap-2 rounded-full border border-line-strong bg-surface-2 py-1.5 pl-4 pr-1.5 focus-within:border-accent">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleSend();
              }}
              disabled={sending || ended}
              placeholder={ended ? "Conversation ended — tap Restart" : "Type a message…"}
              className="w-full bg-transparent text-[16px] text-text placeholder:text-faint focus:outline-none disabled:opacity-60 min-[640px]:text-[13.5px]"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || ended || !input.trim()}
              aria-label="Send"
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition disabled:opacity-40"
            >
              <SendHorizontal size={15} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
