import { Inbox } from "lucide-react";
import { SESSION_ENDED_PATH } from "@/lib/auth-redirect";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { CreateBotButton } from "@/components/app/create-bot-modal";
import { InboxView } from "@/components/app/inbox/inbox-view";
import { EmptyState } from "@/components/ui/empty-state";
import { listConversations, listFolders } from "@/lib/actions/inbox";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Inbox — Chatmeo" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c: initialConversationId } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const botCount = await prisma.bot.count({ where: { userId: session.user.id } });

  if (botCount === 0) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--shell-top)-var(--shell-bottom))] items-center justify-center">
        <EmptyState
          icon={<Inbox size={20} />}
          title="Nothing here yet"
          description="Conversations show up here once customers start chatting with a bot. Create your first one to get going."
          action={<CreateBotButton />}
        />
      </div>
    );
  }

  const [summaries, folders] = await Promise.all([listConversations(), listFolders()]);

  return <InboxView conversations={summaries} folders={folders} initialConversationId={initialConversationId ?? null} />;
}
