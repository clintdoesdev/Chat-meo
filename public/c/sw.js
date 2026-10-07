// Service worker for the customer chat app (/c/<publicKey>) — one registration per bot chat,
// scoped to that chat's path (see useCustomerNotifications in
// src/components/widget/customer-notifications.tsx). Delivers "you got a reply" pushes written
// by src/lib/push/send.ts as JSON { title, body, url, conversationId?, icon? }.
//
// Registered as /c/sw.js?k=<VAPID public key> so it can re-subscribe by itself when the browser
// rotates the push subscription (pushsubscriptionchange) with no page open.

const VAPID_KEY = new URL(self.location.href).searchParams.get("k");

self.addEventListener("install", () => {
  // A new version of this file takes over immediately rather than waiting for every open chat
  // tab to close — push handling fixes should reach customers on their next page load.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function scopePath() {
  return new URL(self.registration.scope).pathname;
}

async function chatWindows() {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const prefix = scopePath();
  return all.filter((client) => new URL(client.url).pathname.startsWith(prefix));
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = { title: "New message", body: "You have a new reply.", url: scopePath() };
      if (event.data) {
        try {
          payload = { ...payload, ...event.data.json() };
        } catch {
          payload.body = event.data.text() || payload.body;
        }
      }

      const windows = await chatWindows();
      // Tell any open chat to fetch the new message right now instead of on its next poll.
      windows.forEach((client) => client.postMessage({ type: "chatmeo:new-message" }));

      // The customer is looking at this very chat — the message is appearing in front of them,
      // so a system notification on top would just be noise.
      if (windows.some((client) => client.focused && client.visibilityState === "visible")) return;

      if (self.navigator.setAppBadge) self.navigator.setAppBadge().catch(() => {});

      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon,
        badge: payload.icon,
        // One notification per conversation, updated in place as more replies arrive…
        tag: payload.conversationId || "chatmeo-chat",
        // …but still buzzing/alerting for each new one, not silently replacing the old text.
        renotify: true,
        // Stays on screen until the customer acts on it (where the OS allows), and buzzes — a
        // reply they've been waiting for shouldn't slip by unnoticed.
        requireInteraction: true,
        vibrate: [200, 100, 200],
        timestamp: Date.now(),
        data: { url: payload.url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || scopePath(), self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await chatWindows();
      const existing = windows[0];
      if (existing) {
        await existing.focus();
        existing.postMessage({ type: "chatmeo:new-message" });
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

// The browser replaced (or expired) this device's push subscription. Without this, replies would
// silently stop arriving until the customer happened to reopen the chat.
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
