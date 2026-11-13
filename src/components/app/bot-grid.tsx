"use client";

import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BotAvatar } from "@/components/app/bot-avatar";
import { BotMenu } from "@/components/app/bot-menu";
import { BotStatusBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/field";

export type BotCardData = {
  id: string;
  name: string;
  slug: string;
  status: "DRAFT" | "LIVE";
  avatarUrl: string | null;
  primaryColor: string;
  conversationCount: number;
  /** "3h ago", "Nov 3" — worked out on the server, so it's the same text when this hydrates. */
  editedLabel: string;
};

/** The Studio's bot picker: one card per bot, with a search box once there are enough to need it. */
export function BotGrid({ bots }: { bots: BotCardData[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim().toLowerCase();
  const visible = trimmed ? bots.filter((bot) => bot.name.toLowerCase().includes(trimmed) || bot.slug.includes(trimmed)) : bots;

  return (
    <>
      {bots.length > 3 && (
        <div className="relative mb-4 max-w-[320px]">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search bots" aria-label="Search bots" className="pl-9" />
        </div>
      )}

      {visible.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong px-6 py-12 text-center text-[13.5px] text-muted">
          No bots match “{query.trim()}”.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 min-[1100px]:grid-cols-3">
          {visible.map((bot) => (
            <article
              key={bot.id}
              className="group relative flex flex-col rounded-card border border-line bg-surface shadow-card transition-colors hover:border-line-strong"
            >
              {/* A thin strip of the bot's own accent colour, so cards are tellable apart at a glance. */}
              <span className="h-1 rounded-t-card" style={{ background: bot.primaryColor }} aria-hidden="true" />
              <div className="flex items-start gap-3 p-4">
                <BotAvatar avatarUrl={bot.avatarUrl} size={40} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[15px] font-semibold">
                    {/* The whole card is the link; the menu sits above it. */}
                    <Link href={`/app/studio/${bot.slug}`} className="after:absolute after:inset-0 after:rounded-card">
                      {bot.name}
                    </Link>
                  </h3>
                  <p className="mt-0.5 truncate text-[12.5px] text-faint">Edited {bot.editedLabel}</p>
                </div>
                <div className="relative z-10 -mr-1.5 -mt-1">
                  <BotMenu bot={bot} />
                </div>
              </div>
              <div className="mt-auto flex items-center gap-2 border-t border-line px-4 py-2.5 text-[12.5px] text-muted">
                <BotStatusBadge status={bot.status} />
                <span>
                  {bot.conversationCount.toLocaleString()} {bot.conversationCount === 1 ? "chat" : "chats"}
                </span>
                <span className="ml-auto flex items-center gap-1 font-medium text-accent-text opacity-0 transition-opacity group-hover:opacity-100">
                  Open flow <ArrowRight size={13} />
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
