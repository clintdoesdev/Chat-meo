"use client";

import Link from "next/link";
import { useState } from "react";

/** The reference's dark "Earn free crypto" card, for Chatmeo's growth loop: share the customer
 * chat app link (installable, with reply notifications). */
export function PromoCard({ publicKey, botName }: { publicKey: string | null; botName: string | null }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!publicKey) return;
    await navigator.clipboard.writeText(`${window.location.origin}/c/${publicKey}`).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="relative flex h-full min-h-[230px] flex-col justify-center overflow-hidden rounded-[26px] bg-[#070707] p-6 ring-1 ring-line-2">
      {/* Stacked-card outlines, like the reference's decoration. */}
      <svg className="pointer-events-none absolute -right-6 bottom-4 opacity-60" width="190" height="150" viewBox="0 0 190 150" fill="none" aria-hidden="true">
        <rect x="58" y="8" width="120" height="92" rx="14" transform="rotate(12 58 8)" stroke="rgba(255,255,255,.18)" />
        <rect x="40" y="30" width="120" height="92" rx="14" transform="rotate(6 40 30)" stroke="rgba(255,255,255,.14)" />
        <rect x="24" y="52" width="120" height="92" rx="14" stroke="rgba(255,138,60,.35)" />
      </svg>
      <h3 className="relative max-w-[16ch] text-[23px] font-bold leading-[1.25] tracking-tight">
        Get{" "}
        <span className="inline-block -rotate-3 rounded-full border-2 border-orange-2 px-2.5 py-0.5 text-[18px] text-orange-2">
          more
        </span>{" "}
        chats with your own chat app
      </h3>
      <p className="relative mt-3 max-w-[34ch] text-[13px] leading-relaxed text-muted">
        {botName ? `Share ${botName}'s link` : "Share your bot's link"} — customers install it like an app and get a
        notification whenever you reply.
      </p>
      <div className="relative mt-5">
        {publicKey ? (
          <button
            type="button"
            data-fx-skip
            onClick={() => void copy()}
            className="rounded-full bg-orange px-5 py-2.5 text-[13px] font-bold text-[#140700] shadow-[0_10px_24px_-10px_rgba(255,92,22,.9)] transition hover:brightness-110"
          >
            {copied ? "Link copied!" : "Copy chat link"}
          </button>
        ) : (
          <Link
            href="/app/studio"
            className="inline-block rounded-full bg-orange px-5 py-2.5 text-[13px] font-bold text-[#140700] shadow-[0_10px_24px_-10px_rgba(255,92,22,.9)]"
          >
            Set up a bot
          </Link>
        )}
      </div>
    </div>
  );
}
