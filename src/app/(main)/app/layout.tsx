import { redirect } from "next/navigation";
import { SESSION_ENDED_PATH } from "@/lib/auth-redirect";
import { auth } from "@/auth";
import { AppShell } from "@/components/app/app-shell";
import { prisma } from "@/lib/prisma";

const MAX_NOTIFICATIONS = 8;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect(SESSION_ENDED_PATH);

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, image: true, emailVerified: true, notificationsReadAt: true },
  });
  if (!dbUser) redirect(SESSION_ENDED_PATH);
  if (!dbUser.emailVerified) redirect("/verify-email");

  // Conversations a bot handed to a human are this app's notifications — the one thing that
  // needs the owner's attention without them going and checking the Inbox themselves.
  const waitingWhere = { status: "HANDOFF" as const, archived: false, bot: { userId: session.user.id } };
  const [handoffConversations, waitingCount] = await Promise.all([
    prisma.conversation.findMany({
      where: waitingWhere,
      orderBy: { createdAt: "desc" },
      take: MAX_NOTIFICATIONS,
      select: { id: true, visitorId: true, createdAt: true, bot: { select: { name: true } } },
    }),
    prisma.conversation.count({ where: waitingWhere }),
  ]);

  const readAt = dbUser.notificationsReadAt;
  const notifications = handoffConversations.map((c) => ({
    id: c.id,
    botName: c.bot.name,
    visitorId: c.visitorId,
    createdAt: c.createdAt.toISOString(),
    read: readAt !== null && c.createdAt <= readAt,
  }));

  return (
    <AppShell
      user={{ name: dbUser.name, email: dbUser.email, image: dbUser.image }}
      notifications={notifications}
      waitingCount={waitingCount}
    >
      {children}
    </AppShell>
  );
}
