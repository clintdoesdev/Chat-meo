import { NodeInfoButton } from "@/components/studio/node-info-button";
import { NODE_KIND_ICON } from "@/components/studio/node-icons";
import { usePaletteDragHandle, type PaletteDragCallbacks } from "@/components/studio/use-palette-drag-handle";
import { PALETTE_KINDS } from "@/lib/flow-types";

function PaletteChip({ meta, callbacks }: { meta: (typeof PALETTE_KINDS)[number]; callbacks: PaletteDragCallbacks }) {
  const handlers = usePaletteDragHandle(meta.kind, callbacks);
  const Icon = NODE_KIND_ICON[meta.kind];

  return (
    <div
      {...handlers}
      className="group flex cursor-grab select-none items-center gap-2.5 rounded-control border border-transparent px-2 py-1.5 text-[13px] font-medium transition-colors hover:border-line hover:bg-surface-2 active:cursor-grabbing"
    >
      <span
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px]"
        style={{ background: `color-mix(in srgb, ${meta.color} 16%, transparent)`, color: meta.color }}
      >
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1 truncate">{meta.label}</span>
      <NodeInfoButton label={meta.label} description={meta.description} />
    </div>
  );
}

/** The list of node kinds down the left of the editor (wide screens): drag one onto the canvas.
 * Phones get the "+" button and a picker sheet instead — see mobile-node-picker.tsx. */
export function NodePalette({ dragCallbacks }: { dragCallbacks: PaletteDragCallbacks }) {
  return (
    <aside className="scroll-thin hidden w-[232px] flex-shrink-0 flex-col overflow-y-auto border-r border-line bg-surface p-3 min-[1020px]:flex">
      <div className="mb-2 px-2">
        <div className="text-[13px] font-semibold">Nodes</div>
        <div className="text-[12px] text-faint">Drag onto the canvas</div>
      </div>
      <div className="flex flex-col gap-0.5">
        {PALETTE_KINDS.map((meta) => (
          <PaletteChip key={meta.kind} meta={meta} callbacks={dragCallbacks} />
        ))}
      </div>
    </aside>
  );
}
