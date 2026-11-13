import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type PublicBot = {
  botId: string;
  name: string;
  live: boolean;
  primaryColor: string;
  theme: "DEFAULT" | "TELEGRAM";
  chatAppearance: "AUTO" | "LIGHT" | "DARK";
  avatarUrl: string | null;
  welcomeMessage: string | null;
};

/** Everything the public chat surfaces (the iframe widget, the installable /c/[publicKey] app,
 * its manifest and icons) show about a bot, looked up by its public key. Deduped per request via
 * React's cache() — the /c page's generateMetadata, generateViewport and body all call it. */
export const getPublicBot = cache(async (publicKey: string): Promise<PublicBot | null> => {
  const apiKey = await prisma.botApiKey.findUnique({
    where: { publicKey },
    select: {
      bot: {
        select: {
          id: true,
          name: true,
          status: true,
          primaryColor: true,
          theme: true,
          chatAppearance: true,
          avatarUrl: true,
          welcomeMessage: true,
          pythonBot: { select: { enabled: true } },
        },
      },
    },
  });
  if (!apiKey) return null;
  const { bot } = apiKey;
  return {
    botId: bot.id,
    name: bot.name,
    // Same publish rule as resolveBotAccess (src/lib/chat/run-turn.ts): Python Bot mode's own
    // toggle counts as published even if the Flow canvas never was.
    live: bot.status === "LIVE" || bot.pythonBot?.enabled === true,
    primaryColor: bot.primaryColor,
    theme: bot.theme,
    chatAppearance: bot.chatAppearance,
    avatarUrl: bot.avatarUrl,
    welcomeMessage: bot.welcomeMessage,
  };
});
