import { TriangleAlert, X } from "lucide-react";

/** What still needs fixing in the flow, summarised across the top of the canvas. Each affected
 * node also carries its own warning badge. */
export function ValidationBanner({ issues, onDismiss }: { issues: string[]; onDismiss: () => void }) {
  if (issues.length === 0) return null;

  return (
    <div
      role="status"
      className="absolute left-1/2 top-3 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-start gap-2.5 rounded-control border border-warn/40 bg-surface px-3 py-2 text-[12.5px] text-text shadow-pop"
    >
      <TriangleAlert size={15} className="mt-0.5 flex-shrink-0 text-warn" />
      <p className="leading-snug">{issues.join(" · ")}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-mr-1 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-3 hover:text-text"
      >
        <X size={13} />
      </button>
    </div>
  );
}
