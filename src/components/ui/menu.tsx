"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui/cn";

const MenuContext = createContext<{ close: () => void }>({ close: () => undefined });

const GAP = 6;
const EDGE = 8;

type Placement = { top: number; left: number; maxHeight: number };

/**
 * A dropdown anchored to its trigger. The panel is portalled to <body> and positioned with fixed
 * coordinates, so it's never clipped by a scrolling/overflow-hidden ancestor (tables, the chat
 * thread, side panels) and flips above the trigger when there's no room below.
 */
export function Menu({
  trigger,
  children,
  align = "end",
  width = 224,
  className,
}: {
  trigger: (state: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  width?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((value) => !value), []);

  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null);
      return;
    }
    function place() {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const panelWidth = Math.min(width, window.innerWidth - EDGE * 2);
      const height = panel.scrollHeight;
      const below = window.innerHeight - anchor.bottom - GAP - EDGE;
      const above = anchor.top - GAP - EDGE;
      const openUp = below < Math.min(height, 240) && above > below;
      const maxHeight = Math.max(120, openUp ? above : below);
      const left = align === "end" ? anchor.right - panelWidth : anchor.left;
      setPlacement({
        top: openUp ? anchor.top - GAP - Math.min(height, maxHeight) : anchor.bottom + GAP,
        left: Math.min(Math.max(EDGE, left), window.innerWidth - panelWidth - EDGE),
        maxHeight,
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align, width]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <>
      <span ref={anchorRef} className={cn("inline-flex", className)}>
        {trigger({ open, toggle })}
      </span>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            style={{
              position: "fixed",
              top: placement?.top ?? 0,
              left: placement?.left ?? 0,
              width: `min(${width}px, calc(100vw - ${EDGE * 2}px))`,
              maxHeight: placement?.maxHeight,
              visibility: placement ? "visible" : "hidden",
            }}
            className="scroll-thin z-[110] animate-pop-in overflow-y-auto rounded-card border border-line-strong bg-surface p-1 shadow-pop"
          >
            <MenuContext.Provider value={{ close }}>{children}</MenuContext.Provider>
          </div>,
          document.body,
        )}
    </>
  );
}

const ITEM =
  "flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] transition-colors disabled:opacity-50";

export function MenuItem({
  icon,
  children,
  onClick,
  href,
  external = false,
  tone = "default",
  selected,
  disabled = false,
  keepOpen = false,
  hint,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  external?: boolean;
  tone?: "default" | "danger" | "accent";
  /** Shows a check mark (true) or reserves its space (false) — for pick-one lists. */
  selected?: boolean;
  disabled?: boolean;
  keepOpen?: boolean;
  hint?: ReactNode;
}) {
  const { close } = useContext(MenuContext);
  const className = cn(
    ITEM,
    tone === "danger" ? "text-bad hover:bg-bad-soft" : tone === "accent" ? "text-accent-text hover:bg-accent-soft" : "text-text hover:bg-surface-2",
  );
  const content = (
    <>
      {selected !== undefined && (
        <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center">{selected && <Check size={14} className="text-accent-text" />}</span>
      )}
      {icon && <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center text-current opacity-80">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="flex-shrink-0 text-[11.5px] text-faint">{hint}</span>}
    </>
  );

  if (href) {
    return external ? (
      <a href={href} target="_blank" rel="noopener noreferrer" role="menuitem" className={className} onClick={close}>
        {content}
      </a>
    ) : (
      <Link href={href} role="menuitem" className={className} onClick={close}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={className}
      onClick={() => {
        onClick?.();
        if (!keepOpen) close();
      }}
    >
      {content}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-faint">{children}</div>;
}
