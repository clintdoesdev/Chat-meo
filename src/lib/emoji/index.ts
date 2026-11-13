// Emoji handling shared by every chat surface: finding emoji in text and mapping each to its
// self-hosted 3D image (public/emoji/, Microsoft Fluent Emoji 3D — MIT, via @lobehub/fluent-emoji-3d).
// Rendered as images rather than the system font so they look the same, solid and 3D, on every
// device instead of whatever flat set Windows/Linux/older Android happen to ship.

/** One emoji "grapheme": a flag pair, a keycap, or a pictograph with optional variation
 * selector, skin tone, and ZWJ-joined parts (families, professions, …). */
export const EMOJI_PATTERN =
  /(\p{Regional_Indicator}\p{Regional_Indicator}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*)/gu;

/** public/emoji/<codepoints>.webp — lowercase hex joined by "-", with the invisible U+FE0F
 * variation selector dropped (the files are named the same way, so lookups never depend on
 * whether a sender's keyboard included it). */
export function emojiSrc(emoji: string): string {
  const parts: string[] = [];
  for (const char of emoji) {
    const code = char.codePointAt(0)!;
    if (code === 0xfe0f) continue;
    parts.push(code.toString(16));
  }
  return `/emoji/${parts.join("-")}.webp`;
}

export type EmojiPart = { kind: "text"; text: string } | { kind: "emoji"; emoji: string };

/** Splits text into plain runs and individual emoji. */
export function splitEmoji(text: string): EmojiPart[] {
  const parts: EmojiPart[] = [];
  let last = 0;
  for (const match of text.matchAll(new RegExp(EMOJI_PATTERN))) {
    const index = match.index ?? 0;
    // A bare digit/#/* with nothing after it isn't an emoji — the keycap branch needs U+20E3.
    if (index > last) parts.push({ kind: "text", text: text.slice(last, index) });
    parts.push({ kind: "emoji", emoji: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

/** True when the message is nothing but 1–3 emoji (and whitespace) — shown big, with no bubble. */
export function isEmojiOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const parts = splitEmoji(trimmed).filter((part) => part.kind === "emoji" || part.text.trim() !== "");
  return parts.length > 0 && parts.length <= 3 && parts.every((part) => part.kind === "emoji");
}
