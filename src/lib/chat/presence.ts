/** A "typing…" heartbeat older than this is stale (the other side stopped, or left). */
export const TYPING_FRESH_MS = 6000;

export function isTypingFresh(at: Date | null | undefined): boolean {
  return Boolean(at && Date.now() - at.getTime() < TYPING_FRESH_MS);
}
