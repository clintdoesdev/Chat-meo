import { ImageResponse } from "next/og";

/** Sizes the icon routes will render — what manifests, apple-touch-icon and notifications ask
 * for. Anything else is a 404 rather than an arbitrary-size render on demand. */
export const APP_ICON_SIZES = [96, 180, 192, 512] as const;

export function parseIconSize(raw: string): number | null {
  const size = Number(raw);
  return (APP_ICON_SIZES as readonly number[]).includes(size) ? size : null;
}

const BODY_PATH =
  "M32 6C17 6 6 16.4 6 30c0 7.8 3.8 14.5 9.9 18.9-.4 3.2-1.7 6.3-4.2 8.7-.7.7-.2 1.9.8 1.8 5.4-.5 10.2-2.6 13.8-5 1.8.3 3.7.5 5.7.5 15 0 26-10.4 26-23.9S47 6 32 6z";

const AVATAR_FETCH_TIMEOUT_MS = 3000;
const MAX_AVATAR_BYTES = 2_000_000;

/** Turns a bot's avatarUrl into something the icon renderer can draw for sure: a PNG/JPEG data
 * URI (the only raster formats it reliably decodes). An http(s) avatar is fetched up front, with
 * a timeout, so a slow or broken image host falls back to the Meo mark instead of failing the
 * whole icon (which would make the app uninstallable). */
async function resolveAvatar(avatarUrl: string | null): Promise<string | null> {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith("data:")) {
    return /^data:image\/(png|jpe?g);base64,/i.test(avatarUrl) ? avatarUrl : null;
  }
  try {
    const response = await fetch(avatarUrl, { signal: AbortSignal.timeout(AVATAR_FETCH_TIMEOUT_MS) });
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!response.ok || !/^image\/(png|jpe?g)$/.test(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_AVATAR_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * A square PNG app icon: the bot's avatar if it has a usable one, otherwise the Meo mark on the
 * bot's accent color. Content stays inside the central ~70% so Android's maskable crop (circle,
 * squircle…) never clips it — the same image works for both "any" and "maskable" purposes.
 */
export async function renderAppIcon(size: number, options: { color: string; avatarUrl: string | null }): Promise<ImageResponse> {
  const avatar = await resolveAvatar(options.avatarUrl);
  const inner = Math.round(size * 0.7);

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: avatar ? "#111111" : options.color,
        }}
      >
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og, not the DOM
          <img src={avatar} width={size} height={size} style={{ width: size, height: size, objectFit: "cover" }} alt="" />
        ) : (
          <svg width={inner} height={inner} viewBox="0 0 64 64">
            <path d={BODY_PATH} fill="#ffffff" />
            <circle cx="24" cy="30" r="4.4" fill={options.color} />
            <circle cx="40" cy="30" r="4.4" fill={options.color} />
          </svg>
        )}
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" },
    },
  );
}
