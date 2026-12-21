import { Bot, Building2, Database, LogOut, MessagesSquare, Search, Sparkles, UserPlus, Users } from "lucide-react";
import { redirect } from "next/navigation";
import { adminLogout } from "@/app/admin/actions";
import { AccountToggle } from "@/components/admin/account-toggle";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { DayBars } from "@/components/admin/day-bars";
import { SignupSettings } from "@/components/admin/signup-settings";
import { StatTile } from "@/components/app/overview/stat-tile";
import { Logo } from "@/components/meo-mark";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import {
  ADMIN_TIME_ZONE,
  BUSINESS_LIMIT,
  type ActivityEvent,
  type BusinessSort,
  getAdminOverview,
  getPlatformStatus,
  listBusinesses,
  recentActivity,
} from "@/lib/admin/queries";
import { hasAdminSession } from "@/lib/admin/session";
import type { Trend } from "@/lib/stats";
import { timeAgo } from "@/lib/time";

export const dynamic = "force-dynamic";

const SORTS: { value: BusinessSort; label: string }[] = [
  { value: "active", label: "Recently active" },
  { value: "chats", label: "Most customer messages" },
  { value: "newest", label: "Newest" },
];

function trend(current: number, previous: number): Trend | null {
  if (previous === 0) return current === 0 ? null : { percent: 100, direction: "up" };
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return null;
  return { percent: Math.abs(percent), direction: percent > 0 ? "up" : "down" };
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: ADMIN_TIME_ZONE });
}

