import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EMOJI_CATEGORIES } from "./catalog";
import { emojiSrc, splitEmoji } from "./index";

describe("emoji catalog", () => {
  it("only lists single emoji that have a self-hosted image", () => {
    const missing: string[] = [];
    for (const category of EMOJI_CATEGORIES) {
      for (const emoji of category.emojis) {
        expect(splitEmoji(emoji)).toEqual([{ kind: "emoji", emoji }]);
        if (!existsSync(join(process.cwd(), "public", emojiSrc(emoji)))) missing.push(emoji);
      }
    }
    expect(missing).toEqual([]);
  });
});
