"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ensurePushSubscription,
  isIos,
  isPushSupported,
  isStandalone,
  serviceWorkerUrl,
} from "@/lib/push/client";

/**
 * - `unsupported`: this browser can't do Web Push at all (or the server has no VAPID key).
 * - `ios-install`: iPhone/iPad in a Safari tab — iOS only allows push for a home-screen app.
 * - `off`: supported, not turned on yet (permission never asked, or turned off in the chat).
 * - `blocked`: the customer (or their browser) denied permission — only their settings can undo it.
 * - `on`: subscribed and registered with the server.
 */
export type NotifyState = "loading" | "unsupported" | "ios-install" | "off" | "blocked" | "on";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const SW_PATH = "/c/sw.js";

/** Browser push errors are written for developers ("AbortError: Registration failed - push service
 * error") — this says what a customer can actually do about each one. */
function friendlyPushError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  if (name === "NotAllowedError" || /permission denied/i.test(message)) {
    return "Your browser didn't allow notifications here. Private/incognito windows can't receive them — open this chat in a normal window and try again.";
  }
  if (name === "AbortError" || /push service/i.test(message)) {
    return "Your browser's notification service didn't respond. Check your connection and tap Turn on again.";
  }
  if (name === "NotSupportedError") return "This browser doesn't support notifications.";
  return message || "Couldn't turn on notifications. Please try again.";
}

async function postSubscription(body: object): Promise<void> {
  const response = await fetch("/api/chat/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Couldn't save your notification settings (HTTP ${response.status}).`);
}

/**
 * Everything the installable customer chat app (/c/[publicKey]) needs for notifications and
 * install: registers its service worker (public/c/sw.js, scoped to just this bot's chat), keeps
 * the push subscription alive, and exposes the install prompt where the browser offers one.
 *
 * Reliability is the point here, so on every load where permission is already granted it
 * re-checks the browser's subscription and re-sends it to the server: a subscription the browser
 * rotated, one made with an old VAPID key, or a row the server pruned all heal themselves the
 * next time the customer opens the chat, rather than notifications silently stopping.
 */
export function useCustomerNotifications({
  botPublicKey,
  visitorId,
  enabled,
  onServiceWorkerMessage,
}: {
  botPublicKey: string;
  visitorId: string | null;
  /** False in the embedded iframe — browsers block notifications in cross-origin frames, so the
   * iframe links out to the app instead of trying. */
  enabled: boolean;
  /** The service worker posts here when a push arrives while the chat is open, so the page can
   * fetch the new message immediately instead of waiting for its next poll. */
  onServiceWorkerMessage: () => void;
}) {
  const [state, setState] = useState<NotifyState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  // Bumped to re-evaluate permission/subscription — e.g. when the customer comes back from their
  // browser settings after unblocking notifications.
  const [checkNonce, setCheckNonce] = useState(0);
  const registrationRef = useRef<Promise<ServiceWorkerRegistration> | null>(null);
  const onMessageRef = useRef(onServiceWorkerMessage);
  onMessageRef.current = onServiceWorkerMessage;

  const scope = `/c/${encodeURIComponent(botPublicKey)}`;

  // Service worker + install prompt + SW messages. Independent of visitorId.
  useEffect(() => {
    if (!enabled) return;
    setStandalone(isStandalone());

    if ("serviceWorker" in navigator) {
      registrationRef.current = navigator.serviceWorker
        .register(serviceWorkerUrl(SW_PATH), { scope, updateViaCache: "none" })
        .then((registration) => {
          void registration.update().catch(() => undefined);
          return registration;
        });
      registrationRef.current.catch((err) => console.error("[push] service worker registration failed", err));

      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === "chatmeo:new-message") onMessageRef.current();
      };
      navigator.serviceWorker.addEventListener("message", handleMessage);

      const handleInstallPrompt = (event: Event) => {
        event.preventDefault();
        setInstallPrompt(event as BeforeInstallPromptEvent);
      };
      const handleInstalled = () => setInstallPrompt(null);
      window.addEventListener("beforeinstallprompt", handleInstallPrompt);
      window.addEventListener("appinstalled", handleInstalled);

      return () => {
        navigator.serviceWorker.removeEventListener("message", handleMessage);
        window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
        window.removeEventListener("appinstalled", handleInstalled);
      };
    }
  }, [enabled, scope]);

  // Clear the app badge and any notifications already shown for this chat whenever it's on
  // screen — they're read now.
  useEffect(() => {
    if (!enabled) return;
    const clear = () => {
      if (document.visibilityState !== "visible") return;
      (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
      registrationRef.current
        ?.then((registration) => registration.getNotifications())
        .then((notifications) => notifications.forEach((notification) => notification.close()))
        .catch(() => undefined);
    };
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, [enabled]);

  // Work out the current state, and silently re-sync an already-granted subscription.
  useEffect(() => {
    if (!enabled || !visitorId) return;
    if (!isPushSupported()) {
      setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    if (Notification.permission !== "granted") {
      setState("off");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const registration = await registrationRef.current;
        if (!registration) throw new Error("Service worker unavailable.");
        // Permission is granted, so (re)subscribing never shows a prompt — always make sure a live
        // subscription exists: a missing one (rotated, expired, cleared site data) would otherwise
        // mean replies silently never arrive.
        const subscription = await ensurePushSubscription(registration);
        await postSubscription({ botPublicKey, visitorId, subscription });
        if (!cancelled) setState("on");
      } catch (err) {
        console.error("[push] re-sync failed", err);
        if (!cancelled) setState("off");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, botPublicKey, visitorId, checkNonce]);

  // Coming back to the chat (from settings, from another app) re-checks everything.
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") setCheckNonce((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled]);

  const recheck = useCallback(() => setCheckNonce((n) => n + 1), []);

  /** Re-sends the "notifications are on" confirmation push — the bell's "test it" action. */
  const sendTest = useCallback(async () => {
    if (!visitorId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const registration = await (registrationRef.current ?? navigator.serviceWorker.ready);
      const subscription = await ensurePushSubscription(registration);
      await postSubscription({ botPublicKey, visitorId, subscription, confirm: true });
    } catch (err) {
      setError(friendlyPushError(err));
    } finally {
      setBusy(false);
    }
  }, [botPublicKey, visitorId, busy]);

  const turnOn = useCallback(async () => {
    if (!visitorId || busy) return;
    setError(null);
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    setBusy(true);
    try {
      // Asked first, before any other await: Safari only shows the permission prompt when it's
      // requested directly from the tap itself.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const registration = await (registrationRef.current ?? navigator.serviceWorker.ready);
      const subscription = await ensurePushSubscription(registration);
      await postSubscription({ botPublicKey, visitorId, subscription, confirm: true });
      setState("on");
    } catch (err) {
      console.error("[push] enabling notifications failed", err);
      setError(friendlyPushError(err));
    } finally {
      setBusy(false);
    }
  }, [botPublicKey, visitorId, busy]);

  const turnOff = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const registration = await registrationRef.current;
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/chat/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined);
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const install = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => undefined);
    setInstallPrompt(null);
  }, [installPrompt]);

  return {
    state,
    error,
    busy,
    turnOn,
    turnOff,
    sendTest,
    recheck,
    canInstall: installPrompt !== null && !standalone,
    install,
    standalone,
  };
}

