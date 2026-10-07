"use client";

import { useEffect, useState } from "react";
import { CommsBellIcon } from "@/components/icons";
import { subscribeToPush, unsubscribeFromPush } from "@/lib/actions/push";
import { ensurePushSubscription, isIos, isPushSupported, isStandalone, serviceWorkerUrl } from "@/lib/push/client";
import type { PushDiagnostics } from "@/lib/push/send";

function describeTestResult(result: PushDiagnostics): string {
  const fcm = !result.fcm.configured
    ? result.fcm.configError
      ? `FCM: Firebase key is set but invalid — ${result.fcm.configError}`
      : "FCM: server has no Firebase key configured."
    : result.fcm.tokenCount === 0
      ? "FCM: no Android device token on file."
      : result.fcm.sent > 0
        ? `FCM: sent to ${result.fcm.sent}/${result.fcm.tokenCount} device(s).`
        : `FCM: send failed — ${result.fcm.failed.map((f) => `${f.code ?? "error"}: ${f.message}`).join("; ")}`;

  const web = !result.webPush.configured
    ? result.webPush.configError
      ? `Web push: VAPID keys are set but invalid — ${result.webPush.configError}`
      : "Web push: server has no VAPID keys configured."
    : result.webPush.subscriptionCount === 0
      ? "Web push: no browser subscription on file."
      : result.webPush.sent > 0
        ? `Web push: sent to ${result.webPush.sent}/${result.webPush.subscriptionCount} subscription(s).`
        : `Web push: send failed — ${result.webPush.failed.map((f) => `${f.statusCode ?? "error"}: ${f.message}`).join("; ")}`;

  return `${fcm}\n${web}`;
}

/** Row inside NotificationsMenu's dropdown that turns browser push on/off for this device —
 * handoffs and new inbox messages (see src/lib/push/send.ts for what triggers a send). Renders
 * nothing when the browser doesn't support the Push API, or NEXT_PUBLIC_VAPID_PUBLIC_KEY isn't
 * configured, so a beta deploy without VAPID keys set just quietly omits the row. */
export function PushSubscriptionToggle() {
  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);

  useEffect(() => {
    if (!isPushSupported()) {
      // iOS only exposes the Push API to a home-screen app — say so rather than hiding the row.
      if (isIos() && !isStandalone()) setIosNeedsInstall(true);
      return;
    }
    setSupported(true);

    navigator.serviceWorker
      .register(serviceWorkerUrl("/sw.js"), { updateViaCache: "none" })
      .then(async (registration) => {
        void registration.update().catch(() => undefined);
        const existing = await registration.pushManager.getSubscription();
        if (!existing || Notification.permission !== "granted") {
          setSubscribed(false);
          return;
        }
        // Self-heal on every load: re-send the current subscription (re-creating it first if it
        // was made with an old VAPID key), so a subscription the browser rotated or the server
        // pruned starts working again without the seller having to notice anything was wrong.
        const subscription = await ensurePushSubscription(registration);
        await subscribeToPush(subscription);
        setSubscribed(true);
      })
      .catch((error) => console.error("[push] service worker registration/re-sync failed", error));
  }, []);

  async function handleToggle() {
    if (busy) return;
    setBusy(true);
    setToggleError(null);

    try {
      if (subscribed) {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (existing) {
          await unsubscribeFromPush(existing.endpoint);
          await existing.unsubscribe();
        }
        setSubscribed(false);
        return;
      }

      // Browsers refuse to show the permission prompt again once it's been denied for this site
      // — requestPermission() just silently resolves "denied" with no UI at all, which is
      // indistinguishable from "the button did nothing" without this check. The fix isn't
      // anything this code can do — the user has to clear it from the browser's own site
      // settings (padlock/site-info icon in the address bar → Permissions → Notifications).
      if (Notification.permission === "denied") {
        setToggleError(
          "Notifications are blocked for this site in your browser. Tap the icon next to the address bar → site settings → Notifications, and change it from Block to Allow (or reset it), then try again.",
        );
        return;
      }

      // Asked before any other await — Safari only shows the prompt when it's requested directly
      // from the tap itself.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setToggleError("Notification permission wasn't granted.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await ensurePushSubscription(registration);
      const result = await subscribeToPush(subscription);
      if (result.error) {
        setToggleError(result.error);
        return;
      }
      setSubscribed(true);
    } catch (error) {
      console.error("[push] toggle failed", error);
      setToggleError(error instanceof Error ? error.message : "Something went wrong enabling notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    if (testing) return;
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch("/api/push/test");
      const bodyText = await response.text();
      if (!response.ok) {
        setTestResult(`HTTP ${response.status} — ${bodyText.slice(0, 300)}`);
        return;
      }
      const json = JSON.parse(bodyText) as PushDiagnostics | { error: string };
      setTestResult("error" in json ? json.error : describeTestResult(json));
    } catch (error) {
      setTestResult(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setTesting(false);
    }
  }

  if (iosNeedsInstall) {
    return (
      <p className="px-3 py-2 text-[11.5px] leading-relaxed text-muted">
        To get push notifications on iPhone/iPad: tap Share → Add to Home Screen, then open Chatmeo from
        your home screen and turn them on here.
      </p>
    );
  }
  if (!supported) return null;

  return (
    <>
      <button
        type="button"
        data-fx-skip
        onClick={handleToggle}
        disabled={busy}
        aria-pressed={subscribed}
        className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2.5 text-left text-[12.5px] font-medium text-muted transition-colors hover:bg-card-2 hover:text-text disabled:opacity-50"
      >
        <CommsBellIcon size={13} className={subscribed ? "text-orange-2" : undefined} />
        {subscribed ? "Push notifications on" : "Enable push notifications"}
      </button>
      {toggleError ? <p className="whitespace-pre-line px-3 py-1 text-[11px] text-bad">{toggleError}</p> : null}
      {subscribed ? (
        <button
          type="button"
          data-fx-skip
          onClick={handleTest}
          disabled={testing}
          className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2.5 text-left text-[12.5px] font-medium text-muted transition-colors hover:bg-card-2 hover:text-text disabled:opacity-50"
        >
          <CommsBellIcon size={13} />
          {testing ? "Sending…" : "Send test notification"}
        </button>
      ) : null}
      {testResult ? <p className="whitespace-pre-line px-3 py-1 text-[11px] text-muted">{testResult}</p> : null}
    </>
  );
}
