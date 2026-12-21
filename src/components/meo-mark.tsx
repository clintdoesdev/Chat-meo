export const MEO_BODY_PATH =
  "M32 6C17 6 6 16.4 6 30c0 7.8 3.8 14.5 9.9 18.9-.4 3.2-1.7 6.3-4.2 8.7-.7.7-.2 1.9.8 1.8 5.4-.5 10.2-2.6 13.8-5 1.8.3 3.7.5 5.7.5 15 0 26-10.4 26-23.9S47 6 32 6z";

/** Meo, the Chatmeo mark: a speech bubble with two eyes that blink now and then. */
export function MeoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Chatmeo" className={className}>
      <path d={MEO_BODY_PATH} fill="var(--color-accent)" />
      <circle className="meo-eye" cx="24" cy="30" r="4.4" fill="var(--color-accent-ink)" />
      <circle className="meo-eye" cx="40" cy="30" r="4.4" fill="var(--color-accent-ink)" style={{ animationDelay: "0.08s" }} />
    </svg>
  );
}

/** Mark + wordmark, as used in the nav bars. */
export function Logo({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className ?? ""}`}>
      <MeoMark size={size} />
      <span style={{ fontSize: Math.round(size * 0.65) }}>chatmeo</span>
    </span>
  );
}