function BellIcon({ off = false }: { off?: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

/** Header bell — tap to turn notifications on or off. Only rendered in the installable app. */
export function NotifyBell({
  state,
  busy,
  onTurnOn,
  onTest,
}: {
  state: NotifyState;
  busy: boolean;
  onTurnOn: () => void;
  /** Notifications are on: tapping sends a test one, so the customer can see it works. */
  onTest: () => void;
}) {
  if (state === "loading" || state === "unsupported") return null;
  const on = state === "on";
  return (
    <button
      type="button"
      className={`cm-bell${on ? " is-on" : ""}`}
      onClick={on ? onTest : onTurnOn}
      disabled={busy || state === "ios-install" || state === "blocked"}
      aria-pressed={on}
      aria-label={on ? "Notifications are on — send a test" : "Turn on notifications"}
      title={on ? "Notifications on · tap to test" : "Notifications off"}
    >
      <BellIcon off={!on} />
    </button>
  );
}

/**
 * The strip under the header that asks for what's needed to reach the customer when they leave:
 * turn on notifications, install the app, or (iOS) add it to the home screen. `urgent` is set while
 * a human has the conversation — the moment a missed reply actually costs something — and makes
 * the strip un-dismissable and more direct.
 */
export function NotifyStrip({
  state,
  error,
  busy,
  urgent,
  canInstall,
  onTurnOn,
  onInstall,
  dismissed,
  onDismiss,
}: {
  state: NotifyState;
  error: string | null;
  busy: boolean;
  urgent: boolean;
  canInstall: boolean;
  onTurnOn: () => void;
  onInstall: () => void;
  dismissed: boolean;
  onDismiss: () => void;
}) {
  if (dismissed && !urgent && !error) return null;

  let content: React.ReactNode = null;
  if (error) {
    content = <span className="cm-strip-text cm-strip-error">{error}</span>;
  } else if (state === "off") {
    content = (
      <>
        <span className="cm-strip-text">
          {urgent ? "Get a notification when we reply — no need to keep this open." : "Get notified when we reply."}
        </span>
        <button type="button" className="cm-strip-btn" onClick={onTurnOn} disabled={busy}>
          {busy ? "Turning on…" : "Turn on"}
        </button>
      </>
    );
  } else if (state === "ios-install") {
    content = (
      <span className="cm-strip-text">
        To get notified when we reply: tap <strong>Share</strong>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="cm-inline-icon">
          <path d="M12 3v13M7 8l5-5 5 5M5 12v8h14v-8" />
        </svg>
        then <strong>Add to Home Screen</strong>, and open the chat from your home screen.
      </span>
    );
  } else if (state === "blocked") {
    content = (
      <span className="cm-strip-text">
        Notifications are blocked for this chat. To get replies, allow notifications for this site in your
        browser or phone settings, then reopen the chat.
      </span>
    );
  } else if (canInstall) {
    content = (
      <>
        <span className="cm-strip-text">Install this chat as an app for quick access.</span>
        <button type="button" className="cm-strip-btn" onClick={onInstall}>
          Install
        </button>
      </>
    );
  }

  if (!content) return null;
  return (
    <div className={`cm-strip${urgent ? " is-urgent" : ""}`} role="status">
      {content}
      {!urgent && (
        <button type="button" className="cm-strip-close" onClick={onDismiss} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}
