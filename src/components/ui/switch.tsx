import { cn } from "@/components/ui/cn";

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Accessible name — the visible text usually sits beside the switch. */
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-10 flex-shrink-0 rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-accent" : "bg-surface-3 ring-1 ring-inset ring-line-strong",
      )}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.35)] transition-transform",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}
