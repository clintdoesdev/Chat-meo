"use client";

import { BellOff, BellRing, Globe, Smartphone, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SettingsRow, SettingsSection } from "@/components/app/settings/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { removeDeviceToken, removePushSubscription } from "@/lib/actions/account";
import { useSellerPush } from "@/lib/push/use-seller-push";
import { useHydrated } from "@/lib/use-hydrated";

export type NotificationDevice = {
  id: string;
  kind: "browser" | "android";
  /** "Chrome", "Firefox", "Safari"… worked out from the push service the subscription uses. */
  label: string;
  addedAt: string;
};

export function NotificationSettings({ devices }: { devices: NotificationDevice[] }) {
  const router = useRouter();
  const push = useSellerPush();
  const [removing, startRemoving] = useTransition();
  const [removingId, setRemovingId] = useState<string | null>(null);
  // Dates are written out in the viewer's own locale, so only once we're in their browser.
  const hydrated = useHydrated();

  function remove(device: NotificationDevice) {
    setRemovingId(device.id);
    startRemoving(async () => {
      await (device.kind === "browser" ? removePushSubscription(device.id) : removeDeviceToken(device.id));
      setRemovingId(null);
      router.refresh();
    });
  }

  const on = push.state === "on";

  return (
    <>
      <SettingsSection
        title="Push notifications"
        description="Get notified the moment a bot hands a chat to a human, and for every new message from a customer who's waiting on you."
        aside={
          push.state === "loading" ? null : on ? (
            <Badge tone="ok" dot>
              On for this device
            </Badge>
          ) : (
            <Badge>Off for this device</Badge>
          )
        }
      >
        <div className="divide-y divide-line">
          {push.state === "unsupported" && (
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
              <BellOff size={16} className="mt-0.5 flex-shrink-0" />
              This browser can&apos;t receive push notifications, or they aren&apos;t set up on this Chatmeo server yet. Try Chrome, Edge,
              Firefox or Safari — or install the Android app.
            </p>
          )}

          {push.state === "ios-install" && (
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
              <Smartphone size={16} className="mt-0.5 flex-shrink-0" />
              <span>
                On iPhone and iPad, notifications only work once Chatmeo is on your Home Screen: tap <b className="text-text">Share</b>, then{" "}
                <b className="text-text">Add to Home Screen</b>, open Chatmeo from there, and come back to this page.
              </span>
            </p>
          )}

          {push.state === "blocked" && (
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
              <BellOff size={16} className="mt-0.5 flex-shrink-0 text-bad" />
              <span>
                Notifications are blocked for this site. Click the icon beside the address bar → <b className="text-text">Site settings</b> →{" "}
                <b className="text-text">Notifications</b> and switch it to Allow, then reload this page.
              </span>
            </p>
          )}

          {(push.state === "on" || push.state === "off" || push.state === "loading") && (
            <>
              <SettingsRow title="This device" description="Notifications for this browser on this device.">
                <Switch
                  label="Push notifications on this device"
                  checked={on}
                  disabled={push.busy || push.state === "loading"}
                  onChange={(next) => void (next ? push.turnOn() : push.turnOff())}
                />
              </SettingsRow>
              <SettingsRow title="Send a test" description="Sends a notification to every device on your account, to check they arrive.">
                <Button icon={<BellRing size={15} />} loading={push.testing} onClick={() => void push.sendTest()}>
                  Send test
                </Button>
              </SettingsRow>
            </>
          )}
        </div>

        {push.error && (
          <p role="alert" className="mt-3 text-[12.5px] text-bad">
            {push.error}
          </p>
        )}
        {push.testResult && (
          <p role="status" className="mt-3 whitespace-pre-line rounded-control bg-surface-2 px-3 py-2 text-[12.5px] leading-relaxed text-muted">
            {push.testResult}
          </p>
        )}
      </SettingsSection>

      <SettingsSection
        title="Devices"
        description="Every browser and phone that gets your notifications. Remove one you no longer use."
        aside={<Badge>{devices.length}</Badge>}
      >
        {devices.length === 0 ? (
          <p className="text-[13px] text-muted">No devices yet — turn on notifications above, or sign in to the Android app.</p>
        ) : (
          <ul className="divide-y divide-line">
            {devices.map((device) => (
              <li key={device.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-control bg-surface-2 text-muted ring-1 ring-line">
                  {device.kind === "android" ? <Smartphone size={16} /> : <Globe size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{device.label}</span>
                  <span className="block text-[12.5px] text-faint">
                    {hydrated ? `Added ${new Date(device.addedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}` : "\u00a0"}
                  </span>
                </span>
                <IconButton label={`Remove ${device.label}`} tone="danger" disabled={removing && removingId === device.id} onClick={() => remove(device)}>
                  <Trash2 size={15} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection
        title="Email"
        description="Account emails are always on: a notice each time someone signs in to your account, and alerts when your password or two-factor settings change."
      />
    </>
  );
}
