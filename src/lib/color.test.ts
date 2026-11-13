import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, readableTextOn } from "./color";

describe("hexToHsv / hsvToHex", () => {
  it("round-trips primary brand colors", () => {
    for (const hex of ["#ff5c16", "#25d366", "#2aabee", "#7c5cff", "#ff4d8d", "#000000", "#ffffff"]) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });

  it("converts known values correctly", () => {
    expect(hexToHsv("#ff0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 0, s: 0, v: 0 })).toBe("#000000");
    expect(hsvToHex({ h: 0, s: 0, v: 1 })).toBe("#ffffff");
  });
});

describe("readableTextOn", () => {
  it("puts dark text on light and mid-bright fills", () => {
    for (const hex of ["#ffffff", "#ffe066", "#ff5c16", "#2aabee", "#16a34a"]) {
      expect(readableTextOn(hex)).toBe("#140a05");
    }
  });

  it("puts white text on dark fills", () => {
    for (const hex of ["#000000", "#1e3a8a", "#7c2d12", "#4c1d95"]) {
      expect(readableTextOn(hex)).toBe("#ffffff");
    }
  });

  it("falls back to white for anything that isn't a 6-digit hex", () => {
    expect(readableTextOn("orange")).toBe("#ffffff");
    expect(readableTextOn("#fff")).toBe("#ffffff");
  });
});
