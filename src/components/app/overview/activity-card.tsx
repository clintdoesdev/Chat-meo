"use client";

import { useMemo, useRef, useState } from "react";

const RANGES = [
  { id: "7D", days: 7 },
  { id: "30D", days: 30 },
  { id: "90D", days: 90 },
] as const;

const WIDTH = 640;
const HEIGHT = 170;
const PAD_TOP = 18;
const PAD_BOTTOM = 6;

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
  const date = new Date(Date.now() - daysAgo * 86_400_000);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * The Overview's headline card (the reference's "Portfolio balance"): conversations started in
 * the selected range as the big number, a smooth area chart of the daily counts, range tabs, and
 * a hover/touch tooltip pill with the exact day's figure.
 */
export function ActivityCard({
  daily90,
  footer,
}: {
  /** Conversations started per day, last 90 days, oldest first. */
  daily90: number[];
  footer: { label: string; value: string }[];
}) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(RANGES[1]);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const series = useMemo(() => daily90.slice(-range.days), [daily90, range]);
  const total = series.reduce((sum, value) => sum + value, 0);
  const previous = daily90.slice(-range.days * 2, -range.days).reduce((sum, value) => sum + value, 0);
  const change = range.days * 2 <= daily90.length && previous > 0 ? Math.round(((total - previous) / previous) * 100) : null;

  const max = Math.max(1, ...series);
  const step = series.length > 1 ? WIDTH / (series.length - 1) : WIDTH;
  const points: [number, number][] = series.map((value, index) => [
    index * step,
    PAD_TOP + (1 - value / max) * (HEIGHT - PAD_TOP - PAD_BOTTOM),
  ]);
  const line = smoothPath(points);
  const area = points.length ? `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z` : "";
  const active = hover ?? series.length - 1;
  const activePoint = points[active];

  function pick(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || series.length === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHover(Math.round(ratio * (series.length - 1)));
  }

  return (
    <div className="relative overflow-hidden rounded-[26px] border border-orange-2/15 bg-[linear-gradient(160deg,rgba(255,138,60,.14),rgba(255,92,22,.04)_55%,rgba(20,20,20,.6))] p-5 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[30px] font-bold leading-none tracking-tight">{total.toLocaleString()}</span>
            {change !== null && (
              <span className={`text-[13px] font-semibold ${change >= 0 ? "text-ok" : "text-bad"}`}>
                {change >= 0 ? "+" : ""}
                {change}%
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[13px] text-muted">Conversations started · last {range.days} days</p>
        </div>
        <div className="flex rounded-full bg-black/30 p-1">
          {RANGES.map((option) => (
            <button
              key={option.id}
              type="button"
              data-fx-skip
              onClick={() => {
                setRange(option);
                setHover(null);
              }}
              className={`rounded-full px-3 py-1 text-[12px] font-semibold transition ${
                option.id === range.id ? "bg-orange text-[#140700]" : "text-muted hover:text-text"
              }`}
            >
              {option.id}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-4">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="block h-[170px] w-full touch-none"
          onPointerMove={(event) => pick(event.clientX)}
          onPointerDown={(event) => pick(event.clientX)}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`Conversations per day, last ${range.days} days`}
        >
          <defs>
            <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ff5c16" stopOpacity="0.38" />
              <stop offset="1" stopColor="#ff5c16" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={WIDTH}
              y1={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
              y2={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
              stroke="rgba(255,255,255,.05)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#activity-fill)" />
          <path d={line} fill="none" stroke="#ff8a3c" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {activePoint && (
            <line
              x1={activePoint[0]}
              x2={activePoint[0]}
              y1={activePoint[1]}
              y2={HEIGHT}
              stroke="rgba(255,255,255,.35)"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {activePoint && (
          <>
            <span
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#1a0b00] bg-orange-2 shadow-[0_0_0_4px_rgba(255,138,60,.25)]"
              style={{ left: `${(activePoint[0] / WIDTH) * 100}%`, top: `${(activePoint[1] / HEIGHT) * 170}px` }}
            />
            <span
              className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0a0a0a] px-3 py-1.5 text-[12px] font-semibold shadow-[0_8px_20px_-6px_rgba(0,0,0,.8)] ring-1 ring-line-2"
              style={{
                left: `clamp(56px, ${(activePoint[0] / WIDTH) * 100}%, calc(100% - 56px))`,
                top: `${Math.max(0, (activePoint[1] / HEIGHT) * 170 - 44)}px`,
              }}
            >
              {series[active].toLocaleString()} · {dayLabel(series.length - 1 - active)}
            </span>
          </>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 min-[520px]:grid-cols-4">
        {footer.map((item) => (
          <div key={item.label} className="rounded-2xl bg-black/25 px-3 py-2.5">
            <div className="text-[11.5px] text-muted">{item.label}</div>
            <div className="mt-0.5 text-[16px] font-bold">{item.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
