import { NextResponse, type NextRequest } from "next/server";
import { parseIconSize, renderAppIcon } from "@/lib/app-icon";

/** Chatmeo's own app icon — the installed dashboard app and seller notifications. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ size: string }> }) {
  const size = parseIconSize((await params).size);
  if (!size) return new NextResponse("Not found", { status: 404 });
  return renderAppIcon(size, { color: "#FF5C16", avatarUrl: null });
}
