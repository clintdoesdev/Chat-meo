"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

/** Route transitions that resolve almost instantly shouldn't flash a loader at all — that reads
 * as the page glitching. Stay invisible for a beat and only fade in once a navigation is
 * genuinely taking a moment. */
const SHOW_DELAY_MS = 250;

/** Shown in place of a page's content while its route loads. */
export function PageLoading() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`flex min-h-[60dvh] items-center justify-center text-muted transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <Spinner size={22} />
    </div>
  );
}
