"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Catches an error thrown while rendering any dashboard page, so a failure in one page shows a
 * way to recover inside the shell (sidebar and navigation stay usable) instead of a blank screen. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[ui] dashboard page crashed", error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-card bg-bad-soft text-bad">
        <TriangleAlert size={22} />
      </span>
      <h2 className="mt-4 text-[17px] font-semibold">Something went wrong</h2>
      <p className="mt-1.5 max-w-[42ch] text-[14px] leading-relaxed text-muted">
        This page couldn&apos;t be loaded. Your data is safe — try again, and if it keeps happening, let us know from Settings → Help &amp; feedback.
      </p>
      {error.digest && <p className="mt-2 font-mono text-[11.5px] text-faint">Reference: {error.digest}</p>}
      <Button variant="primary" icon={<RotateCcw size={15} />} onClick={reset} className="mt-5">
        Try again
      </Button>
    </div>
  );
}
