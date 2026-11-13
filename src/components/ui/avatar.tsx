import { cn } from "@/components/ui/cn";

function initialsFor(name: string): string {
  return name
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function hash(seed: string): number {
  let value = 0;
  for (let i = 0; i < seed.length; i += 1) value = (value * 31 + seed.charCodeAt(i)) >>> 0;
  return value;
}

// Muted, distinct hues — picked per seed so the same person always gets the same colour and a
// list of people reads as different people at a glance.
const HUES = [18, 42, 152, 196, 222, 262, 292, 338];

/** A person: their photo if there is one, otherwise initials (or `fallback`) on a seeded colour. */
export function Avatar({
  name,
  src,
  seed,
  size = 32,
  className,
  fallback,
}: {
  name: string;
  src?: string | null;
  /** What the colour is derived from — defaults to `name`. */
  seed?: string;
  size?: number;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const hue = HUES[hash(seed ?? name) % HUES.length];
  return (
    <span
      className={cn(
        "inline-flex flex-shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold",
        !src && "avatar-tint",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.38)),
        ["--avatar-hue" as string]: hue,
      }}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-supplied URL or data: URI
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        (fallback ?? (initialsFor(name) || "?"))
      )}
    </span>
  );
}
