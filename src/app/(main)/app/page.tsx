import { Activity, CircleCheck, MessageSquare, MessagesSquare, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageContainer, PageHeader } from "@/components/app/app-shell";
import { CreateBotButton } from "@/components/app/create-bot-modal";
import { ActivityCard } from "@/components/app/overview/activity-card";
import { BotsTable, type BotTableRow } from "@/components/app/overview/bots-table";
import { SetupChecklist, type SetupStep } from "@/components/app/overview/setup-checklist";
import { StatTile } from "@/components/app/overview/stat-tile";
import { MeoMark } from "@/components/meo-mark";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { prisma } from "@/lib/prisma";
import { getOverviewStatsForUser } from "@/lib/stats-queries";
import { timeAgo } from "@/lib/time";
import { normalizeTimeZone } from "@/lib/timezone";

export const metadata: Metadata = { title: "Overview — Chatmeo" };

const WEEK_MS = 7 * 86_400_000;
const MAX_WAITING = 5;

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function greeting(timeZone: string): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()));
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function OverviewPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin");
  const userId = session.user.id;

  // Set client-side by TimezoneSync from the browser's own zone — absent only on a first-ever
  // page load, in which case normalizeTimeZone falls back to UTC.
  const cookieStore = await cookies();
  const timeZone = normalizeTimeZone(cookieStore.get("tz")?.value);

  const [user, bots, stats, conversations, waiting, pushDevices] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.bot.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, slug: true, status: true, avatarUrl: true, createdAt: true },
    }),
    getOverviewStatsForUser(userId, timeZone),
    prisma.conversation.findMany({
      where: { bot: { userId } },
      select: { botId: true, status: true, createdAt: true },
    }),
    prisma.conversation.findMany({
      where: { status: "HANDOFF", archived: false, bot: { userId } },
      orderBy: { createdAt: "desc" },
      take: MAX_WAITING,
      select: { id: true, visitorId: true, createdAt: true, bot: { select: { name: true } } },
    }),
    Promise.all([prisma.pushSubscription.count({ where: { userId } }), prisma.deviceToken.count({ where: { userId } })]),
  ]);

  const firstName = (user?.name ?? "").trim().split(/\s+/)[0];
  const heading = firstName ? `${greeting(timeZone)}, ${firstName}` : greeting(timeZone);

  if (bots.length === 0) {
    return (
      <PageContainer>
        <PageHeader title={heading} description="Let's build your first bot." />
        <div className="rounded-card border border-dashed border-line-strong bg-surface">
          <EmptyState
            icon={<MeoMark size={26} />}
            title="Create your first bot"
            description="Give it a name, design its conversation in the Studio, then share its chat link or embed it on your site."
            action={<CreateBotButton size="lg" />}
          />
        </div>
      </PageContainer>
    );
  }

  const now = Date.now();
  const rows: BotTableRow[] = bots.map((bot) => {
    const own = conversations.filter((c) => c.botId === bot.id);
    const thisWeek = own.filter((c) => now - c.createdAt.getTime() < WEEK_MS).length;
    const lastWeek = own.filter((c) => {
      const age = now - c.createdAt.getTime();
      return age >= WEEK_MS && age < 2 * WEEK_MS;
    }).length;
    const resolved = own.filter((c) => c.status === "RESOLVED").length;
    return {
      id: bot.id,
      name: bot.name,
      slug: bot.slug,
      status: bot.status,
      avatarUrl: bot.avatarUrl,
      conversations: own.length,
      thisWeek,
      weekChange: percentChange(thisWeek, lastWeek),
      resolutionRate: own.length ? Math.round((resolved / own.length) * 100) : null,
      createdAt: bot.createdAt.toISOString(),
    };
  });

  const waitingTotal = conversations.filter((c) => c.status === "HANDOFF").length;
  const firstBot = bots[bots.length - 1];
  const liveBot = bots.find((bot) => bot.status === "LIVE");
  const steps: SetupStep[] = [
    {
      id: "create",
      title: "Create a bot",
      description: "Your bot has a name and its own customer chat link.",
      done: true,
      href: "/app/studio",
      cta: "Open Studio",
    },
    {
      id: "publish",
      title: "Build and publish its flow",
      description: "Design the conversation in the Studio, test it, then hit Publish so customers can reach it.",
      done: Boolean(liveBot),
      href: `/app/studio/${firstBot.slug}`,
      cta: "Open the flow",
    },
    {
      id: "first-chat",
      title: "Get your first conversation",
      description: "Share the bot's chat link, or embed the widget on your site from Bot settings.",
      done: conversations.length > 0,
      href: `/app/studio/${(liveBot ?? firstBot).slug}`,
      cta: "Get the link",
    },
    {
      id: "notifications",
      title: "Turn on notifications",
      description: "Get a push the moment a customer needs a human, on this device or your phone.",
      done: pushDevices[0] + pushDevices[1] > 0,
      href: "/app/settings?tab=notifications",
      cta: "Notification settings",
    },
  ];
  const setupDone = steps.every((step) => step.done);

  return (
    <PageContainer>
      <PageHeader
        title={heading}
        description={
          waitingTotal > 0
            ? `${waitingTotal} ${waitingTotal === 1 ? "customer is" : "customers are"} waiting for a human reply.`
            : "Your bots are handling every chat right now."
        }
        actions={<CreateBotButton />}
      />

      <div className="flex flex-col gap-5">
        {!setupDone && <SetupChecklist steps={steps} />}

        <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
          <StatTile
            label="Conversations"
            value={stats.conversationsCount.toLocaleString()}
            trend={stats.conversationsTrend}
            hint={`${stats.chatsStarted.last7Days.toLocaleString()} in the last 7 days`}
            icon={<MessagesSquare size={15} />}
          />
          <StatTile
            label="Started today"
            value={stats.chatsStarted.today.toLocaleString()}
            hint={`${stats.chatsStarted.yesterday.toLocaleString()} yesterday`}
            icon={<Activity size={15} />}
          />
          <StatTile
            label="Messages"
            value={stats.messagesCount.toLocaleString()}
            trend={stats.messagesTrend}
            hint={`${stats.messagesThisMonth.toLocaleString()} from customers this month`}
            icon={<MessageSquare size={15} />}
          />
          <StatTile
            label="Resolution rate"
            value={stats.resolutionRate === null ? "—" : `${stats.resolutionRate}%`}
            trend={stats.resolutionTrend}
            hint="Conversations marked resolved"
            icon={<CircleCheck size={15} />}
          />
        </div>

        <div className="grid gap-5 min-[1040px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <ActivityCard daily90={stats.conversationsDaily90} />

          <section className="flex flex-col rounded-card border border-line bg-surface shadow-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-[15px] font-semibold">Needs you</h3>
              {waitingTotal > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-ink">
                  {waitingTotal}
                </span>
              )}
            </div>
            {waiting.length === 0 ? (
              <EmptyState
                className="flex-1 py-10"
                icon={<CircleCheck size={20} />}
                title="No one is waiting"
                description="When a bot hands a chat to a human, it shows up here."
              />
            ) : (
              <>
                <ul className="flex-1">
                  {waiting.map((conversation) => (
                    <li key={conversation.id} className="border-b border-line last:border-0">
                      <Link
                        href={`/app/inbox?c=${encodeURIComponent(conversation.id)}`}
                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2"
                      >
                        <Avatar name="" seed={conversation.visitorId} size={32} fallback={<UserRound size={15} />} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium">Customer {conversation.visitorId.slice(0, 8)}</span>
                          <span className="block truncate text-[12px] text-faint">
                            {conversation.bot.name} · {timeAgo(conversation.createdAt.toISOString())}
                          </span>
                        </span>
                        <span className="text-[12.5px] font-medium text-accent-text">Reply</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-line p-3">
                  <Link href="/app/inbox" className={buttonClass({ size: "sm", className: "w-full" })}>
                    Open Inbox
                  </Link>
                </div>
              </>
            )}
          </section>
        </div>

        <BotsTable rows={rows} />
      </div>
    </PageContainer>
  );
}
