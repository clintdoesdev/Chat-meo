import type { DayPoint } from "@/lib/admin/queries";

function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** One series of daily counts as thin bars, with a hover readout per day. */
export function DayBars({ title, total, points, unit }: { title: string; total: number; points: DayPoint[]; unit: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const mid = Math.ceil(max / 2);

  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13.5px] font-semibold">{title}</h2>
        <span className="text-[12.5px] text-muted tabular-nums">
          {total.toLocaleString()} in {points.length} days
        </span>
      </div>

      <div className="mt-4 flex gap-2">
        <div className="flex h-36 flex-col justify-between py-0 text-right text-[11px] text-faint tabular-nums" aria-hidden="true">
          <span>{max}</span>
          <span>{mid === max ? "" : mid}</span>
          <span>0</span>
        </div>
        <div className="relative h-36 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            <div className="border-t border-line" />
            <div className="border-t border-line" />
            <div className="border-t border-line-strong" />
          </div>
          <ol className="absolute inset-0 flex items-end gap-[2px]" aria-label={title}>
            {points.map((point) => {
              const height = point.value === 0 ? 0 : Math.max(3, (point.value / max) * 100);
              const label = `${formatDay(point.day)}: ${point.value.toLocaleString()} ${unit}`;
              return (
                <li key={point.day} className="group relative flex h-full flex-1 items-end" aria-label={label}>
                  <div className="w-full rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-80" style={{ height: `${height}%` }} />
                  <div className="absolute inset-0 rounded-sm group-hover:bg-text/5" />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-line-strong bg-surface-3 px-2 py-1 text-[11.5px] text-text shadow-pop group-hover:block">
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="mt-1.5 flex justify-between pl-7 text-[11px] text-faint" aria-hidden="true">
        <span>{points[0] && formatDay(points[0].day)}</span>
        <span>Today</span>
      </div>
    </section>
  );
}
