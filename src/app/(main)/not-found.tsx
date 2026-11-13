import type { Metadata } from "next";
import Link from "next/link";
import { MeoMark } from "@/components/meo-mark";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found — Chatmeo" };

/** Shown when a page calls notFound() — a bot that was deleted, a mistyped address. */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <MeoMark size={48} />
      <p className="mt-6 font-mono text-[13px] text-faint">404</p>
      <h1 className="mt-1 text-[24px] font-semibold tracking-tight">We can&apos;t find that page</h1>
      <p className="mt-2 max-w-[40ch] text-[14.5px] leading-relaxed text-muted">
        It may have been moved or deleted, or the link might be mistyped.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/app" className={buttonClass({ variant: "primary" })}>
          Go to your dashboard
        </Link>
        <Link href="/" className={buttonClass()}>
          Home
        </Link>
      </div>
    </div>
  );
}
