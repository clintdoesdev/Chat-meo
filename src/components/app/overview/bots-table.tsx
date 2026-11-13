"use client";

import Link from "next/link";
import { useState } from "react";
import { BotAvatar } from "@/components/app/bot-avatar";
import { BotMenu } from "@/components/app/bot-menu";
import { BotStatusBadge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { Select } from "@/components/ui/field";

export type BotTableRow = {
  id: string;
  name: string;
  slug: string;
  status: "DRAFT" | "LIVE";
  avatarUrl: string | null;
  conversations: number;
  thisWeek: number;
  /** Week-over-week change in conversations started, or null with no previous week to compare. */
  weekChange: number | null;
  resolutionRate: number | null;
  createdAt: string;
};

const SORTS = [
  { id: "active", label: "Most active" },
  { id: "growing", label: "Fastest growing" },
  { id: "newest", label: "Newest" },
  { id: "name", label: "Name" },
] as const;

type SortId = (typeof SORTS)[number]["id"];

function sortRows(rows: BotTableRow[], sort: SortId): BotTableRow[] {
  const copy = [...rows];
  if (sort === "active") copy.sort((a, b) => b.conversations - a.conversations);
  if (sort === "growing") copy.sort((a, b) => (b.weekChange ?? -Infinity) - (a.weekChange ?? -Infinity));
  if (sort === "newest") copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sort === "name") copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy;
}

function ChangeCell({ value }: { value: number | null }) {
  if (value === null) return <span className="text-faint">—</span>;
  if (value === 0) return <span className="text-muted">0%</span>;
  return (
    <span className={value >= 0 ? "text-ok" : "text-bad"}>
      {value >= 0 ? "+" : ""}
      {value}%
    </span>
  );
}

/** Every bot with its numbers: a table on wide screens, stacked rows on phones. */
export function BotsTable({ rows }: { rows: BotTableRow[] }) {
  const [sort, setSort] = useState<SortId>("active");
  const sorted = sortRows(rows, sort);
  const th = "px-4 py-2.5 text-[12px] font-medium text-faint";

  return (
    <section className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-[15px] font-semibold">Your bots</h3>
        <label className="w-[170px]">
          <span className="sr-only">Sort bots</span>
          <Select value={sort} onChange={(event) => setSort(event.target.value as SortId)} className="h-8 text-[13px] min-[640px]:text-[13px]">
            {SORTS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {/* Wide screens */}
      <table className="hidden w-full text-left min-[720px]:table">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>Bot</th>
            <th className={th}>Status</th>
            <th className={cn(th, "text-right")}>This week</th>
            <th className={cn(th, "text-right")}>Change</th>
            <th className={cn(th, "text-right")}>Chats</th>
            <th className={cn(th, "text-right")}>Resolved</th>
            <th className="w-12" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((bot) => (
            <tr key={bot.id} className="border-b border-line text-[13.5px] transition-colors last:border-0 hover:bg-surface-2">
              <td className="px-4 py-2.5">
                <Link href={`/app/studio/${bot.slug}`} className="flex items-center gap-3">
                  <BotAvatar avatarUrl={bot.avatarUrl} size={34} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{bot.name}</span>
                    <span className="block truncate text-[12px] text-faint">/{bot.slug}</span>
                  </span>
                </Link>
              </td>
              <td className="px-4 py-2.5">
                <BotStatusBadge status={bot.status} />
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{bot.thisWeek.toLocaleString()}</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                <ChangeCell value={bot.weekChange} />
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{bot.conversations.toLocaleString()}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-muted">{bot.resolutionRate === null ? "—" : `${bot.resolutionRate}%`}</td>
              <td className="py-2.5 pr-3 text-right">
                <BotMenu bot={bot} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones */}
      <ul className="min-[720px]:hidden">
        {sorted.map((bot) => (
          <li key={bot.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
            <Link href={`/app/studio/${bot.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
              <BotAvatar avatarUrl={bot.avatarUrl} size={38} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[14px] font-medium">{bot.name}</span>
                  <BotStatusBadge status={bot.status} />
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                  {bot.conversations.toLocaleString()} {bot.conversations === 1 ? "chat" : "chats"} · {bot.thisWeek.toLocaleString()} this week
                </span>
              </span>
            </Link>
            <BotMenu bot={bot} />
          </li>
        ))}
      </ul>
    </section>
  );
}
