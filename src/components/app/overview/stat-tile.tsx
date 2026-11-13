import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import type { Trend } from "@/lib/stats";

/** One headline number with its label, an optional week-over-week trend and a line of context. */
export function StatTile({
  label,
  value,
  trend,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  trend?: Trend | null;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 text-[12.5px] font-medium text-muted">
        {label}
        {icon && <span className="text-faint">{icon}</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
        {trend && (
          <span
            className={cn("inline-flex items-center gap-0.5 text-[12px] font-medium", trend.direction === "up" ? "text-ok" : "text-bad")}
            title="Compared with the previous 7 days"
          >
            {trend.direction === "up" ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {trend.percent}%
          </span>
        )}
      </div>
      {hint && <div className="mt-1.5 text-[12px] text-faint">{hint}</div>}
    </div>
  );
}
