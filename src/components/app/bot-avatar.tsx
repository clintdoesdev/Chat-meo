import { MeoMark } from "@/components/meo-mark";
import { cn } from "@/components/ui/cn";

/** A bot's picture: its uploaded avatar, or the Meo mark on a neutral tile. */
export function BotAvatar({ avatarUrl, size = 36, className }: { avatarUrl: string | null | undefined; size?: number; className?: string }) {
  return (
    <span
      className={cn("flex flex-shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-2 ring-1 ring-line", className)}
      style={{ width: size, height: size }}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-supplied URL or data: URI
        <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <MeoMark size={Math.round(size * 0.58)} />
      )}
    </span>
  );
}
