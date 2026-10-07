"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { BotSettingsModal } from "@/components/app/bot-settings-modal";
import { CreateBotButton } from "@/components/app/create-bot-modal";
import { ActionsMoreIcon, ActionsTrashIcon, NavFlowsIcon, NavSettingsIcon } from "@/components/icons";
import { MeoMark } from "@/components/meo-mark";
import { deleteBot } from "@/lib/actions/bots";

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

export function BotAvatarTile({ bot, size = 38 }: { bot: { avatarUrl: string | null }; size?: number }) {
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[#0a0a0a] ring-1 ring-white/10"
      style={{ width: size, height: size }}
    >
      {bot.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary owner-supplied URL
        <img src={bot.avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <MeoMark size={Math.round(size * 0.6)} />
      )}
    </span>
  );
}

function RowMenu({ bot, onSettings }: { bot: BotTableRow; onSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function handleDelete() {
    setOpen(false);
    if (!confirm(`Delete "${bot.name}"? This can't be undone.`)) return;
    startTransition(async () => {
      const formData = new FormData();
      formData.set("botId", bot.id);
      await deleteBot(formData);
    });
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-fx-skip
        onClick={() => setOpen((value) => !value)}
        aria-label={`More for ${bot.name}`}
        disabled={pending}
        className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-white/[.06] hover:text-text disabled:opacity-40"
      >
        <ActionsMoreIcon size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+4px)] z-[60] w-44 rounded-2xl border border-line-2 bg-[#161616] p-1.5 shadow-[0_30px_60px_-20px_rgba(0,0,0,.9)]">
          <Link href={`/app/studio/${bot.slug}`} className="flex items-center gap-2 rounded-[11px] px-3 py-2 text-[13px] hover:bg-card-2">
            <NavFlowsIcon size={14} /> Open in Studio
          </Link>
          <button
            type="button"
            data-fx-skip
            onClick={() => {
              setOpen(false);
              onSettings();
            }}
            className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2 text-left text-[13px] hover:bg-card-2"
          >
            <NavSettingsIcon size={14} /> Settings
          </button>
          <button
            type="button"
            data-fx-skip
            onClick={handleDelete}
            className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2 text-left text-[13px] text-bad hover:bg-bad/10"
          >
            <ActionsTrashIcon size={14} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

/** The reference's "market" table, for bots: sortable, with week-over-week change in green/red,
 * and a per-row menu (Studio, Settings, Delete). */
export function BotsTable({ rows, headline }: { rows: BotTableRow[]; headline: React.ReactNode }) {
  const [sort, setSort] = useState<SortId>("active");
  const [settingsFor, setSettingsFor] = useState<BotTableRow | null>(null);
  const sorted = sortRows(rows, sort);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold tracking-tight">{headline}</h2>
        <div className="flex items-center gap-2">
          <label className="relative">
            <span className="sr-only">Sort bots</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortId)}
              className="appearance-none rounded-full border border-line-2 bg-card-2 py-1.5 pl-3.5 pr-8 text-[12.5px] font-semibold text-text focus:border-orange-2/50 focus:outline-none"
            >
              {SORTS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </label>
          <CreateBotButton />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-line-2 px-6 py-10 text-center text-[13px] text-muted">
          No bots yet — create your first one with <b className="text-text">New bot</b>.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-separate border-spacing-y-1 text-left">
            <thead>
              <tr className="text-[12px] text-muted">
                <th className="px-3 py-2 font-medium">Bot</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">This week</th>
                <th className="px-3 py-2 text-right font-medium">Change</th>
                <th className="px-3 py-2 text-right font-medium">Chats</th>
                <th className="px-3 py-2 text-right font-medium">Resolved</th>
                <th className="w-10 px-1 py-2" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((bot) => (
                <tr key={bot.id} className="group text-[13.5px]">
                  <td className="rounded-l-2xl px-3 py-2.5 group-hover:bg-white/[.03]">
                    <Link href={`/app/studio/${bot.slug}`} className="flex items-center gap-3">
                      <BotAvatarTile bot={bot} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{bot.name}</span>
                        <span className="block truncate text-[11.5px] uppercase tracking-wide text-muted">{bot.slug}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 group-hover:bg-white/[.03]">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                        bot.status === "LIVE" ? "bg-ok/10 text-ok" : "bg-white/[.06] text-muted"
                      }`}
                    >
                      {bot.status === "LIVE" ? "Live" : "Draft"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums group-hover:bg-white/[.03]">{bot.thisWeek.toLocaleString()}</td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold tabular-nums group-hover:bg-white/[.03] ${
                      bot.weekChange === null ? "text-muted" : bot.weekChange >= 0 ? "text-ok" : "text-bad"
                    }`}
                  >
                    {bot.weekChange === null ? "—" : `${bot.weekChange >= 0 ? "+" : ""}${bot.weekChange}%`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums group-hover:bg-white/[.03]">{bot.conversations.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted group-hover:bg-white/[.03]">
                    {bot.resolutionRate === null ? "—" : `${bot.resolutionRate}%`}
                  </td>
                  <td className="rounded-r-2xl px-1 py-2.5 group-hover:bg-white/[.03]">
                    <RowMenu bot={bot} onSettings={() => setSettingsFor(bot)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {settingsFor && (
        <BotSettingsModal botId={settingsFor.id} botName={settingsFor.name} onClose={() => setSettingsFor(null)} />
      )}
    </div>
  );
}
