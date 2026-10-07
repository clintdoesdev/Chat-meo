import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ActivityCard } from "@/components/app/overview/activity-card";
import { BotAvatarTile, BotsTable, type BotTableRow } from "@/components/app/overview/bots-table";
import { PromoCard } from "@/components/app/overview/promo-card";
import { prisma } from "@/lib/prisma";
import { getOverviewStatsForUser } from "@/lib/stats-queries";
import { normalizeTimeZone } from "@/lib/timezone";

const WEEK_MS = 7 * 86_400_000;

// The reference's pastel asset cards, kept inside Chatmeo's orange family.
const BOT_CARD_TINTS = [
  "bg-[linear-gradient(160deg,rgba(255,138,60,.22),rgba(255,92,22,.08))] border-orange-2/20",
  "bg-[linear-gradient(160deg,rgba(255,196,138,.18),rgba(255,148,64,.06))] border-[#ffc48a]/20",
  "bg-[linear-gradient(160deg,rgba(255,106,61,.2),rgba(217,58,11,.07))] border-[#ff6a3d]/20",
];

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export default async function OverviewPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin");
  const userId = session.user.id;

  // Set client-side by TimezoneSync (see (main)/layout.tsx) from the browser's own
  // Intl.DateTimeFormat — absent only on a first-ever page load before that effect has run, or a
  // client with cookies/JS disabled, in which case normalizeTimeZone falls back to UTC.
  const cookieStore = await cookies();
  const timeZone = normalizeTimeZone(cookieStore.get("tz")?.value);

  const [bots, stats, conversations] = await Promise.all([
    prisma.bot.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        avatarUrl: true,
        createdAt: true,
        apiKeys: { take: 1, orderBy: { createdAt: "asc" }, select: { publicKey: true } },
      },
    }),
    getOverviewStatsForUser(userId, timeZone),
    prisma.conversation.findMany({
      where: { bot: { userId } },
      select: { botId: true, status: true, createdAt: true },
    }),
  ]);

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

  const waiting = conversations.filter((c) => c.status === "HANDOFF").length;
  const topBots = [...rows].sort((a, b) => b.conversations - a.conversations).slice(0, 3);
  const shareBot = bots.find((bot) => bot.status === "LIVE" && bot.apiKeys[0]) ?? bots.find((bot) => bot.apiKeys[0]);

  const trend = stats.conversationsTrend;
  const headline =
    trend === null ? (
      <>Your bots this week</>
    ) : (
      <>
        Conversations are {trend.direction}{" "}
        <span className={trend.direction === "up" ? "text-ok" : "text-bad"}>{trend.percent}%</span>
      </>
    );

  return (
    <div className="flex flex-col gap-7">
      <div className="grid gap-6 min-[1100px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-[19px] font-bold tracking-tight">Activity</h2>
          <ActivityCard
            daily90={stats.conversationsDaily90}
            footer={[
              { label: "Today", value: stats.chatsStarted.today.toLocaleString() },
              { label: "Messages", value: stats.messagesCount.toLocaleString() },
              { label: "Resolution", value: stats.resolutionRate === null ? "—" : `${stats.resolutionRate}%` },
              { label: "This month", value: `${stats.messagesThisMonth.toLocaleString()} msgs` },
            ]}
          />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[19px] font-bold tracking-tight">Your bots</h2>
            <Link href="/app/studio" className="text-[12.5px] font-semibold text-orange-2 hover:underline">
              Open Studio
            </Link>
          </div>
          {topBots.length === 0 ? (
            <div className="flex h-[calc(100%-38px)] min-h-[180px] items-center justify-center rounded-[26px] border border-dashed border-line-2 p-6 text-center text-[13px] text-muted">
              Your bots will show up here once you create one.
            </div>
          ) : (
            <div className="-mx-[22px] flex gap-3 overflow-x-auto px-[22px] pb-1 [scrollbar-width:none] min-[560px]:mx-0 min-[560px]:grid min-[560px]:grid-cols-3 min-[560px]:overflow-visible min-[560px]:px-0">
              {topBots.map((bot, index) => (
                <Link
                  key={bot.id}
                  href={`/app/studio/${bot.slug}`}
                  className={`flex min-h-[176px] w-[46%] flex-shrink-0 flex-col justify-between rounded-[22px] border p-4 transition hover:-translate-y-0.5 min-[560px]:w-auto ${BOT_CARD_TINTS[index]}`}
                >
                  <div>
                    <div className="truncate text-[16px] font-bold">{bot.name}</div>
                    <div className="mt-1 text-[12.5px] text-muted">
                      {bot.conversations.toLocaleString()} {bot.conversations === 1 ? "chat" : "chats"}
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <BotAvatarTile bot={bot} size={42} />
                    <span
                      className={`text-[12.5px] font-semibold ${
                        bot.weekChange === null ? "text-muted" : bot.weekChange >= 0 ? "text-ok" : "text-bad"
                      }`}
                    >
                      {bot.weekChange === null ? (bot.status === "LIVE" ? "Live" : "Draft") : `${bot.weekChange >= 0 ? "+" : ""}${bot.weekChange}%`}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <Link
            href="/app/inbox"
            className="mt-3 flex items-center gap-4 rounded-[22px] border border-line bg-card p-4 transition hover:border-orange-2/30"
          >
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-orange/15 text-[20px] font-bold text-orange-2">
              {waiting}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">
                {waiting === 0 ? "No one is waiting on you" : `${waiting === 1 ? "customer is" : "customers are"} waiting for you`}
              </span>
              <span className="block text-[12.5px] text-muted">
                {waiting === 0 ? "Your bots are handling every chat." : "The bot handed these chats to a human. Reply from the Inbox."}
              </span>
            </span>
            <span className="text-[13px] font-semibold text-orange-2">Inbox →</span>
          </Link>
        </section>
      </div>

      <div className="grid gap-6 min-[1100px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <BotsTable rows={rows} headline={headline} />
        </section>
        <section className="min-[1100px]:pt-[46px]">
          <PromoCard publicKey={shareBot?.apiKeys[0]?.publicKey ?? null} botName={shareBot?.name ?? null} />
        </section>
      </div>
    </div>
  );
}
