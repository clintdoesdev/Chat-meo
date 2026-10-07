import { describe, expect, it } from "vitest";
import { isEmojiOnly, splitEmoji } from "./index";

describe("emoji", () => {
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
