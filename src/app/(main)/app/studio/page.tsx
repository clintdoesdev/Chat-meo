import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { CreateBotButton } from "@/components/app/create-bot-modal";
import { FlowPickerCard } from "@/components/app/flow-picker-card";
import { MeoMark } from "@/components/meo-mark";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Studio — Chatmeo",
};

export default async function StudioPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin");

  const bots = await prisma.bot.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      avatarUrl: true,
      _count: { select: { conversations: true } },
    },
  });

  if (bots.length === 1) {
    redirect(`/app/studio/${bots[0].slug}`);
  }

  if (bots.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <MeoMark size={40} />
        <h1 className="text-lg font-bold">No bots yet</h1>
        <p className="max-w-[36ch] text-sm text-muted">
          Create a bot from the Overview page before opening the Flow Studio.
        </p>
        <Link
          href="/app"
          className="mt-2 rounded-full bg-grad-orange px-5 py-2 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_8px_24px_-8px_rgba(255,92,22,.6)]"
        >
          Go to Overview
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-1 text-[22px] font-bold tracking-tight min-[760px]:hidden">Studio</h1>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-bold tracking-tight">Your flows</h2>
          <p className="text-[12.5px] text-muted">
            Pick a bot to open its flow. Right-click (or long-press on mobile) a card to delete it.
          </p>
        </div>
        <CreateBotButton />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 min-[1000px]:grid-cols-3 min-[1300px]:grid-cols-4">
        {bots.map((bot, index) => (
          <FlowPickerCard
            key={bot.id}
            index={index}
            bot={{ ...bot, conversationCount: bot._count.conversations }}
          />
        ))}
      </div>
    </div>
  );
}
