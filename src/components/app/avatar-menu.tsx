"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CommsLogoutIcon, NavSettingsIcon } from "@/components/icons";
import { signOutAction } from "@/lib/actions/auth";

type AvatarMenuProps = {
  name: string;
  email: string;
  /** Desktop header: a chip with the avatar, first name and a chevron instead of a bare circle. */
  showName?: boolean;
};

function initialsFor(name: string, email: string): string {
  const source = name.trim() || email;
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function AvatarMenu({ name, email, showName = false }: AvatarMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Account menu"
        data-fx-skip
        className={
          showName
            ? "flex items-center gap-2 rounded-full transition min-[760px]:bg-card-2 min-[760px]:py-1 min-[760px]:pl-1 min-[760px]:pr-3 min-[760px]:ring-1 min-[760px]:ring-line-2 min-[760px]:hover:bg-[#222]"
            : "flex items-center"
        }
      >
        <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-grad-orange text-[13px] font-bold text-white min-[760px]:h-[34px] min-[760px]:w-[34px]">
          {initialsFor(name, email)}
        </span>
        {showName && (
          <span className="hidden items-center gap-1.5 text-[13px] font-semibold min-[760px]:flex">
            {(name.trim() || email).split(/\s+/)[0]}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-[80] w-52 rounded-2xl border border-line-2 bg-[#161616] p-1.5 shadow-[0_30px_60px_-20px_rgba(0,0,0,.9)]">
          <div className="mb-1 border-b border-line px-3 pb-2.5 pt-2">
            <div className="truncate text-[13.5px] font-semibold">{name}</div>
            <div className="truncate text-[11.5px] text-muted">{email}</div>
          </div>
          <Link
            href="/app/settings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-[11px] px-3 py-2.5 text-[13px] transition-colors hover:bg-card-2"
          >
            <NavSettingsIcon size={14} />
            Settings
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2.5 text-left text-[13px] text-bad transition-colors hover:bg-card-2"
            >
              <CommsLogoutIcon size={14} />
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
