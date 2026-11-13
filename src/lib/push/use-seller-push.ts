"use client";

import { useCallback, useEffect, useState } from "react";
import { subscribeToPush, unsubscribeFromPush } from "@/lib/actions/push";
import { ensurePushSubscription, friendlyPushError, isIos, isPushSupported, isStandalone, serviceWorkerUrl } from "@/lib/push/client";
import type { PushDiagnostics } from "@/lib/push/send";

/**
 * - `loading`: not worked out yet (first render).
 * - `unsupported`: this browser can't do Web Push, or the server has no VAPID key.
 * - `ios-install`: iPhone/iPad in a browser tab — iOS only allows push for a home-screen app.
 * - `blocked`: notifications were denied for this site; only the browser's settings can undo it.
 * - `off` / `on`: supported, and this device is / isn't subscribed.
 */
export type SellerPushState = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

const SW_PATH = "/sw.js";

function registerWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(serviceWorkerUrl(SW_PATH), { updateViaCache: "none" });
}

/**
 * Re-sends this browser's existing push subscription to the server (re-creating it first if it
 * was made with an old VAPID key). Runs on every dashboard load so a subscription the browser
 * rotated, or a row the server pruned, heals itself without the seller noticing anything was
 * wrong. Never prompts: it only acts when permission is already granted.
 */
export async function syncSellerPush(): Promise<SellerPushState> {
  if (!isPushSupported()) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await registerWorker();
  void registration.update().catch(() => undefined);
  const existing = await registration.pushManager.getSubscription();
  if (!existing || Notification.permission !== "granted") return "off";
  const subscription = await ensurePushSubscription(registration);
  const result = await subscribeToPush(subscription);
  return result.error ? "off" : "on";
}

function describeTestResult(result: PushDiagnostics): string {
  const web = !result.webPush.configured
    ? result.webPush.configError
      ? `Browser push: the server's VAPID keys are invalid — ${result.webPush.configError}`
      : "Browser push: the server has no VAPID keys configured."
    : result.webPush.subscriptionCount === 0
      ? "Browser push: no browser is subscribed yet."
      : result.webPush.sent > 0
        ? `Browser push: sent to ${result.webPush.sent} of ${result.webPush.subscriptionCount} browser${result.webPush.subscriptionCount === 1 ? "" : "s"}.`
        : `Browser push: failed — ${result.webPush.failed.map((f) => `${f.statusCode ?? "error"}: ${f.message}`).join("; ")}`;

  const fcm = !result.fcm.configured
    ? result.fcm.configError
      ? `Android app: the server's Firebase key is invalid — ${result.fcm.configError}`
      : null
    : result.fcm.tokenCount === 0
      ? null
      : result.fcm.sent > 0
        ? `Android app: sent to ${result.fcm.sent} of ${result.fcm.tokenCount} device${result.fcm.tokenCount === 1 ? "" : "s"}.`
        : `Android app: failed — ${result.fcm.failed.map((f) => `${f.code ?? "error"}: ${f.message}`).join("; ")}`;

  return fcm ? `${web}\n${fcm}` : web;
}

/** Everything Settings → Notifications needs to turn seller push on/off for this device and
 * send a test notification. */
export function useSellerPush() {
  const [state, setState] = useState<SellerPushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    syncSellerPush()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch((err) => {
        console.error("[push] service worker registration/re-sync failed", err);
        if (!cancelled) setState("off");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const turnOn = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // Browsers never show the prompt again once it's been denied — say so instead of the
      // button appearing to do nothing.
      if (Notification.permission === "denied") {
        setState("blocked");
        return;
      }
      // Asked before any other await: Safari only shows the prompt when it's requested directly
      // from the tap itself.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        if (permission !== "denied") setError("Notification permission wasn't granted.");
        return;
      }
      const registration = await registerWorker();
      await navigator.serviceWorker.ready;
      const subscription = await ensurePushSubscription(registration);
      const result = await subscribeToPush(subscription);
      if (result.error) {
        setError(result.error);
        return;
      }
      setState("on");
    } catch (err) {
      console.error("[push] enabling notifications failed", err);
      setError(friendlyPushError(err, "Chatmeo"));
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const turnOff = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await unsubscribeFromPush(existing.endpoint);
        await existing.unsubscribe();
      }
      setState("off");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong turning off notifications.");
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const sendTest = useCallback(async () => {
    if (testing) return;
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch("/api/push/test");
      const bodyText = await response.text();
      if (!response.ok) {
        setTestResult(`Couldn't send (HTTP ${response.status}).`);
        return;
      }
      const json = JSON.parse(bodyText) as PushDiagnostics | { error: string };
      setTestResult("error" in json ? json.error : describeTestResult(json));
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setTesting(false);
    }
  }, [testing]);

  return { state, busy, error, turnOn, turnOff, testing, testResult, sendTest };
}
