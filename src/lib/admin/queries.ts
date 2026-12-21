import { resolveProviderConfig } from "@/lib/ai/providers";
import { prisma } from "@/lib/prisma";
import { getSignupSettings, type SignupSettings } from "@/lib/signups";

// Founder-level numbers only. Nothing here reads message text, captions or attachments: the
// admin dashboard sees that businesses and their customers are talking, never what they say.

const DAY_MS = 24 * 60 * 60 * 1000;
export const SERIES_DAYS = 30;

/** Days in the charts are counted in this zone. */
export const ADMIN_TIME_ZONE = process.env.ADMIN_TIME_ZONE || "Africa/Lagos";

export type DayPoint = { day: string; value: number };

export type AdminOverview = {
  businesses: number;
  newThisWeek: number;
  newLastWeek: number;
  active7: number;
  active30: number;
  bots: number;
  liveBots: number;
  conversations30: number;
  waitingOnHuman: number;
  messages30: { customer: number; bot: number; human: number };
  aiTokens30: number;
  signups: DayPoint[];
  customerMessages: DayPoint[];
  funnel: { label: string; value: number }[];
};

function dayKey(date: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: ADMIN_TIME_ZONE }).format(date);
}

function fillDays(rows: { day: string; value: number }[]): DayPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, Number(row.value)]));
  const points: DayPoint[] = [];
  for (let i = SERIES_DAYS - 1; i >= 0; i--) {
    const day = dayKey(new Date(Date.now() - i * DAY_MS));
    points.push({ day, value: byDay.get(day) ?? 0 });
  }
  return points;
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const now = Date.now();
  const since7 = new Date(now - 7 * DAY_MS);
  const since14 = new Date(now - 14 * DAY_MS);
  const since30 = new Date(now - 30 * DAY_MS);
  const seriesStart = new Date(now - (SERIES_DAYS + 1) * DAY_MS);
  const tz = ADMIN_TIME_ZONE;

  const [totals, active, roles, tokens, signupRows, messageRows, funnel] = await Promise.all([
    prisma.$queryRaw<
      {
        businesses: number;
        new7: number;
        new_prev7: number;
        bots: number;
        live_bots: number;
        conversations30: number;
        waiting: number;
      }[]
    >`
      SELECT
        (SELECT COUNT(*) FROM users)::int AS businesses,
        (SELECT COUNT(*) FROM users WHERE "createdAt" >= ${since7})::int AS new7,
        (SELECT COUNT(*) FROM users WHERE "createdAt" >= ${since14} AND "createdAt" < ${since7})::int AS new_prev7,
        (SELECT COUNT(*) FROM bots)::int AS bots,
        (SELECT COUNT(*) FROM bots WHERE status = 'LIVE')::int AS live_bots,
        (SELECT COUNT(*) FROM conversations WHERE "createdAt" >= ${since30})::int AS conversations30,
        (SELECT COUNT(*) FROM conversations WHERE status = 'HANDOFF' AND archived = false)::int AS waiting
    `,
    prisma.$queryRaw<{ active7: number; active30: number }[]>`
      SELECT
        COUNT(DISTINCT b."userId") FILTER (WHERE m."createdAt" >= ${since7})::int AS active7,
        COUNT(DISTINCT b."userId")::int AS active30
      FROM messages m
      JOIN conversations c ON c.id = m."conversationId"
      JOIN bots b ON b.id = c."botId"
      WHERE m.role = 'USER' AND m."createdAt" >= ${since30}
    `,
    prisma.message.groupBy({ by: ["role"], where: { createdAt: { gte: since30 } }, _count: { _all: true } }),
    prisma.message.aggregate({ where: { createdAt: { gte: since30 } }, _sum: { promptTokens: true, completionTokens: true } }),
    prisma.$queryRaw<{ day: string; value: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, COUNT(*)::int AS value
      FROM users
      WHERE "createdAt" >= ${seriesStart}
      GROUP BY 1
    `,
    prisma.$queryRaw<{ day: string; value: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, COUNT(*)::int AS value
      FROM messages
      WHERE role = 'USER' AND "createdAt" >= ${seriesStart}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      { signed_up: number; created_bot: number; published: number; got_chat: number; replied: number }[]
    >`
      SELECT
        COUNT(*)::int AS signed_up,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM bots b WHERE b."userId" = u.id))::int AS created_bot,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM bots b WHERE b."userId" = u.id AND b.status = 'LIVE'))::int AS published,
        COUNT(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM conversations c JOIN bots b ON b.id = c."botId" WHERE b."userId" = u.id
        ))::int AS got_chat,
        COUNT(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM messages m
          JOIN conversations c ON c.id = m."conversationId"
          JOIN bots b ON b.id = c."botId"
          WHERE b."userId" = u.id AND m.role = 'AGENT'
        ))::int AS replied
      FROM users u
    `,
  ]);

  const t = totals[0];
  const roleCount = (role: "USER" | "BOT" | "AGENT") => roles.find((r) => r.role === role)?._count._all ?? 0;
  const f = funnel[0];

  return {
    businesses: t.businesses,
    newThisWeek: t.new7,
    newLastWeek: t.new_prev7,
    active7: active[0]?.active7 ?? 0,
    active30: active[0]?.active30 ?? 0,
    bots: t.bots,
    liveBots: t.live_bots,
    conversations30: t.conversations30,
    waitingOnHuman: t.waiting,
    messages30: { customer: roleCount("USER"), bot: roleCount("BOT"), human: roleCount("AGENT") },
    aiTokens30: (tokens._sum.promptTokens ?? 0) + (tokens._sum.completionTokens ?? 0),
    signups: fillDays(signupRows),
    customerMessages: fillDays(messageRows),
    funnel: [
      { label: "Signed up", value: f.signed_up },
      { label: "Created a bot", value: f.created_bot },
      { label: "Published a bot", value: f.published },
      { label: "Got a customer chat", value: f.got_chat },
      { label: "Replied to a customer", value: f.replied },
    ],
  };
}

export type BusinessRow = {
  id: string;
  name: string;
  email: string;
  joinedAt: Date;
  bots: number;
  liveBots: number;
  conversations: number;
  customerMessages30: number;
  lastCustomerAt: Date | null;
  lastSellerAt: Date | null;
  disabledAt: Date | null;
};

export type BusinessSort = "active" | "newest" | "chats";

export const BUSINESS_LIMIT = 200;

export async function listBusinesses(search: string, sort: BusinessSort): Promise<BusinessRow[]> {
  const since30 = new Date(Date.now() - 30 * DAY_MS);
  const pattern = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const rows = await prisma.$queryRaw<
    {
      id: string;
      name: string;
      email: string;
      created_at: Date;
      bots: number;
      live_bots: number;
      conversations: number;
      customer_msgs_30: number;
      last_customer_at: Date | null;
      last_seller_at: Date | null;
      disabled_at: Date | null;
    }[]
  >`
    WITH bot_stats AS (
      SELECT b."userId",
        COUNT(*)::int AS bots,
        COUNT(*) FILTER (WHERE b.status = 'LIVE')::int AS live_bots,
        MAX(GREATEST(b."updatedAt", f.flow_updated)) AS bot_updated
      FROM bots b
      LEFT JOIN (SELECT "botId", MAX("updatedAt") AS flow_updated FROM flows GROUP BY "botId") f ON f."botId" = b.id
      GROUP BY b."userId"
    ),
    convo_stats AS (
      SELECT b."userId", COUNT(*)::int AS conversations
      FROM conversations c JOIN bots b ON b.id = c."botId"
      GROUP BY b."userId"
    ),
    message_stats AS (
      SELECT b."userId",
        COUNT(*) FILTER (WHERE m.role = 'USER' AND m."createdAt" >= ${since30})::int AS customer_msgs_30,
        MAX(m."createdAt") FILTER (WHERE m.role = 'USER') AS last_customer_at,
        MAX(m."createdAt") FILTER (WHERE m.role = 'AGENT') AS last_agent_at
      FROM messages m
      JOIN conversations c ON c.id = m."conversationId"
      JOIN bots b ON b.id = c."botId"
      GROUP BY b."userId"
    )
    SELECT
      u.id, u.name, u.email, u."createdAt" AS created_at, u."disabledAt" AS disabled_at,
      COALESCE(bs.bots, 0) AS bots,
      COALESCE(bs.live_bots, 0) AS live_bots,
      COALESCE(cs.conversations, 0) AS conversations,
      COALESCE(ms.customer_msgs_30, 0) AS customer_msgs_30,
      ms.last_customer_at,
      GREATEST(bs.bot_updated, ms.last_agent_at) AS last_seller_at
    FROM users u
    LEFT JOIN bot_stats bs ON bs."userId" = u.id
    LEFT JOIN convo_stats cs ON cs."userId" = u.id
    LEFT JOIN message_stats ms ON ms."userId" = u.id
    WHERE (${search} = '' OR u.name ILIKE ${pattern} OR u.email ILIKE ${pattern})
    ORDER BY
      CASE WHEN ${sort} = 'newest' THEN u."createdAt" END DESC,
      CASE WHEN ${sort} = 'chats' THEN COALESCE(ms.customer_msgs_30, 0) END DESC,
      GREATEST(ms.last_customer_at, bs.bot_updated, ms.last_agent_at, u."createdAt") DESC
    LIMIT ${BUSINESS_LIMIT}
  `;

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    joinedAt: row.created_at,
    bots: row.bots,
    liveBots: row.live_bots,
    conversations: row.conversations,
    customerMessages30: row.customer_msgs_30,
    lastCustomerAt: row.last_customer_at,
    lastSellerAt: row.last_seller_at,
    disabledAt: row.disabled_at,
  }));
}

export type ActivityEvent = {
  kind: "signup" | "conversation" | "reply";
  at: Date;
  business: string;
  bot: string | null;
};

/** What's happening across the product right now — who signed up, which bots are getting new
 * customer chats, which businesses are replying. Never message content. */
export async function recentActivity(limit = 25): Promise<ActivityEvent[]> {
  return prisma.$queryRaw<ActivityEvent[]>`
    SELECT * FROM (
      (SELECT 'signup' AS kind, u."createdAt" AS at, u.name AS business, NULL::text AS bot
        FROM users u ORDER BY u."createdAt" DESC LIMIT ${limit})
      UNION ALL
      (SELECT 'conversation', c."createdAt", u.name, b.name
        FROM conversations c JOIN bots b ON b.id = c."botId" JOIN users u ON u.id = b."userId"
        ORDER BY c."createdAt" DESC LIMIT ${limit})
      UNION ALL
      (SELECT 'reply', m."createdAt", u.name, b.name
        FROM messages m
        JOIN conversations c ON c.id = m."conversationId"
        JOIN bots b ON b.id = c."botId"
        JOIN users u ON u.id = b."userId"
        WHERE m.role = 'AGENT'
        ORDER BY m."createdAt" DESC LIMIT ${limit})
    ) events
    ORDER BY at DESC
    LIMIT ${limit}
  `;
}

export type PlatformStatus = {
  signups: SignupSettings & { accounts: number; disabled: number };
  costs: {
    databaseBytes: number;
    mediaBytes: number;
    ai: { provider: string; model: string; free: boolean; configured: boolean };
  };
};

/** Signup limits and the numbers that decide the running bill during the free beta: database
 * size (attachments and avatars are stored in it, so they dominate growth) and whether AI
 * replies use a free model. */
export async function getPlatformStatus(): Promise<PlatformStatus> {
  const [settings, accounts, disabled, sizes] = await Promise.all([
    getSignupSettings(),
    prisma.user.count(),
    prisma.user.count({ where: { disabledAt: { not: null } } }),
    prisma.$queryRaw<{ database_bytes: bigint; media_bytes: bigint | null; avatar_bytes: bigint | null }[]>`
      SELECT
        pg_database_size(current_database()) AS database_bytes,
        (SELECT SUM(octet_length(content)) FROM messages WHERE "contentType" <> 'TEXT') AS media_bytes,
        (SELECT SUM(octet_length("avatarUrl")) FROM bots WHERE "avatarUrl" LIKE 'data:%') AS avatar_bytes
    `,
  ]);
  const ai = resolveProviderConfig();
  const size = sizes[0];
  return {
    signups: { ...settings, accounts, disabled },
    costs: {
      databaseBytes: Number(size.database_bytes),
      mediaBytes: Number(size.media_bytes ?? 0) + Number(size.avatar_bytes ?? 0),
      ai: { provider: ai.provider.name, model: ai.model, free: ai.model.endsWith(":free"), configured: Boolean(ai.apiKey) },
    },
  };
}
