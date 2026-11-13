/** Joins class names, skipping falsy entries — enough for this app without a dependency. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
