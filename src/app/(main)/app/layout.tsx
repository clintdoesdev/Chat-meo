import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Sidebar } from "@/components/app/sidebar";
import { TopBar } from "@/components/app/top-bar";

const MAX_NOTIFICATIONS = 8;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/signin");

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { emailVerified: true, notificationsReadAt: true },
  });
  if (!dbUser) redirect("/signin");
  if (!dbUser.emailVerified) redirect("/verify-email");

  // "Needs a human" conversations double as this app's only notification source for now —
  // they're the one thing that genuinely needs the owner's attention without them going and
  // checking the Inbox themselves.
  const handoffConversations = await prisma.conversation.findMany({
    where: { status: "HANDOFF", bot: { userId: session.user.id } },
    orderBy: { createdAt: "desc" },
    take: MAX_NOTIFICATIONS,
    select: { id: true, visitorId: true, createdAt: true, bot: { select: { name: true } } },
  });

  const readAt = dbUser.notificationsReadAt;
  const notifications = handoffConversations.map((c) => ({
    id: c.id,
    botName: c.bot.name,
    visitorId: c.visitorId,
    createdAt: c.createdAt.toISOString(),
    read: readAt !== null && c.createdAt <= readAt,
  }));

  return (
    // Desktop: dark sidebar rail + one big rounded main panel (header row, then the page);
    // phones: top logo bar, page, bottom tab bar.
    <div className="min-h-screen min-[760px]:flex min-[760px]:p-3 min-[760px]:pl-0">
      <Sidebar />
      <div className="min-w-0 flex-1 min-[760px]:min-h-[calc(100vh-24px)] min-[760px]:rounded-[32px] min-[760px]:border min-[760px]:border-line min-[760px]:bg-[#101010]">
        <TopBar
          name={session.user.name ?? ""}
          email={session.user.email ?? ""}
          notifications={notifications}
        />
        <main className="mx-auto max-w-[1240px] px-[22px] pb-24 pt-[26px] min-[760px]:px-8 min-[760px]:pb-10 min-[760px]:pt-5">
          {children}
        </main>
      </div>
    </div>
  );
}
