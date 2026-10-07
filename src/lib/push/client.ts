// Browser-only helpers shared by the seller's push toggle (src/components/app/push-subscription.tsx)
// and the customer chat app (src/components/widget/customer-notifications.tsx).

const SUBSCRIBE_TIMEOUT_MS = 20_000;

export type SubscriptionJson = { endpoint: string; keys: { p256dh: string; auth: string } };

/** The VAPID public key, trimmed — a stray newline or space from however the env var was pasted
 * in makes atob() throw, and is by far the most common way that value goes wrong. */
export function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

/** web-push's applicationServerKey wants raw bytes, not the base64url string VAPID keys are
 * normally shared as. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  let rawData: string;
  try {
    rawData = atob(base64);
  } catch {
    // atob's own error ("The string to be decoded is not correctly encoded") doesn't point
    // anywhere near the actual fix — this does.
    throw new Error(
      "NEXT_PUBLIC_VAPID_PUBLIC_KEY isn't valid base64 — check the value in Vercel for stray quotes or whitespace.",
    );
  }
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    vapidPublicKey() !== null
  );
}

/** iPhone/iPad, including iPadOS reporting itself as a Mac. */
export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Running as an installed app (home-screen icon) rather than in a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true; // Older browsers don't expose it — assume it matches.
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}

export function toSubscriptionJson(subscription: PushSubscription): SubscriptionJson | null {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

/**
 * Returns this registration's push subscription, creating one if needed. Only call once
 * Notification.permission is "granted" (subscribing never prompts by itself then). Replaces an
 * existing subscription made with a different VAPID key — after a key rotation, the old one can
 * never receive our pushes again, and nothing else would ever notice.
 */
export async function ensurePushSubscription(registration: ServiceWorkerRegistration): Promise<SubscriptionJson> {
  const publicKey = vapidPublicKey();
  if (!publicKey) throw new Error("Push notifications aren't configured on this server.");
  const key = urlBase64ToUint8Array(publicKey);

  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe().catch(() => undefined);
    subscription = null;
  }
  if (!subscription) {
    // subscribe() talks to the browser vendor's push service, and when that's unreachable (flaky
    // network, a captive portal, a browser build without push keys) it can hang forever rather
    // than fail — leaving a "Turning on…" button stuck with no way out. A timeout turns that into
    // a normal, retryable error.
    subscription = await Promise.race([
      registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new DOMException("Push service didn't respond in time.", "AbortError")),
          SUBSCRIBE_TIMEOUT_MS,
        ),
      ),
    ]);
  }

  const json = toSubscriptionJson(subscription);
  if (!json) throw new Error("Browser returned an incomplete push subscription.");
  return json;
}

/** Service worker URL carrying the VAPID public key, so the worker can re-subscribe on its own
 * from `pushsubscriptionchange` (when the browser rotates a subscription with no page open). */
export function serviceWorkerUrl(path: string): string {
  const key = vapidPublicKey();
  return key ? `${path}?k=${encodeURIComponent(key)}` : path;
}
