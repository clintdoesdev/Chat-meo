import { Workflow } from "lucide-react";
import { SESSION_ENDED_PATH } from "@/lib/auth-redirect";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageContainer, PageHeader } from "@/components/app/app-shell";
import { BotGrid } from "@/components/app/bot-grid";
import { CreateBotButton } from "@/components/app/create-bot-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { prisma } from "@/lib/prisma";
import { timeAgo } from "@/lib/time";

export const metadata: Metadata = { title: "Studio — Chatmeo" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const bots = await prisma.bot.findMany({
    where: { userId: session.user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      avatarUrl: true,
      primaryColor: true,
      updatedAt: true,
      flows: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
      _count: { select: { conversations: true } },
    },
  });

  // With a single bot there's nothing to pick — go straight to its flow. `?all=1` (the editor's
  // "All bots" link) shows the list anyway, so there's still a way to get here.
  if (bots.length === 1 && !all) redirect(`/app/studio/${bots[0].slug}`);

  return (
    <PageContainer>
      <PageHeader
        title="Your bots"
        description="Pick a bot to design its conversation flow."
        actions={<CreateBotButton />}
      />

      {bots.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong bg-surface">
          <EmptyState
            icon={<Workflow size={20} />}
            title="No bots yet"
            description="Create a bot, then drag nodes onto its canvas to design how it talks to your customers."
            action={<CreateBotButton size="lg" />}
          />
        </div>
      ) : (
        <BotGrid
          bots={bots.map((bot) => {
            const flowUpdatedAt = bot.flows[0]?.updatedAt;
            return {
              id: bot.id,
              name: bot.name,
              slug: bot.slug,
              status: bot.status,
              avatarUrl: bot.avatarUrl,
              primaryColor: bot.primaryColor,
              conversationCount: bot._count.conversations,
              editedLabel: timeAgo((flowUpdatedAt && flowUpdatedAt > bot.updatedAt ? flowUpdatedAt : bot.updatedAt).toISOString()),
            };
          })}
        />
      )}
    </PageContainer>
  );
}
