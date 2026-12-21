import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sendTestPush } from "@/lib/push/send";

/** Push delivery diagnostic, called from Settings → Notifications' "Send test notification" row. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

  try {
    const diagnostics = await sendTestPush(session.user.id);
    return NextResponse.json(diagnostics);
  } catch (error) {
    console.error("[push] /api/push/test threw", { userId: session.user.id, error });
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: `Test push threw: ${message}` }, { status: 500 });
  }
}
