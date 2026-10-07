import { describe, expect, it } from "vitest";
import { EMOJI_CATEGORIES } from "./catalog";
import { splitEmoji } from "./index";

describe("emoji catalog", () => {
  it("only lists single, whole emoji", () => {
    for (const category of EMOJI_CATEGORIES) {
      for (const emoji of category.emojis) {
        expect(splitEmoji(emoji)).toEqual([{ kind: "emoji", emoji }]);
      }
    }
  });

  it("has no duplicates within a category", () => {
    for (const category of EMOJI_CATEGORIES) {
      expect(new Set(category.emojis).size).toBe(category.emojis.length);
    }
  });
});
