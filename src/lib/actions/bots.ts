"use server";

import { revalidatePath } from "next/cache";
import { SESSION_ENDED_PATH } from "@/lib/auth-redirect";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isValidHexColor } from "@/lib/color";
import { prisma } from "@/lib/prisma";

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return base || "bot";
}

export async function createBot(formData: FormData): Promise<{ error: string | null; slug?: string }> {
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give your bot a name." };

  const primaryColor = String(formData.get("primaryColor") ?? "").trim();
  if (primaryColor && !isValidHexColor(primaryColor)) {
    return { error: "Color must be a hex value like #FF5C16." };
  }

  const welcomeMessage = String(formData.get("welcomeMessage") ?? "").trim();

  const slug = await uniqueSlug(name);

  await prisma.bot.create({
    data: {
      userId: session.user.id,
      name,
      slug,
      ...(primaryColor ? { primaryColor } : {}),
      ...(welcomeMessage ? { welcomeMessage } : {}),
    },
  });

  revalidatePath("/app");
  revalidatePath("/app/studio");
  return { error: null, slug };
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  let slug = base;
  let suffix = 1;
  while (await prisma.bot.findUnique({ where: { slug } })) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
  return slug;
}

/**
 * Copies a bot the signed-in user owns: its look, its latest flow (with the AI nodes' knowledge
 * documents). The copy always starts as an unpublished draft with no conversations and its own
 * chat link — nothing about it is live until its owner publishes it.
 */
export async function duplicateBot(botId: string): Promise<{ error: string | null; slug?: string }> {
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const source = await prisma.bot.findUnique({
    where: { id: botId },
    include: {
      flows: { orderBy: { updatedAt: "desc" }, take: 1, include: { documents: true } },
    },
  });
  if (!source || source.userId !== session.user.id) return { error: "Bot not found." };

  const name = `${source.name} copy`.slice(0, 80);
  const slug = await uniqueSlug(name);
  const flow = source.flows[0];

  await prisma.bot.create({
    data: {
      userId: session.user.id,
      name,
      slug,
      primaryColor: source.primaryColor,
      avatarUrl: source.avatarUrl,
      theme: source.theme,
      chatAppearance: source.chatAppearance,
      welcomeMessage: source.welcomeMessage,
      widgetPosition: source.widgetPosition,
      studioAutosave: source.studioAutosave,
      ...(flow
        ? {
            flows: {
              create: {
                name: flow.name,
                graph: flow.graph as object,
                isActive: true,
                documents: {
                  create: flow.documents.map((document) => ({
                    nodeId: document.nodeId,
                    fileName: document.fileName,
                    content: document.content,
                    charCount: document.charCount,
                  })),
                },
              },
            },
          }
        : {}),
    },
  });

  revalidatePath("/app");
  revalidatePath("/app/studio");
  return { error: null, slug };
}

export async function deleteBot(formData: FormData) {
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const botId = String(formData.get("botId") ?? "");
  if (!botId) return;

  await prisma.bot.deleteMany({
    where: { id: botId, userId: session.user.id },
  });

  revalidatePath("/app");
  revalidatePath("/app/studio");
}
