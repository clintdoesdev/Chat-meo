"use client";

import { createPortal } from "react-dom";
import { NODE_KIND_META, type FlowNodeKind } from "@/lib/flow-types";

export function DragGhost({ kind, x, y }: { kind: FlowNodeKind; x: number; y: number }) {
  const meta = NODE_KIND_META[kind];
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="pointer-events-none fixed z-[95] flex items-center gap-2 rounded-control border border-accent/50 bg-surface px-3 py-2.5 text-[13px] font-medium text-text shadow-pop"
      style={{ left: x + 14, top: y + 14 }}
    >
      <i className="h-2 w-2 flex-shrink-0 rounded-[3px]" style={{ background: meta.color }} />
      {meta.label}
    </div>,
    document.body,
  );
}
