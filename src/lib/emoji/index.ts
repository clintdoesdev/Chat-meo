// Emoji handling shared by every chat surface: finding emoji in text so each can be rendered with
// the device's colour emoji font (see src/components/emoji.tsx) — on iPhone that's Apple's own
// emoji set, exactly as in iMessage/WhatsApp.

/** One emoji "grapheme": a flag pair, a keycap, or a pictograph with optional variation
 * selector, skin tone, and ZWJ-joined parts (families, professions, …). */
export const EMOJI_PATTERN =
  /(\p{Regional_Indicator}\p{Regional_Indicator}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*)/gu;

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

/** True when the message is nothing but 1–3 emoji (and whitespace) — shown big, WhatsApp-style. */
export function isEmojiOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const parts = splitEmoji(trimmed).filter((part) => part.kind === "emoji" || part.text.trim() !== "");
  return parts.length > 0 && parts.length <= 3 && parts.every((part) => part.kind === "emoji");
}
