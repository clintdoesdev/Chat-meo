import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-70",
  secondary: "border border-line-strong bg-surface text-text hover:bg-surface-2 disabled:opacity-50",
  ghost: "text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50",
  danger: "bg-danger font-semibold text-white hover:brightness-110 disabled:opacity-50",
  "danger-ghost": "text-bad hover:bg-bad-soft disabled:opacity-50",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-3.5 text-[13.5px]",
  lg: "h-11 px-5 text-[15px]",
};

/** The class string behind <Button>, for links (`<Link className={buttonClass()}>`) that should
 * look like one. */
export function buttonClass({
  variant = "secondary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner in place of `icon` and disables the button. */
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({ variant, size, loading = false, icon, className, children, disabled, type = "button", ...props }: ButtonProps) {
  // A disabled primary button turns neutral rather than a half-transparent accent, which reads
  // as a muddy brown on dark surfaces. While loading it keeps its colour — it's busy, not off.
  const inactivePrimary = variant === "primary" && disabled && !loading;
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={inactivePrimary ? cn(BASE, SIZES[size ?? "md"], "bg-surface-3 font-semibold text-faint", className) : buttonClass({ variant, size, className })}
      {...props}
    >
      {loading ? <Spinner size={size === "lg" ? 17 : 15} /> : icon}
      {children}
    </button>
  );
}

const ICON_SIZES: Record<ButtonSize, string> = { sm: "h-7 w-7", md: "h-8 w-8", lg: "h-10 w-10" };

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Required: icon-only buttons need a name for screen readers; also shown as the tooltip. */
  label: string;
  size?: ButtonSize;
  tone?: "default" | "danger" | "accent";
  active?: boolean;
};

export function IconButton({ label, size = "md", tone = "default", active = false, className, children, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex flex-shrink-0 items-center justify-center rounded-control transition-colors disabled:opacity-40",
        ICON_SIZES[size],
        active
          ? "bg-accent-soft text-accent-text"
          : tone === "danger"
            ? "text-muted hover:bg-bad-soft hover:text-bad"
            : tone === "accent"
              ? "text-accent-text hover:bg-accent-soft"
              : "text-muted hover:bg-surface-3 hover:text-text",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
