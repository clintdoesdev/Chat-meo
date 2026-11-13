"use client";

import { Paperclip, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { SavedNote, SettingsRow, SettingsSection } from "@/components/app/settings/settings-section";
import { Button, buttonClass } from "@/components/ui/button";
import { FieldError, Textarea } from "@/components/ui/field";
import { submitFeedback } from "@/lib/actions/feedback";

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Ctrl/⌘", "Z"], action: "Undo in the Studio" },
  { keys: ["Ctrl/⌘", "Shift", "Z"], action: "Redo in the Studio" },
  { keys: ["Ctrl/⌘", "S"], action: "Save the flow (when autosave is off)" },
  { keys: ["Delete"], action: "Remove the selected node or connection" },
  { keys: ["Enter"], action: "Send a message · Shift + Enter for a new line" },
  { keys: ["Esc"], action: "Close the open conversation, menu or dialog" },
];

export function HelpSettings() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    setSent(false);
    startTransition(async () => {
      const result = await submitFeedback(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSent(true);
      formRef.current?.reset();
      setFileName(null);
      setMessage("");
    });
  }

  return (
    <>
      <form ref={formRef} action={handleSubmit}>
        <SettingsSection
          title="Send feedback"
          description="Tell us what's broken, confusing or missing. It goes straight to the team, with your account email so we can reply."
          footer={
            <>
              <SavedNote show={sent}>Thanks — we got it.</SavedNote>
              <Button type="submit" variant="primary" loading={pending} disabled={!message.trim()}>
                Send feedback
              </Button>
            </>
          }
        >
          <Textarea
            name="message"
            required
            rows={5}
            maxLength={4000}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setSent(false);
            }}
            placeholder="What's on your mind?"
            aria-label="Your feedback"
          />
          <div className="mt-2.5 flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              name="screenshot"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
            />
            <Button size="sm" variant="ghost" icon={<Paperclip size={14} />} onClick={() => fileRef.current?.click()}>
              {fileName ? "Change screenshot" : "Attach a screenshot"}
            </Button>
            {fileName && (
              <span className="flex min-w-0 items-center gap-1 text-[12.5px] text-muted">
                <span className="truncate">{fileName}</span>
                <button
                  type="button"
                  aria-label="Remove screenshot"
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full hover:bg-surface-3 hover:text-text"
                  onClick={() => {
                    if (fileRef.current) fileRef.current.value = "";
                    setFileName(null);
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
          </div>
          <FieldError>{error}</FieldError>
        </SettingsSection>
      </form>

      <SettingsSection title="Keyboard shortcuts">
        <ul className="divide-y divide-line">
          {SHORTCUTS.map((shortcut) => (
            <li key={shortcut.action} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
              <span className="text-[13.5px]">{shortcut.action}</span>
              <span className="flex items-center gap-1">
                {shortcut.keys.map((key) => (
                  <kbd key={key} className="rounded-[6px] border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[11.5px] text-muted">
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </SettingsSection>

      <SettingsSection title="About">
        <div className="divide-y divide-line">
          <SettingsRow title="Privacy policy" description="What Chatmeo stores and how it's used.">
            <Link href="/privacy" className={buttonClass({ size: "sm" })}>
              Read
            </Link>
          </SettingsRow>
        </div>
      </SettingsSection>
    </>
  );
}
