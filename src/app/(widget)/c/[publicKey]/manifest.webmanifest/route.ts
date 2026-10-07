import { NextResponse, type NextRequest } from "next/server";
import { getPublicBot } from "@/lib/chat/public-bot";

/**
 * Per-bot Web App Manifest — what makes /c/[publicKey] installable as its own app ("Add to Home
 * screen" / "Install app"), named and iconed after the bot rather than Chatmeo.
 *
 * `scope` is `/c/<key>` with no trailing slash on purpose: the page itself lives at exactly that
 * path (Next.js redirects a trailing slash away), and a scope of `/c/<key>/` would leave the
 * start page outside its own app, so it would open in a browser tab instead of standalone.
 *
 * `?v=<visitorId>` is carried into start_url when the page passes it: on iOS an installed web app
 * gets storage separate from Safari's, so the visitor id has to ride along in the URL or the
 * installed app would open a brand-new, empty conversation.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ publicKey: string }> }) {
  const { publicKey } = await params;
  const bot = await getPublicBot(publicKey);
  if (!bot) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const base = `/c/${encodeURIComponent(publicKey)}`;
  const visitorId = request.nextUrl.searchParams.get("v");
  const startUrl = visitorId ? `${base}?v=${encodeURIComponent(visitorId)}&source=pwa` : `${base}?source=pwa`;

  const manifest = {
    id: base,
    name: bot.name,
    short_name: bot.name.length > 12 ? bot.name.slice(0, 12).trim() : bot.name,
    description: `Chat with ${bot.name}`,
    start_url: startUrl,
    scope: base,
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0b",
    theme_color: bot.primaryColor,
    icons: [
      { src: `${base}/icon/192`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${base}/icon/512`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${base}/icon/192`, sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: `${base}/icon/512`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };

  return NextResponse.json(manifest, {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
