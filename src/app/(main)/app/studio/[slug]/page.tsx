import { notFound, redirect } from "next/navigation";
import { SESSION_ENDED_PATH } from "@/lib/auth-redirect";
import { auth } from "@/auth";
import { ErrorBoundary } from "@/components/error-boundary";
import { MeoMark } from "@/components/meo-mark";
import { buttonClass } from "@/components/ui/button";
import { StudioEditor } from "@/components/studio/studio-editor";
import { parseFlowGraph } from "@/lib/flow-schema";
import { defaultFlowGraph } from "@/lib/flow-types";
import { prisma } from "@/lib/prisma";

export default async function StudioBotPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await auth();
  if (!session?.user) redirect(SESSION_ENDED_PATH);

  const bot = await prisma.bot.findUnique({
    where: { slug },
    include: { flows: { orderBy: { updatedAt: "desc" }, take: 1 } },
  });

  if (!bot || bot.userId !== session.user.id) {
    notFound();
  }

  let flow = bot.flows[0];
  if (!flow) {
    flow = await prisma.flow.create({
      data: {
        botId: bot.id,
        name: "Main flow",
        graph: defaultFlowGraph() as object,
        isActive: true,
      },
    });
  }

  const graph = parseFlowGraph(flow.graph) ?? defaultFlowGraph();

  return (
    <ErrorBoundary
      label="Studio canvas"
      wrapperClassName="flex min-h-[60dvh] flex-col items-center justify-center gap-2 px-6 text-center"
      retryButtonClassName={buttonClass({ variant: "primary", className: "mt-3" })}
      fallback={
        <>
          <MeoMark size={40} />
          <h1 className="mt-2 text-[17px] font-semibold">Something went wrong</h1>
          <p className="max-w-[40ch] text-[14px] leading-relaxed text-muted">
            The Studio hit a snag showing this flow. Your saved changes are safe — try again, or refresh the page.
          </p>
        </>
      }
    >
      <StudioEditor
        bot={{
          id: bot.id,
          name: bot.name,
          slug: bot.slug,
          status: bot.status,
          studioAutosave: bot.studioAutosave,
        }}
        flowId={flow.id}
        initialGraph={graph}
      />
    </ErrorBoundary>
  );
}
