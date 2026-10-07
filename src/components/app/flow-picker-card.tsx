"use client";

import Link from "next/link";
import { useTransition } from "react";
import { LongPressMenu } from "@/components/app/long-press-menu";
import { BotAvatarTile } from "@/components/app/overview/bots-table";
import { NavFlowsIcon } from "@/components/icons";
import { deleteBot } from "@/lib/actions/bots";

// Same tinted "asset card" family as the Overview's bot cards, cycled per position.
const TINTS = [
  "bg-[linear-gradient(160deg,rgba(255,138,60,.2),rgba(255,92,22,.06))] border-orange-2/20",
  "bg-[linear-gradient(160deg,rgba(255,196,138,.16),rgba(255,148,64,.05))] border-[#ffc48a]/20",
  "bg-[linear-gradient(160deg,rgba(255,106,61,.18),rgba(217,58,11,.06))] border-[#ff6a3d]/20",
];

export function FlowPickerCard({
  bot,
  index = 0,
}: {
  bot: {
    id: string;
    name: string;
    slug: string;
    status: "DRAFT" | "LIVE";
    avatarUrl?: string | null;
    conversationCount?: number;
  };
  index?: number;
}) {
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (!confirm(`Delete "${bot.name}"? This can't be undone.`)) return;
    startTransition(async () => {
      const formData = new FormData();
      formData.set("botId", bot.id);
      await deleteBot(formData);
    });
  }

  return (
    <LongPressMenu itemLabel={bot.name} onDelete={handleDelete}>
      <Link
        href={`/app/studio/${bot.slug}`}
        aria-busy={pending}
        className={`flex min-h-[168px] flex-col justify-between rounded-[22px] border p-4 transition hover:-translate-y-0.5 ${
          TINTS[index % TINTS.length]
        } ${pending ? "pointer-events-none opacity-50" : ""}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[16px] font-bold">{bot.name}</div>
            <div className="mt-1 truncate text-[12.5px] text-muted">
              {bot.conversationCount === undefined
                ? bot.slug
                : `${bot.conversationCount.toLocaleString()} ${bot.conversationCount === 1 ? "chat" : "chats"}`}
            </div>
          </div>
          <span
            className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
              bot.status === "LIVE" ? "bg-ok/10 text-ok" : "bg-white/[.06] text-muted"
            }`}
          >
            {bot.status === "LIVE" ? "Live" : "Draft"}
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <BotAvatarTile bot={{ avatarUrl: bot.avatarUrl ?? null }} size={42} />
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-orange-2">
            <NavFlowsIcon size={13} /> Open flow
          </span>
        </div>
      </Link>
    </LongPressMenu>
  );
}
