import type { ReactNode } from "react";
import { splitEmoji } from "@/lib/emoji";

/** The device's own colour emoji font first — Apple Color Emoji on iPhone/iPad/Mac — so
 * emojis always render in full colour (never as a flat text-style glyph) and look exactly like
 * that device's keyboard and messaging apps. */
export const EMOJI_FONT_STACK =
  '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Android Emoji", "EmojiSymbols", "Twemoji Mozilla", sans-serif';

/** One emoji, rendered with the device's colour emoji font. Sized to the surrounding text
 * (slightly larger, like messaging apps) unless `size` (px box) is given. */
export function Emoji({ emoji, size, className }: { emoji: string; size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={emoji}
      className={className}
      style={
        size
          ? {
              fontFamily: EMOJI_FONT_STACK,
              fontSize: Math.round(size * 0.86),
              lineHeight: `${size}px`,
              width: size,
              height: size,
              display: "inline-block",
              textAlign: "center",
              verticalAlign: "middle",
            }
          : { fontFamily: EMOJI_FONT_STACK, fontSize: "1.15em", lineHeight: 1, verticalAlign: "-0.08em" }
      }
    >
      {emoji}
    </span>
  );
}

/** Text with every emoji wrapped in <Emoji> (so it always gets the colour emoji font). */
export function withEmoji(text: string, keyPrefix: string): ReactNode[] {
  return splitEmoji(text).map((part, index) =>
    part.kind === "text" ? part.text : <Emoji key={`${keyPrefix}-m${index}`} emoji={part.emoji} />,
  );
}

/** Convenience wrapper for places that just render a string (previews, labels). */
export function EmojiText({ text }: { text: string }) {
  return <>{withEmoji(text, "t")}</>;
}
