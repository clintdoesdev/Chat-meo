// Chatmeo's seller push service worker — handles incoming Web Push events and notification
// clicks for the dashboard. Registered from src/components/app/push-subscription.tsx as
// /sw.js?k=<VAPID public key> (the key lets it re-subscribe on its own — see
// pushsubscriptionchange below). Payloads are JSON { title, body, url, conversationId? }, written
// by src/lib/push/send.ts.

const VAPID_KEY = new URL(self.location.href).searchParams.get("k");
const DEFAULT_URL = "/app/inbox";
const ICON = "/icons/app/192";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = { title: "Chatmeo", body: "You have a new notification.", url: DEFAULT_URL };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      // Non-JSON payload (shouldn't happen — every sender goes through src/lib/push/send.ts) —
      // show it as plain text rather than dropping it silently.
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    (async () => {
      if (self.navigator.setAppBadge) self.navigator.setAppBadge().catch(() => {});
      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon || ICON,
        badge: ICON,
        // One notification per conversation, updated in place as messages keep coming, but
        // still alerting for each one (renotify) so a second message isn't silently swallowed.
        tag: payload.conversationId || undefined,
        renotify: Boolean(payload.conversationId),
        vibrate: [200, 100, 200],
        timestamp: Date.now(),
        data: { url: payload.url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || DEFAULT_URL, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const dashboard = clientsList.find((client) => new URL(client.url).pathname.startsWith("/app"));
      if (dashboard) {
        await dashboard.focus();
        // Land on the exact conversation the notification was about, not just whatever page
        // that tab happened to be on.
        if (dashboard.url !== url && "navigate" in dashboard) {
          await dashboard.navigate(url).catch(() => self.clients.openWindow(url));
        }
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

// The browser replaced (or expired) this device's push subscription — re-point the server's
// record at the new one so notifications keep arriving without the seller having to notice and
// re-enable them.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const oldEndpoint = event.oldSubscription?.endpoint;
      let subscription = event.newSubscription;
      if (!subscription && VAPID_KEY) {
        subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_KEY),
        });
      }
      if (!oldEndpoint || !subscription) return;
      const json = subscription.toJSON();
      await fetch("/api/push/resubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldEndpoint, subscription: { endpoint: json.endpoint, keys: json.keys } }),
      });
    })(),
  );
});
