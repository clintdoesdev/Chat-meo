"use client";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import { ArrowLeft, Play, Save, SendHorizontal, Terminal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  getPythonBotConfig,
  savePythonBotCode,
  setPythonBotEnabled,
  testPythonBotCode,
  type TestPythonBotResult,
} from "@/lib/actions/python-bot";
import type { PythonBotMessage } from "@/lib/python-bot/types";

type LoadStatus = "loading" | "ready" | "error";
type SaveStatus = "idle" | "saving" | "saved" | "error";

export function PythonBotEditor({ botId, botName, botSlug }: { botId: string; botName: string; botSlug: string }) {
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [sandboxConfigured, setSandboxConfigured] = useState(true);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [enablePending, setEnablePending] = useState(false);
  const [enableError, setEnableError] = useState<string | null>(null);

  const [testMessage, setTestMessage] = useState("");
  const [testTranscript, setTestTranscript] = useState<PythonBotMessage[]>([]);
  const [testState, setTestState] = useState<Record<string, unknown>>({});
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<TestPythonBotResult | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    getPythonBotConfig(botId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setLoadStatus("error");
        setLoadError(result.error);
        return;
      }
      setCode(result.code);
      setSavedCode(result.code);
      setEnabled(result.enabled);
      setSandboxConfigured(result.sandboxConfigured);
      setLastError(result.lastError);
      setLastRunAt(result.lastRunAt);
      setLoadStatus("ready");
    });
    return () => {
      cancelled = true;
    };
  }, [botId]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight });
  }, [testTranscript, testResult]);

  const dirty = code !== savedCode;

  async function handleSave() {
    setSaveStatus("saving");
    const result = await savePythonBotCode(botId, code);
    if (result.error) {
      setSaveStatus("error");
      return;
    }
    setSavedCode(code);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus((current) => (current === "saved" ? "idle" : current)), 2000);
  }

  async function handleToggleEnabled() {
    setEnablePending(true);
    setEnableError(null);
    const next = !enabled;
    const result = await setPythonBotEnabled(botId, next);
    if (result.error) {
      setEnableError(result.error);
    } else {
      setEnabled(next);
    }
    setEnablePending(false);
  }

  async function handleRunTest() {
    if (!testMessage.trim() || testRunning) return;
    const message = testMessage;
    setTestMessage("");
    setTestRunning(true);
    const result = await testPythonBotCode(botId, code, message, testTranscript, testState);
    setTestRunning(false);

    if ("error" in result) {
      setTestResult({ kind: "error", message: result.error, stdout: "", stderr: "" });
      return;
    }
    setTestResult(result);
    if (result.kind === "success") {
      setTestState(result.state);
      const assistantContent = result.replies.length > 0 ? result.replies.join("\n\n") : "(no reply)";
      setTestTranscript((prev) => [
        ...prev,
        { role: "user", content: message },
        { role: "assistant", content: assistantContent },
      ]);
    }
  }

  function handleResetTest() {
    setTestTranscript([]);
    setTestState({});
    setTestResult(null);
  }

  if (loadStatus === "loading") {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-muted">
        <Spinner size={24} />
      </div>
    );
  }

  if (loadStatus === "error") {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 className="text-[17px] font-semibold">Couldn&apos;t load Python Bot</h1>
        <p className="max-w-[40ch] text-[14px] text-muted">{loadError}</p>
        <Link href={`/app/studio/${botSlug}`} className="mt-2 text-[13.5px] font-medium text-accent-text hover:underline">
          Back to the flow
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100dvh-var(--shell-top)-var(--shell-bottom))] flex-col">
      <header className="flex flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-3 py-2 min-[900px]:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href={`/app/studio/${botSlug}`}
            aria-label="Back to the flow"
            title="Back to the flow"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-3 hover:text-text"
          >
            <ArrowLeft size={17} />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[14.5px] font-semibold leading-tight">{botName} · Python Bot</h1>
            <div className={`mt-0.5 text-[12px] leading-tight ${saveStatus === "error" ? "text-bad" : dirty ? "text-warn" : "text-faint"}`} aria-live="polite">
              {saveStatus === "saving" && "Saving…"}
              {saveStatus === "saved" && "Saved"}
              {saveStatus === "error" && "Couldn't save — try again"}
              {saveStatus === "idle" && (dirty ? "Unsaved changes" : "All changes saved")}
            </div>
          </div>
        </div>

        <div className="flex flex-shrink-0 flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[13px] font-medium" title={!sandboxConfigured ? "Not configured on this deployment (missing E2B_API_KEY)" : undefined}>
            <Switch
              label="Run this bot from the Python script instead of its flow"
              checked={enabled}
              disabled={enablePending || (!enabled && !sandboxConfigured)}
              onChange={() => void handleToggleEnabled()}
            />
            <span className={enabled ? "text-text" : "text-muted"}>{enabled ? "Python mode on" : "Python mode off"}</span>
          </label>
          <Button variant="primary" icon={<Save size={15} />} onClick={handleSave} disabled={!dirty} loading={saveStatus === "saving"}>
            Save
          </Button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 py-5 min-[900px]:px-8">
      {!sandboxConfigured && (
        <p className="mb-4 rounded-control border border-line bg-surface px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
          This deployment hasn&apos;t configured Python Bot execution yet (E2B_API_KEY isn&apos;t
          set), so it can&apos;t be turned on. You can still write and test code below once
          it&apos;s configured.
        </p>
      )}
      {enableError && (
        <p className="mb-4 rounded-control border border-bad/30 bg-bad-soft px-3.5 py-2.5 text-[13px] text-bad">{enableError}</p>
      )}
      {enabled && (
        <p className="mb-4 rounded-control border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-text">
          Every incoming message is now handed straight to this script —
          the Flow Studio graph is skipped entirely for this bot.
        </p>
      )}
      {lastError && (
        <p className="mb-4 rounded-control border border-bad/30 bg-bad-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-bad">
          Last live run failed{lastRunAt ? ` (${new Date(lastRunAt).toLocaleString()})` : ""}: {lastError}
        </p>
      )}

      <div className="mb-4 rounded-control border border-line bg-surface px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
        Runs once per incoming message, in an isolated sandbox. Read{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">chatmeo_input</code> (a dict with{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">message</code>,{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">history</code>, and{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">state</code>), then set{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">chatmeo_reply</code> (or{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">chatmeo_replies</code> for more than
        one message) before the script ends. Optionally set{" "}
        <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">chatmeo_state</code> (persisted and
        handed back next turn) or <code className="rounded-[5px] bg-surface-3 px-1 py-0.5 font-mono text-[12px] text-text">chatmeo_handoff = True</code>{" "}
        to escalate to a human instead of replying.
      </div>

      <div className="flex min-h-[480px] flex-1 flex-col gap-4 min-[1020px]:flex-row">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-3.5 py-2 font-mono text-[12px] text-muted">
            <Terminal size={13} />
            bot.py
          </div>
          <textarea
            value={code}
            onChange={(event) => setCode(event.target.value)}
            spellCheck={false}
            className="scroll-thin min-h-[320px] flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-text outline-none"
          />
        </div>

        <div className="flex min-h-[360px] min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card min-[1020px]:max-w-[420px]">
          <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3.5 py-2">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-muted">
              <Play size={12} />
              Test
            </div>
            <button
              type="button"
              onClick={handleResetTest}
              className="text-[12.5px] font-medium text-muted transition-colors hover:text-text"
            >
              Reset
            </button>
          </div>

          <div ref={transcriptRef} className="flex-1 overflow-y-auto p-3">
            {testTranscript.length === 0 && !testResult && (
              <p className="text-[12px] text-muted">Send a message below to try this script.</p>
            )}
            <div className="flex flex-col gap-2">
              {testTranscript.map((entry, index) => (
                <div
                  key={index}
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                    entry.role === "user"
                      ? "self-end bg-accent text-accent-ink"
                      : "self-start border border-line-strong bg-surface-2 text-text"
                  }`}
                >
                  {entry.content}
                </div>
              ))}
            </div>

            {testResult?.kind === "error" && (
              <div className="mt-2 rounded-xl border border-bad/30 bg-bad/10 px-3 py-2 text-[12px] text-bad">
                {testResult.message}
              </div>
            )}
            {testResult?.kind === "success" && testResult.handoff && (
              <div className="mt-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2 text-[11.5px] text-text">
                This turn set chatmeo_handoff — a real conversation would be handed off to a human here.
              </div>
            )}
            {testResult && (testResult.stdout || testResult.stderr) && (
              <details className="mt-2 rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-[11px] text-muted">
                <summary className="cursor-pointer select-none font-semibold">stdout / stderr</summary>
                {testResult.stdout && (
                  <pre className="mt-1 whitespace-pre-wrap break-words text-[11px]">{testResult.stdout}</pre>
                )}
                {testResult.stderr && (
                  <pre className="mt-1 whitespace-pre-wrap break-words text-[11px] text-bad">{testResult.stderr}</pre>
                )}
              </details>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleRunTest();
            }}
            className="flex items-center gap-2 border-t border-line p-3"
          >
            <input
              value={testMessage}
              onChange={(event) => setTestMessage(event.target.value)}
              placeholder="Type a message…"
              disabled={testRunning}
              className="h-9 min-w-0 flex-1 rounded-full border border-line-strong bg-surface-2 px-4 text-[16px] text-text outline-none placeholder:text-faint focus:border-accent disabled:opacity-50 min-[640px]:text-[13.5px]"
            />
            <button
              type="submit"
              disabled={testRunning || !testMessage.trim()}
              aria-label="Send test message"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink disabled:opacity-50"
            >
              {testRunning ? <Spinner size={16} /> : <SendHorizontal size={15} />}
            </button>
          </form>
        </div>
      </div>
      </div>
    </div>
  );
}
