"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * False while rendering on the server and during hydration, true from then on. For text that
 * depends on the viewer's own locale or time zone ("2:05 PM", "12 November 2026"): the server
 * can't know either, so formatting it there and again in the browser produces two different
 * strings and a hydration mismatch. Render such text only once this is true.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
