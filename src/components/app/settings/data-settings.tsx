"use client";

import { Download, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { SettingsSection } from "@/components/app/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { deleteAccount } from "@/lib/actions/account";
import { exportConversationsAsText } from "@/lib/actions/inbox";

function downloadTextFile(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function DataSettings({
  email,
  hasPassword,
  counts,
}: {
  email: string;
  hasPassword: boolean;
  counts: { bots: number; conversations: number; messages: number };
}) {
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<{ text: string; tone: "ok" | "bad" } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function handleExport() {
    setExporting(true);
    setExportNote(null);
    const result = await exportConversationsAsText();
    setExporting(false);
    if (result.error || !result.text) {
      setExportNote({ text: result.error ?? "Nothing to export.", tone: "bad" });
      return;
    }
    downloadTextFile(`chatmeo-export-${new Date().toISOString().slice(0, 10)}.txt`, result.text);
    setExportNote({ text: "Export downloaded.", tone: "ok" });
  }

  return (
    <>
      <SettingsSection title="What's in your account">
        <dl className="grid gap-2 min-[480px]:grid-cols-3 min-[480px]:gap-3">
          {[
            { label: "Bots", value: counts.bots },
            { label: "Conversations", value: counts.conversations },
            { label: "Messages", value: counts.messages },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-baseline justify-between gap-3 rounded-control bg-surface-2 px-3.5 py-2.5 ring-1 ring-line min-[480px]:block min-[480px]:py-3"
            >
              <dt className="text-[12.5px] text-muted">{item.label}</dt>
              <dd className="text-[17px] font-semibold tabular-nums min-[480px]:mt-1 min-[480px]:text-[20px]">{item.value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </SettingsSection>

      <SettingsSection
        title="Export conversations"
        description="Download every conversation across all your bots as one plain-text file — the 500 most recent, with photos and files listed by name rather than included."
        footer={
          <>
            {exportNote && (
              <span role="status" className={`mr-auto text-[12.5px] font-medium ${exportNote.tone === "ok" ? "text-ok" : "text-bad"}`}>
                {exportNote.text}
              </span>
            )}
            <Button icon={<Download size={15} />} loading={exporting} disabled={counts.conversations === 0} onClick={() => void handleExport()}>
              Download export
            </Button>
          </>
        }
      />

      <SettingsSection
        tone="danger"
        title="Delete account"
        description="Permanently deletes your account, every bot and flow, and all conversations. Embedded widgets and chat links stop working immediately. This can't be undone."
        footer={
          <Button variant="danger" icon={<Trash2 size={15} />} onClick={() => setDeleteOpen(true)}>
            Delete account…
          </Button>
        }
      />

      {deleteOpen && <DeleteAccountModal email={email} hasPassword={hasPassword} counts={counts} onClose={() => setDeleteOpen(false)} />}
    </>
  );
}

function DeleteAccountModal({
  email,
  hasPassword,
  counts,
  onClose,
}: {
  email: string;
  hasPassword: boolean;
  counts: { bots: number; conversations: number };
  onClose: () => void;
}) {
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matches = confirmEmail.trim().toLowerCase() === email.toLowerCase();
  const ready = matches && (!hasPassword || password.length > 0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    // On success the action signs out and redirects, so it only ever returns here on failure.
    const result = await deleteAccount({ confirmEmail, password: hasPassword ? password : undefined });
    setPending(false);
    if (result?.error) setError(result.error);
  }

  return (
    <Modal
      role="alertdialog"
      title="Delete your account?"
      description={`This permanently deletes ${counts.bots.toLocaleString()} ${counts.bots === 1 ? "bot" : "bots"} and ${counts.conversations.toLocaleString()} ${counts.conversations === 1 ? "conversation" : "conversations"}. There is no way to get them back.`}
      onClose={onClose}
      busy={pending}
      footer={
        <>
          <Button onClick={onClose} disabled={pending}>
            Keep my account
          </Button>
          <Button type="submit" form="delete-account-form" variant="danger" loading={pending} disabled={!ready}>
            Delete everything
          </Button>
        </>
      }
    >
      <form id="delete-account-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field
          label={
            <>
              Type <span className="font-semibold text-text">{email}</span> to confirm
            </>
          }
          htmlFor="delete-confirm-email"
        >
          <Input
            id="delete-confirm-email"
            type="email"
            autoComplete="off"
            autoFocus
            value={confirmEmail}
            onChange={(event) => setConfirmEmail(event.target.value)}
            placeholder={email}
          />
        </Field>
        {hasPassword && (
          <Field label="Your password" htmlFor="delete-confirm-password">
            <Input
              id="delete-confirm-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        )}
        <FieldError>{error}</FieldError>
      </form>
    </Modal>
  );
}
