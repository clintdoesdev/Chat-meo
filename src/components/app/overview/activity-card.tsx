"use client";

import { useMemo, useRef, useState } from "react";
import { Segmented } from "@/components/ui/segmented";

const RANGES = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

type RangeValue = (typeof RANGES)[number]["value"];

const WIDTH = 640;
const HEIGHT = 190;
const PAD_TOP = 16;
const PAD_BOTTOM = 8;

/** Catmull-Rom → cubic Bézier, so the line reads as a smooth trend rather than a zig-zag. */
function smoothPath(points: [number, number][]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = Math.min(HEIGHT - PAD_BOTTOM, p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = Math.min(HEIGHT - PAD_BOTTOM, p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function dayLabel(daysAgo: number): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return new Date(Date.now() - daysAgo * 86_400_000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Conversations started per day over the chosen range: the total as the headline number, a
 * smooth area chart of the daily counts, and a tooltip with the exact figure for the day under
 * the pointer (or finger).
 */
export function ActivityCard({
  daily90,
}: {
  /** Conversations started per day, last 90 days, oldest first. */
  daily90: number[];
}) {
  const [range, setRange] = useState<RangeValue>("30");
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const days = Number(range);

  const series = useMemo(() => daily90.slice(-days), [daily90, days]);
  const total = series.reduce((sum, value) => sum + value, 0);
  const previous = daily90.slice(-days * 2, -days).reduce((sum, value) => sum + value, 0);
  const change = days * 2 <= daily90.length && previous > 0 ? Math.round(((total - previous) / previous) * 100) : null;

  const max = Math.max(1, ...series);
  const step = series.length > 1 ? WIDTH / (series.length - 1) : WIDTH;
  const points: [number, number][] = series.map((value, index) => [index * step, PAD_TOP + (1 - value / max) * (HEIGHT - PAD_TOP - PAD_BOTTOM)]);
  const line = smoothPath(points);
  const area = points.length ? `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z` : "";
  const activePoint = hover === null ? null : points[hover];

  function pick(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || series.length === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHover(Math.round(ratio * (series.length - 1)));
  }

  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-medium text-muted">Conversations started</h3>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums">{total.toLocaleString()}</span>
            {change !== null && (
              <span className={`text-[12.5px] font-medium ${change >= 0 ? "text-ok" : "text-bad"}`} title={`Compared with the ${days} days before`}>
                {change >= 0 ? "+" : ""}
                {change}%
              </span>
            )}
          </div>
        </div>
        <Segmented
          label="Chart range"
          size="sm"
          value={range}
          onChange={(value) => {
            setRange(value);
            setHover(null);
          }}
          options={RANGES.map((option) => ({ value: option.value, label: option.label }))}
        />
      </div>

      <div className="relative mt-5">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="block h-[190px] w-full touch-none"
          onPointerMove={(event) => pick(event.clientX)}
          onPointerDown={(event) => pick(event.clientX)}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`Conversations started per day, last ${days} days. ${total} in total.`}
        >
          <defs>
            <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={WIDTH}
              y1={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
              y2={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
              stroke="var(--color-line)"
              strokeDasharray={fraction === 1 ? undefined : "3 5"}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#activity-fill)" />
          <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          {activePoint && (
            <line
              x1={activePoint[0]}
              x2={activePoint[0]}
              y1={PAD_TOP}
              y2={HEIGHT}
              stroke="var(--color-line-strong)"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {activePoint && hover !== null && (
          <>
            <span
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
              style={{ left: `${(activePoint[0] / WIDTH) * 100}%`, top: `${activePoint[1]}px` }}
            />
            <span
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-control border border-line-strong bg-surface-2 px-2.5 py-1.5 text-[12px] shadow-pop"
              style={{
                left: `clamp(64px, ${(activePoint[0] / WIDTH) * 100}%, calc(100% - 64px))`,
                top: `${Math.max(0, activePoint[1] - 46)}px`,
              }}
            >
              <span className="font-semibold tabular-nums">{series[hover].toLocaleString()}</span>
              <span className="text-muted"> · {dayLabel(series.length - 1 - hover)}</span>
            </span>
          </>
        )}
        <div className="mt-2 flex justify-between text-[11.5px] text-faint">
          <span>{days} days ago</span>
          <span>Today</span>
        </div>
      </div>
    </section>
  );
}
