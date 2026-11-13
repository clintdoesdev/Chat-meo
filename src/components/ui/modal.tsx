"use client";

import { X } from "lucide-react";
import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, IconButton, type ButtonVariant } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

const SIZES = { sm: "max-w-[400px]", md: "max-w-[480px]", lg: "max-w-[640px]", xl: "max-w-[920px]" };

/**
 * Centered dialog over a dimmed page. Escape and a click on the backdrop close it (unless `busy`),
 * and the page behind stops scrolling while it's open. `footer` is the action row.
 */
export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  size = "md",
  busy = false,
  flush = false,
  role = "dialog",
}: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SIZES;
  /** While true the dialog can't be dismissed — an action is in flight. */
  busy?: boolean;
  /** No padding around the body — for content that brings its own layout (panes, lists). */
  flush?: boolean;
  role?: "dialog" | "alertdialog";
}) {
  const titleId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, busy]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 min-[560px]:items-center min-[560px]:p-4">
      <div aria-hidden="true" onClick={busy ? undefined : onClose} className="absolute inset-0 animate-fade-in bg-overlay" />
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "relative flex max-h-[92dvh] w-full animate-sheet-up flex-col overflow-hidden rounded-t-modal border border-line-strong bg-surface shadow-pop min-[560px]:animate-pop-in min-[560px]:rounded-modal",
          SIZES[size],
        )}
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[15px] font-semibold leading-snug">
              {title}
            </h2>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose} disabled={busy} className="-mr-1.5 -mt-0.5">
            <X size={16} />
          </IconButton>
        </div>
        {children !== undefined && children !== null && (
          <div className={cn("scroll-thin min-h-0 flex-1 overflow-y-auto", !flush && "px-5 py-4")}>{children}</div>
        )}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] min-[560px]:pb-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** "Are you sure?" — a title, an explanation and a confirm/cancel pair. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  pending = false,
  onConfirm,
  onCancel,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ButtonVariant;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      role="alertdialog"
      size="sm"
      title={title}
      description={description}
      onClose={onCancel}
      busy={pending}
      footer={
        <>
          <Button onClick={onCancel} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
