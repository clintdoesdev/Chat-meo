"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { saveFlowForUser } from "@/lib/flow-queries";
import { prisma } from "@/lib/prisma";

/** Deliberately does NOT call revalidatePath for the Studio route itself: this fires on every
 * autosave (as often as every ~1.2s while actively editing), and revalidating the currently
 * mounted route from inside a Server Action forces Next.js to refetch and re-push this page's
 * Server Component props into the live-editing canvas — a disruptive, pointless refresh, since
 * the client's nodes/edges state already reflects everything that was just saved. */
export async function saveFlow(
  botId: string,
  flowId: string,
  graph: unknown,
): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user) return { error: "Not signed in." };

  try {
    return await saveFlowForUser(session.user.id, botId, flowId, graph);
  } catch (error) {
    console.error("[actions/flow] saveFlow failed", error);
    return { error: "Couldn't save — a temporary connection issue. Your changes are still local." };
  }
}

export async function updateStudioAutosave(
  botId: string,
  enabled: boolean,
): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user) return { error: "Not signed in." };

  try {
    const bot = await prisma.bot.findUnique({ where: { id: botId }, select: { userId: true } });
    if (!bot || bot.userId !== session.user.id) return { error: "Bot not found." };

    await prisma.bot.update({ where: { id: botId }, data: { studioAutosave: enabled } });
    return { error: null };
  } catch (error) {
    console.error("[actions/flow] updateStudioAutosave failed", error);
    return { error: "Couldn't update the save setting." };
  }
}

export async function publishFlow(botId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user) return { error: "Not signed in." };

  try {
    const bot = await prisma.bot.findUnique({
      where: { id: botId },
      select: { userId: true },
    });
    if (!bot || bot.userId !== session.user.id) {
      return { error: "Bot not found." };
    }

    await prisma.$transaction([
      prisma.bot.update({ where: { id: botId }, data: { status: "LIVE" } }),
      prisma.flow.updateMany({ where: { botId }, data: { isActive: true } }),
    ]);

    // The dashboard's bot list (a different, not-currently-mounted route) does need to pick up
    // the new LIVE status — unlike Studio's own route, refreshing it here doesn't interrupt an
    // actively-editing canvas.
    revalidatePath("/app");
    return { error: null };
  } catch (error) {
    console.error("[actions/flow] publishFlow failed", error);
    return { error: "Couldn't publish — please try again." };
  }
}

/** Takes a published bot offline again: its widget and chat link show "This bot isn't live yet"
 * until it's published once more. Nothing is deleted — the flow, settings and past conversations
 * all stay as they are. (A bot running in Python Bot mode stays reachable through that.) */
export async function unpublishFlow(botId: string): Promise<{ error: string | null }> {
  const session = await auth();
  if (!session?.user) return { error: "Not signed in." };

  try {
    const result = await prisma.bot.updateMany({ where: { id: botId, userId: session.user.id }, data: { status: "DRAFT" } });
    if (result.count === 0) return { error: "Bot not found." };
    revalidatePath("/app");
    revalidatePath("/app/studio");
    return { error: null };
  } catch (error) {
    console.error("[actions/flow] unpublishFlow failed", error);
    return { error: "Couldn't take the bot offline — please try again." };
  }
}
