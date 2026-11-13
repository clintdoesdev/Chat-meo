"use client";

import { Plus, X } from "lucide-react";
import { NodeInfoButton } from "@/components/studio/node-info-button";
import { NODE_KIND_ICON } from "@/components/studio/node-icons";
import { PALETTE_KINDS, type FlowNodeKind } from "@/lib/flow-types";

/** Mobile-only replacement for the drag-a-chip-onto-the-canvas palette: dragging a small
 * target precisely onto a canvas is fiddly on a touchscreen, and the chip strip itself has
 * nowhere to put seven options without overflowing. Tapping + opens a sheet instead — tap a
 * kind, it's added straight onto the canvas. */
export function MobileAddNodeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Add node"
      className="absolute bottom-4 right-4 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-ink shadow-pop transition active:scale-95 min-[1020px]:hidden"
    >
      <Plus size={20} />
    </button>
  );
}

export function MobileNodePickerSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (kind: FlowNodeKind) => void;
}) {
  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-[75] bg-overlay transition-opacity duration-200 min-[1020px]:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add a node"
        className={`fixed inset-x-0 bottom-0 z-[80] max-h-[80dvh] overflow-y-auto rounded-t-modal border-t border-line bg-surface p-4
          pb-[calc(env(safe-area-inset-bottom)+16px)] min-[1020px]:hidden ${
            open
              ? "visible translate-y-0 shadow-pop [transition:transform_.3s_ease-out]"
              : "invisible translate-y-full [transition:transform_.3s_ease-out,visibility_0s_.3s]"
          }`}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="h-1 w-9 rounded-full bg-text/15" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-3 hover:text-text"
          >
            <X size={16} />
          </button>
        </div>

        <h3 className="mb-3 text-sm font-semibold">Add a node</h3>

        <div className="grid grid-cols-2 gap-2.5">
          {PALETTE_KINDS.map((meta) => {
            const Icon = NODE_KIND_ICON[meta.kind];
            return (
              <div
                key={meta.kind}
                role="button"
                tabIndex={0}
                onClick={() => onSelect(meta.kind)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(meta.kind);
                  }
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-control border border-line-strong bg-surface-2 p-3 text-left transition active:scale-[0.97] hover:border-accent/60"
              >
                <span
                  className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[9px]"
                  style={{ background: `color-mix(in srgb, ${meta.color} 16%, transparent)`, color: meta.color }}
                >
                  <Icon size={15} />
                </span>
                <span className="flex-1 text-[13px] font-medium">{meta.label}</span>
                <NodeInfoButton label={meta.label} description={meta.description} />
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
