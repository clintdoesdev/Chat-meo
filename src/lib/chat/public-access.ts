import { NextResponse, type NextRequest } from "next/server";
import { corsHeaders } from "@/lib/chat/cors";
import { isChatRequestAllowed, isOwnHost, resolveEmbedHostname } from "@/lib/chat/origin-check";
import { resolveBotAccess, type BotAccess } from "@/lib/chat/run-turn";
import { chatRateLimiter } from "@/lib/rate-limit";

/** The checks every public chat endpoint makes before touching a conversation: the bot exists and
 * is live, the embedding site is allowed (see origin-check.ts), and this visitor isn't over the
 * rate limit for `bucket`. Returns the error response to send, or the bot's access info. */
export async function checkPublicChatAccess(
  request: NextRequest,
  botPublicKey: string,
  visitorId: string,
  bucket: string,
): Promise<{ response: NextResponse } | { access: BotAccess; cors: HeadersInit }> {
  const cors = corsHeaders(request.headers.get("origin"));
  const access = await resolveBotAccess(botPublicKey);
  if (!access || !access.live) {
    return { response: NextResponse.json({ error: "Bot not found." }, { status: 404, headers: cors }) };
  }
  const embedHost = resolveEmbedHostname(request);
  if (!isOwnHost(embedHost, request) && !isChatRequestAllowed(embedHost, access)) {
    return { response: NextResponse.json({ error: "Origin not allowed." }, { status: 403, headers: cors }) };
  }
  if (!(await chatRateLimiter.consume(`${bucket}:${visitorId}`))) {
    return { response: NextResponse.json({ error: "Too many requests." }, { status: 429, headers: cors }) };
  }
  return { access, cors };
}
