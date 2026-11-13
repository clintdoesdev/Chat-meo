import { Check } from "lucide-react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

export type SetupStep = { id: string; title: string; description: string; done: boolean; href: string; cta: string };

/** First-run guide on the Overview: the few things that take a new account from "signed up" to
 * "answering customers". Rendered only while something is still left to do. */
export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const doneCount = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);

  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card" aria-label="Getting started">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold">Get set up</h3>
          <p className="mt-0.5 text-[13px] text-muted">
            {doneCount} of {steps.length} done
          </p>
        </div>
        <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </div>

      <ol className="mt-4 grid gap-2 min-[720px]:grid-cols-2">
        {steps.map((step, index) => {
          const isNext = step.id === next?.id;
          return (
            <li
              key={step.id}
              className={cn(
                "flex items-start gap-3 rounded-control border p-3",
                isNext ? "border-accent/40 bg-accent-soft" : "border-line bg-surface-2",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                  step.done ? "bg-ok-soft text-ok" : isNext ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted",
                )}
              >
                {step.done ? <Check size={14} /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className={cn("text-[13.5px] font-medium", step.done && "text-muted line-through decoration-line-strong")}>{step.title}</div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{step.description}</p>
                {!step.done && (
                  <Link href={step.href} className="mt-1.5 inline-block text-[12.5px] font-medium text-accent-text hover:underline">
                    {step.cta} →
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
