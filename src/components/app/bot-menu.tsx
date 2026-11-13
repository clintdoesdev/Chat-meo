"use client";

import { Copy, CopyPlus, Ellipsis, ExternalLink, Settings, Trash2, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BotSettingsModal } from "@/components/app/bot-settings-modal";
import { IconButton } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/ui/modal";
import { Toast } from "@/components/ui/toast";
import { deleteBot, duplicateBot } from "@/lib/actions/bots";
import { getEmbedConfig } from "@/lib/actions/embed";

/** The "⋯" menu on a bot, wherever one is listed (Overview table, Studio cards): open its flow,
 * settings, copy its customer chat link, duplicate, delete. */
export function BotMenu({ bot }: { bot: { id: string; name: string; slug: string } }) {
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "bad" } | null>(null);

  function flash(message: string, tone: "ok" | "bad" = "ok") {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2400);
  }

  async function chatLink(): Promise<string | null> {
    const config = await getEmbedConfig(bot.id);
    return "error" in config ? null : `${window.location.origin}/c/${config.publicKey}`;
  }

  async function copyLink() {
    const link = await chatLink();
    if (!link) return flash("Couldn't get the chat link.", "bad");
    try {
      await navigator.clipboard.writeText(link);
      flash("Chat link copied");
    } catch {
      flash("Couldn't copy — your browser blocked clipboard access.", "bad");
    }
  }

  function handleDuplicate() {
    startTransition(async () => {
      const result = await duplicateBot(bot.id);
      if (result.error || !result.slug) return flash(result.error ?? "Couldn't duplicate this bot.", "bad");
      router.push(`/app/studio/${result.slug}`);
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("botId", bot.id);
      await deleteBot(formData);
      setConfirmDelete(false);
      router.refresh();
    });
  }

  return (
    <>
      <Menu
        trigger={({ toggle, open }) => (
          <IconButton label={`Actions for ${bot.name}`} onClick={toggle} active={open} disabled={pending} aria-haspopup="menu">
            <Ellipsis size={17} />
          </IconButton>
        )}
      >
        <MenuItem href={`/app/studio/${bot.slug}`} icon={<Workflow size={15} />}>
          Open in Studio
        </MenuItem>
        <MenuItem icon={<Settings size={15} />} onClick={() => setSettingsOpen(true)}>
          Bot settings
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Copy size={15} />} onClick={() => void copyLink()}>
          Copy chat link
        </MenuItem>
        <MenuItem
          icon={<ExternalLink size={15} />}
          onClick={async () => {
            const link = await chatLink();
            if (link) window.open(link, "_blank", "noopener");
          }}
        >
          Open customer chat
        </MenuItem>
        <MenuItem icon={<CopyPlus size={15} />} onClick={handleDuplicate}>
          Duplicate
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 size={15} />} tone="danger" onClick={() => setConfirmDelete(true)}>
          Delete
        </MenuItem>
      </Menu>

      {settingsOpen && (
        <BotSettingsModal
          botId={bot.id}
          botName={bot.name}
          onClose={() => {
            setSettingsOpen(false);
            router.refresh();
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete “${bot.name}”?`}
          description="This permanently deletes the bot, its flow and every conversation it has had. This can't be undone."
          confirmLabel="Delete bot"
          pending={pending}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </>
  );
}
