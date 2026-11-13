"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import { useReactFlow, useStore } from "@xyflow/react";

export function ZoomPill() {
  const { zoomIn, zoomOut } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);

  return (
    <div className="absolute bottom-4 left-4 z-10 flex items-center gap-0.5 rounded-control border border-line-strong bg-surface p-0.5 shadow-pop">
      <button
        type="button"
        onClick={() => zoomOut({ duration: 150 })}
        aria-label="Zoom out"
        className="flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface-3 hover:text-text"
      >
        <ZoomOut size={14} />
      </button>
      <span className="w-10 select-none text-center text-[12px] font-medium tabular-nums text-muted">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => zoomIn({ duration: 150 })}
        aria-label="Zoom in"
        className="flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface-3 hover:text-text"
      >
        <ZoomIn size={14} />
      </button>
    </div>
  );
}
