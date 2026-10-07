import type { Metadata } from "next";
import { ChatErrorScreen, ChatPage } from "@/components/widget/chat-page";
import { getPublicBot } from "@/lib/chat/public-bot";

export const metadata: Metadata = {
  title: "Chat",
};

/** The iframe the embed loader (public/widget.js) opens on a seller's site. */
export default async function WidgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicKey: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { publicKey } = await params;
  const { v: visitorId } = await searchParams;

  const bot = await getPublicBot(publicKey);
  if (!bot) return <ChatErrorScreen message="This chat isn't available." />;

  return <ChatPage bot={bot} publicKey={publicKey} visitorId={visitorId || null} mode="embed" />;
}