function compact(n: number): string {
  return new Intl.NumberFormat("en", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function describeEvent(event: ActivityEvent) {
  switch (event.kind) {
    case "signup":
      return { icon: <UserPlus size={14} />, text: <><b className="font-medium text-text">{event.business}</b> signed up</> };
    case "conversation":
      return {
        icon: <MessagesSquare size={14} />,
        text: <>New customer chat on <b className="font-medium text-text">{event.bot}</b> ({event.business})</>,
      };
    case "reply":
      return { icon: <Users size={14} />, text: <><b className="font-medium text-text">{event.business}</b> replied to a customer on {event.bot}</> };
  }
}

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string }> }) {
  if (!(await hasAdminSession())) redirect("/login");

  const params = await searchParams;
  const search = (params.q ?? "").trim().slice(0, 100);
  const sort: BusinessSort = SORTS.some((s) => s.value === params.sort) ? (params.sort as BusinessSort) : "active";

  const [overview, businesses, activity, platform] = await Promise.all([
    getAdminOverview(),
    listBusinesses(search, sort),
    recentActivity(),
    getPlatformStatus(),
  ]);
  const totalCustomerMessages = overview.customerMessages.reduce((sum, p) => sum + p.value, 0);
  const totalSignups = overview.signups.reduce((sum, p) => sum + p.value, 0);
  const funnelTop = Math.max(1, overview.funnel[0]?.value ?? 0);

  return (
    <div className="min-h-screen">
      <AutoRefresh />
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <Logo size={24} />
            <span className="h-4 w-px bg-line-strong" />
            <span className="text-[13px] font-medium text-muted">Admin</span>
          </div>
          <form action={adminLogout}>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-control px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface-2 hover:text-text">
              <LogOut size={14} /> Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-6 px-5 py-6">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">How businesses are using Chatmeo</h1>
          <p className="mt-1 text-[13px] text-muted">
            Live numbers, refreshed every minute. Counts only — no message content is shown here.
          </p>
        </div>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Businesses"
            icon={<Building2 size={15} />}
            value={compact(overview.businesses)}
            trend={trend(overview.newThisWeek, overview.newLastWeek)}
            hint={`${overview.newThisWeek} new in the last 7 days`}
          />
          <StatTile
            label="Active businesses"
            icon={<Users size={15} />}
            value={compact(overview.active30)}
            hint={`Had customer messages in 30 days · ${overview.active7} this week`}
          />
          <StatTile
            label="Live bots"
            icon={<Bot size={15} />}
            value={compact(overview.liveBots)}
            hint={`${compact(overview.bots)} bots created in total`}
          />
          <StatTile
            label="Customer chats · 30 days"
            icon={<MessagesSquare size={15} />}
            value={compact(overview.conversations30)}
            hint={`${overview.waitingOnHuman} waiting on a human right now`}
          />
        </section>

        <section className="grid gap-3 lg:grid-cols-2">
          <SignupSettings
            accounts={platform.signups.accounts}
            disabled={platform.signups.disabled}
            signupsOpen={platform.signups.signupsOpen}
            signupLimit={platform.signups.signupLimit}
          />
          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            <h2 className="text-[13.5px] font-semibold">Running costs</h2>
            <p className="mt-0.5 text-[12.5px] text-faint">What grows the bill during the free beta</p>
            <dl className="mt-4 divide-y divide-line text-[13px]">
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <Database size={14} className="text-faint" /> Database size
                </dt>
                <dd className="text-right tabular-nums">{formatBytes(platform.costs.databaseBytes)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="text-muted">Photos, files and voice notes stored</dt>
                <dd className="text-right tabular-nums">{formatBytes(platform.costs.mediaBytes)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="flex items-center gap-2 text-muted">
                  <Sparkles size={14} className="text-faint" /> AI replies
                </dt>
                <dd className="text-right">
                  <div className={platform.costs.ai.free ? "text-ok" : "text-warn"}>
                    {!platform.costs.ai.configured ? "No API key set" : platform.costs.ai.free ? "Free model" : "Paid model"}
                  </div>
                  <div className="text-[11.5px] text-faint">
                    {platform.costs.ai.provider} · {platform.costs.ai.model}
                  </div>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="text-muted">AI tokens · 30 days</dt>
                <dd className="text-right tabular-nums">{compact(overview.aiTokens30)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="grid gap-3 lg:grid-cols-2">
          <DayBars title="New businesses per day" total={totalSignups} points={overview.signups} unit="signups" />
          <DayBars title="Customer messages per day" total={totalCustomerMessages} points={overview.customerMessages} unit="customer messages" />
        </section>

        <section className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            <h2 className="text-[13.5px] font-semibold">Activation</h2>
            <p className="mt-0.5 text-[12.5px] text-faint">How far businesses get, all time</p>
            <ol className="mt-4 space-y-3">
              {overview.funnel.map((step) => {
                const share = Math.round((step.value / funnelTop) * 100);
                return (
                  <li key={step.label}>
                    <div className="mb-1 flex items-baseline justify-between text-[12.5px]">
                      <span className="text-muted">{step.label}</span>
                      <span className="tabular-nums">
                        {step.value.toLocaleString()} <span className="text-faint">· {share}%</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-3">
                      <div className="h-2 rounded-full bg-accent" style={{ width: `${step.value === 0 ? 0 : Math.max(2, share)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-[12px]">
              <div>
                <div className="text-faint">Customer msgs · 30d</div>
                <div className="mt-0.5 text-[15px] font-semibold tabular-nums">{compact(overview.messages30.customer)}</div>
              </div>
              <div>
                <div className="text-faint">Bot replies · 30d</div>
                <div className="mt-0.5 text-[15px] font-semibold tabular-nums">{compact(overview.messages30.bot)}</div>
              </div>
              <div>
                <div className="text-faint">Human replies · 30d</div>
                <div className="mt-0.5 text-[15px] font-semibold tabular-nums">{compact(overview.messages30.human)}</div>
              </div>
            </div>
          </div>

          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            <h2 className="text-[13.5px] font-semibold">Live activity</h2>
            <p className="mt-0.5 text-[12.5px] text-faint">Signups, new customer chats and replies</p>
            {activity.length === 0 ? (
              <p className="mt-6 text-[13px] text-muted">Nothing yet.</p>
            ) : (
              <ul className="mt-3 max-h-[340px] divide-y divide-line overflow-y-auto pr-1">
                {activity.map((event, index) => {
                  const { icon, text } = describeEvent(event);
                  return (
                    <li key={`${event.kind}-${index}`} className="flex items-start gap-2.5 py-2 text-[12.5px] text-muted">
                      <span className="mt-0.5 text-faint">{icon}</span>
                      <span className="min-w-0 flex-1 leading-snug">{text}</span>
                      <span className="whitespace-nowrap text-[11.5px] text-faint">{timeAgo(new Date(event.at).toISOString())}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <div>
              <h2 className="text-[13.5px] font-semibold">Businesses</h2>
              <p className="mt-0.5 text-[12.5px] text-faint">
                {businesses.length === BUSINESS_LIMIT ? `First ${BUSINESS_LIMIT} shown — search to narrow down` : `${businesses.length} shown`}
              </p>
            </div>
            <form className="flex flex-wrap items-center gap-2" method="get">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input name="q" defaultValue={search} placeholder="Search name or email" className={cn(inputClass.replace("w-full", ""), "h-9 w-[220px] pl-8")} />
              </div>
              <select name="sort" defaultValue={sort} className={cn(inputClass.replace("w-full", ""), "h-9 w-[190px] pr-3")}>
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="h-9 rounded-control border border-line-strong px-3 text-[13px] hover:bg-surface-2">
                Apply
              </button>
            </form>
          </div>

          {businesses.length === 0 ? (
            <p className="p-6 text-[13px] text-muted">{search ? "No business matches that search." : "No businesses have signed up yet."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-[12.5px]">
                <thead className="text-[11.5px] uppercase tracking-wide text-faint">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2.5 font-medium">Business</th>
                    <th className="px-3 py-2.5 font-medium">Joined</th>
                    <th className="px-3 py-2.5 text-right font-medium">Live / bots</th>
                    <th className="px-3 py-2.5 text-right font-medium">Customer chats</th>
                    <th className="px-3 py-2.5 text-right font-medium">Customer msgs · 30d</th>
                    <th className="px-3 py-2.5 font-medium">Last customer message</th>
                    <th className="px-3 py-2.5 font-medium">Business last active</th>
                    <th className="px-4 py-2.5 text-right font-medium">Account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {businesses.map((b) => (
                    <tr key={b.id} className={cn("hover:bg-surface-2/60", b.disabledAt && "opacity-60")}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 font-medium text-text">
                          {b.name || "Unnamed"}
                          {b.disabledAt && <span className="rounded-full bg-bad-soft px-2 py-0.5 text-[10.5px] font-medium text-bad">Disabled</span>}
                        </div>
                        <div className="text-faint">{b.email}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{formatDate(b.joinedAt)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <span className={b.liveBots > 0 ? "text-ok" : "text-muted"}>{b.liveBots}</span>
                        <span className="text-faint"> / {b.bots}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{b.conversations.toLocaleString()}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{b.customerMessages30.toLocaleString()}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{b.lastCustomerAt ? timeAgo(b.lastCustomerAt.toISOString()) : "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{b.lastSellerAt ? timeAgo(b.lastSellerAt.toISOString()) : "—"}</td>
                      <td className="px-4 py-2.5">
                        <AccountToggle userId={b.id} name={b.name || b.email} disabled={Boolean(b.disabledAt)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <p className="pb-4 text-[11.5px] text-faint">
          Days are counted in {ADMIN_TIME_ZONE}. &ldquo;Business last active&rdquo; is the latest bot edit or human reply.
        </p>
      </main>
    </div>
  );
}
