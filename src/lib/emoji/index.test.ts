import { describe, expect, it } from "vitest";
import { emojiSrc, isEmojiOnly, splitEmoji } from "./index";

describe("emoji", () => {
  it("maps emoji to self-hosted filenames without U+FE0F", () => {
    expect(emojiSrc("😀")).toBe("/emoji/1f600.webp");
    expect(emojiSrc("❤️")).toBe("/emoji/2764.webp");
    expect(emojiSrc("👍🏽")).toBe("/emoji/1f44d-1f3fd.webp");
    expect(emojiSrc("🇳🇬")).toBe("/emoji/1f1f3-1f1ec.webp");
    expect(emojiSrc("#️⃣")).toBe("/emoji/23-20e3.webp");
  });

  it("splits text into text and whole emoji sequences", () => {
    expect(splitEmoji("Hi 👋🏾 fam 👨‍👩‍👧!")).toEqual([
      { kind: "text", text: "Hi " },
      { kind: "emoji", emoji: "👋🏾" },
      { kind: "text", text: " fam " },
      { kind: "emoji", emoji: "👨‍👩‍👧" },
      { kind: "text", text: "!" },
    ]);
    expect(splitEmoji("order 123 #4")).toEqual([{ kind: "text", text: "order 123 #4" }]);
  });

  it("detects emoji-only messages (up to three)", () => {
    expect(isEmojiOnly("🙏")).toBe(true);
    expect(isEmojiOnly(" 😂😂😂 ")).toBe(true);
    expect(isEmojiOnly("😂😂😂😂")).toBe(false);
    expect(isEmojiOnly("ok 👍")).toBe(false);
  });
});
