const HEX_RE = /^#([0-9a-f]{6})$/i;

export function isValidHexColor(value: string): boolean {
  return HEX_RE.test(value);
}

/**
 * The text colour that reads best on a solid fill of `hex`: near-black on light colours, white on
 * dark ones — by WCAG relative luminance, picking whichever of the two has the higher contrast.
 * Used for the customer's own chat bubbles and the buttons, which are filled with the bot owner's
 * accent colour (anything from pale yellow to navy). Falls back to white for a bad value.
 */
export function readableTextOn(hex: string): string {
  const match = HEX_RE.exec(hex);
  if (!match) return "#ffffff";

  const num = parseInt(match[1], 16);
  const linear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * linear((num >> 16) & 0xff) + 0.7152 * linear((num >> 8) & 0xff) + 0.0722 * linear(num & 0xff);

  const INK_LUMINANCE = 0.006; // #140a05
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithInk = (luminance + 0.05) / (INK_LUMINANCE + 0.05);
  return contrastWithInk >= contrastWithWhite ? "#140a05" : "#ffffff";
}

export type Hsv = { h: number; s: number; v: number };

/** Falls back to black for anything that isn't a clean 6-digit hex — same "degrade, don't
 * throw" contract as lightenHex, since this feeds a live-updating color picker UI. */
export function hexToHsv(hex: string): Hsv {
  const match = HEX_RE.exec(hex);
  if (!match) return { h: 0, s: 0, v: 0 };

  const num = parseInt(match[1], 16);
  const r = ((num >> 16) & 0xff) / 255;
  const g = ((num >> 8) & 0xff) / 255;
  const b = (num & 0xff) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s, v };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toByte = (channel: number) => Math.round((channel + m) * 255);
  return `#${[toByte(r), toByte(g), toByte(b)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}
