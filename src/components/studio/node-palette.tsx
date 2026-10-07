import { NodeInfoButton } from "@/components/studio/node-info-button";
import { NODE_KIND_ICON } from "@/components/studio/node-icons";
import { usePaletteDragHandle, type PaletteDragCallbacks } from "@/components/studio/use-palette-drag-handle";
import { PALETTE_KINDS } from "@/lib/flow-types";

function PaletteChip({
  meta,
  callbacks,
}: {
  meta: (typeof PALETTE_KINDS)[number];
  callbacks: PaletteDragCallbacks;
}) {
  const handlers = usePaletteDragHandle(meta.kind, callbacks);
  const Icon = NODE_KIND_ICON[meta.kind];

  return (
    <div
      {...handlers}
      className="flex shrink-0 cursor-grab touch-pan-x items-center gap-3 whitespace-nowrap rounded-2xl
        bg-white/[.03] px-2.5 py-2 text-[13.5px] font-semibold transition select-none
        hover:bg-white/[.06] active:cursor-grabbing
        min-[1020px]:mb-1.5 min-[1020px]:touch-auto min-[1020px]:whitespace-normal min-[1020px]:hover:translate-x-0.5"
    >
      <span
        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[12px] ring-1 ring-white/10"
        style={{ background: `${meta.color}22`, color: meta.color }}
      >
        <Icon size={16} />
      </span>
      <span className="flex-1">{meta.label}</span>
      <NodeInfoButton label={meta.label} description={meta.description} />
    </div>
  );
}

export function NodePalette({ dragCallbacks }: { dragCallbacks: PaletteDragCallbacks }) {
  return (
    <aside
      className="hidden shrink-0 gap-2 rounded-[26px] border border-line bg-card p-3
        min-[1020px]:flex min-[1020px]:w-[236px] min-[1020px]:flex-col min-[1020px]:gap-0 min-[1020px]:overflow-y-auto
        min-[1020px]:overflow-x-hidden min-[1020px]:p-4"
    >
      <div className="hidden shrink-0 min-[1020px]:mb-3 min-[1020px]:block">
        <div className="text-[17px] font-bold tracking-tight">Nodes</div>
        <div className="text-[12px] text-muted">Drag onto the canvas</div>
      </div>
      {PALETTE_KINDS.map((meta) => (
        <PaletteChip key={meta.kind} meta={meta} callbacks={dragCallbacks} />
      ))}
    </aside>
  );
}
