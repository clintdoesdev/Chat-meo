import { Headset, GitBranch, Link2, MessageCircleQuestion, MessageSquare, SendHorizontal, Sparkles, Split, UserRoundX, Webhook, type LucideIcon } from "lucide-react";
import type { FlowNodeKind } from "@/lib/flow-types";

/** Maps each flow node kind to its palette/canvas icon — kept apart from flow-types.ts, which
 * stays framework/UI-free since the engine also imports from it. */
export const NODE_KIND_ICON: Record<FlowNodeKind, LucideIcon> = {
  start: MessageSquare,
  message: MessageSquare,
  ai: Sparkles,
  reply: SendHorizontal,
  condition: GitBranch,
  capture: MessageCircleQuestion,
  webhook: Webhook,
  handoff: Headset,
  silentHandoff: UserRoundX,
  link: Link2,
  logic: Split,
};
