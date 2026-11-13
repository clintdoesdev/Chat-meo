import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** One titled card on the Settings page. `footer` is its action row; `tone="danger"` is for the
 * destructive ones. */
export function SettingsSection({
  title,
  description,
  children,
  footer,
  tone = "default",
  aside,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  tone?: "default" | "danger";
  /** Shown at the right of the heading — a status badge, usually. */
  aside?: ReactNode;
}) {
  return (
    <section className={cn("overflow-hidden rounded-card border bg-surface shadow-card", tone === "danger" ? "border-bad/30" : "border-line")}>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">{title}</h3>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
          </div>
          {aside}
        </div>
        {children && <div className="mt-4">{children}</div>}
      </div>
      {footer && (
        <div className={cn("flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3", tone === "danger" ? "border-bad/20 bg-bad-soft" : "border-line bg-surface-2")}>
          {footer}
        </div>
      )}
    </section>
  );
}

/** A label/description on the left and a control on the right, for rows of toggles and actions. */
export function SettingsRow({ title, description, children }: { title: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-[240px]">
        <div className="text-[13.5px] font-medium">{title}</div>
        {description && <div className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{description}</div>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** Inline confirmation after a save. */
export function SavedNote({ show, children = "Saved" }: { show: boolean; children?: ReactNode }) {
  if (!show) return null;
  return (
    <span role="status" className="mr-auto text-[12.5px] font-medium text-ok">
      {children}
    </span>
  );
}
