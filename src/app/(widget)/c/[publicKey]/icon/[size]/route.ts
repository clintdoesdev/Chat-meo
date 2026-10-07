import { NextResponse, type NextRequest } from "next/server";
import { parseIconSize, renderAppIcon } from "@/lib/app-icon";
import { getPublicBot } from "@/lib/chat/public-bot";

/** The customer chat app's icon — home screen, splash screen, and notification icon. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ publicKey: string; size: string }> }) {
  const { publicKey, size: rawSize } = await params;
  const size = parseIconSize(rawSize);
  if (!size) return new NextResponse("Not found", { status: 404 });

  const bot = await getPublicBot(publicKey);
  return renderAppIcon(size, { color: bot?.primaryColor ?? "#FF5C16", avatarUrl: bot?.avatarUrl ?? null });
}
