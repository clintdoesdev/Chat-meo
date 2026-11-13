"use client";

import { Search, UserRound } from "lucide-react";
import { useState } from "react";
import { customerName } from "@/components/app/inbox/helpers";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FieldError, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { ConversationSummary } from "@/lib/actions/inbox";

/** Pick another conversation to send a copy of a message to. */
export function ForwardMessageModal({
  conversations,
  pending,
  error,
  onCancel,
  onForward,
}: {
  conversations: ConversationSummary[];
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onForward: (conversationId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? conversations.filter((c) => c.visitorId.toLowerCase().includes(trimmed) || c.botName.toLowerCase().includes(trimmed))
    : conversations;

  return (
    <Modal title="Forward to…" description="The customer you pick gets a copy of this message." size="sm" onClose={onCancel} busy={pending} flush>
      <div className="relative px-5 pt-4">
        <Search size={15} className="pointer-events-none absolute left-8 top-[calc(50%+8px)] -translate-y-1/2 text-faint" />
        <Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by customer or bot" className="pl-9" />
      </div>
      {error && (
        <div className="px-5">
          <FieldError>{error}</FieldError>
        </div>
      )}
      <div className="scroll-thin mt-2 max-h-[46vh] overflow-y-auto px-3 pb-3">
        {matches.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted">No other conversations{trimmed ? " match" : ""}.</p>
        ) : (
          <ul>
            {matches.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onForward(conversation.id)}
                  className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
                >
                  <Avatar name="" seed={conversation.visitorId} size={34} fallback={<UserRound size={15} />} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{customerName(conversation.visitorId)}</span>
                    <span className="block truncate text-[12px] text-faint">{conversation.botName}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

export function NewFolderModal({
  pending,
  onCancel,
  onCreate,
}: {
  pending: boolean;
  onCancel: () => void;
  /** Resolves to an error message, or null when the folder was created. */
  onCreate: (name: string) => Promise<string | null>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || pending) return;
    const problem = await onCreate(name);
    if (problem) setError(problem);
  }

  return (
    <Modal
      title="New folder"
      description="Folders are just for you — they group conversations in the Inbox and don't change how a bot behaves."
      size="sm"
      onClose={onCancel}
      busy={pending}
      footer={
        <>
          <Button onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="new-folder-form" variant="primary" loading={pending} disabled={!name.trim()}>
            Create folder
          </Button>
        </>
      }
    >
      <form id="new-folder-form" onSubmit={handleSubmit}>
        <Input
          autoFocus
          value={name}
          maxLength={40}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          placeholder="e.g. VIP customers"
          aria-label="Folder name"
        />
        <FieldError>{error}</FieldError>
      </form>
    </Modal>
  );
}
