"use client";

import { useState, type ReactNode } from "react";
import { emojiSrc, splitEmoji } from "@/lib/emoji";

/** One emoji as its 3D image, sized to the surrounding text (1.25em) unless `size` is given.
 * Falls back to the native character if this device-independent set doesn't have it. */
export function Emoji({ emoji, size, className }: { emoji: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={className}>{emoji}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static asset, inline in text
    <img
      src={emojiSrc(emoji)}
      alt={emoji}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
      style={
        size
          ? { width: size, height: size, display: "inline-block", verticalAlign: "middle" }
          : { width: "1.25em", height: "1.25em", display: "inline-block", verticalAlign: "-0.28em", margin: "0 0.04em" }
      }
    />
  );
}

/** Text with every emoji swapped for <Emoji>. */
export function withEmoji(text: string, keyPrefix: string): ReactNode[] {
  return splitEmoji(text).map((part, index) =>
    part.kind === "text" ? part.text : <Emoji key={`${keyPrefix}-m${index}`} emoji={part.emoji} />,
  );
}

/** Convenience wrapper for places that just render a string (previews, labels). */
export function EmojiText({ text }: { text: string }) {
  return <>{withEmoji(text, "t")}</>;
}
