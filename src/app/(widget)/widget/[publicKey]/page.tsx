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
  searchParams: Promise<{ v?: string; preview?: string }>;
}) {
  const { publicKey } = await params;
  const { v: visitorId, preview } = await searchParams;

  const bot = await getPublicBot(publicKey);
  if (!bot) return <ChatErrorScreen message="This chat isn't available." />;

  // `?preview=1` is the bot settings "Live preview": it talks to /api/chat/preview, which only
  // the signed-in owner can use and which never stores anything.
  return (
    <ChatPage bot={bot} publicKey={publicKey} visitorId={preview ? null : visitorId || null} mode={preview ? "preview" : "embed"} />
  );
}
