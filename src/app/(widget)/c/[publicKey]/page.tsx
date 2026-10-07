import type { Metadata, Viewport } from "next";
import { ChatErrorScreen, ChatPage } from "@/components/widget/chat-page";
import { getPublicBot } from "@/lib/chat/public-bot";

type Props = {
  params: Promise<{ publicKey: string }>;
  searchParams: Promise<{ v?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { publicKey } = await params;
  const { v: visitorId } = await searchParams;
  const bot = await getPublicBot(publicKey);
  if (!bot) return { title: "Chat" };

  const base = `/c/${encodeURIComponent(publicKey)}`;
  return {
    title: bot.name,
    description: `Chat with ${bot.name}`,
    manifest: visitorId ? `${base}/manifest.webmanifest?v=${encodeURIComponent(visitorId)}` : `${base}/manifest.webmanifest`,
    icons: { icon: `${base}/icon/96`, apple: `${base}/icon/180` },
    // iOS "Add to Home Screen" — opens full-screen like a native app, which is also the only way
    // iOS lets a web page receive push notifications at all.
    appleWebApp: { capable: true, title: bot.name, statusBarStyle: "black-translucent" },
    // Next only emits the newer unprefixed tag; older iOS versions still look for this one.
    other: { "apple-mobile-web-app-capable": "yes" },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { publicKey } = await params;
  const bot = await getPublicBot(publicKey);
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    interactiveWidget: "resizes-content",
    themeColor: bot?.primaryColor ?? "#FF5C16",
  };
}

/**
 * The customer chat *app*: a full-screen chat with one bot that customers can install to their
 * home screen and get notified on when a human replies. Shared as the bot's "Customer chat app"
 * link (bot settings), and opened from the embedded widget's "Get notified" link with the
 * visitor's id in `?v=` so the conversation carries over.
 */
export default async function CustomerChatAppPage({ params, searchParams }: Props) {
  const { publicKey } = await params;
  const { v: visitorId } = await searchParams;

  const bot = await getPublicBot(publicKey);
  if (!bot) return <ChatErrorScreen message="This chat isn't available." />;

  return <ChatPage bot={bot} publicKey={publicKey} visitorId={visitorId || null} mode="app" />;
}
