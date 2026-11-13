"use client";

import { Mail, ShieldCheck, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { SettingsSection } from "@/components/app/settings/settings-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/field";
import { beginTotpSetup, cancelTotpSetup, confirmTotpSetup, disableTwoFactor, enableEmailTwoFactor } from "@/lib/actions/two-factor";

type Status = "off" | "email" | "totp";
type View = "picker" | "totp-setup" | "status";

export function TwoFactorSettings({
  initialStatus,
  hasPassword,
  pendingTotp,
}: {
  initialStatus: Status;
  hasPassword: boolean;
  pendingTotp: { qrDataUrl: string; secret: string } | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>(initialStatus);
  const [view, setView] = useState<View>(initialStatus === "off" ? (pendingTotp ? "totp-setup" : "picker") : "status");
  const [totpData, setTotpData] = useState(pendingTotp);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEnableEmail() {
    if (!hasPassword || pending) return;
    setPending(true);
    setError(null);
    const result = await enableEmailTwoFactor();
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setStatus("email");
    setView("status");
    router.refresh();
  }

  async function handleStartTotpSetup() {
    if (!hasPassword || pending) return;
    setPending(true);
    setError(null);
    const result = await beginTotpSetup();
    setPending(false);
    if (result.error || !result.qrDataUrl || !result.secret) {
      setError(result.error ?? "Couldn't start setup. Try again.");
      return;
    }
    setTotpData({ qrDataUrl: result.qrDataUrl, secret: result.secret });
    setView("totp-setup");
  }

  async function handleConfirmTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    setPending(true);
    setError(null);
    const result = await confirmTotpSetup(code);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setStatus("totp");
    setView("status");
    router.refresh();
  }

  async function handleCancelTotpSetup() {
    if (pending) return;
    setPending(true);
    await cancelTotpSetup();
    setPending(false);
    setTotpData(null);
    setError(null);
    setView("picker");
  }

  async function handleDisable() {
    if (pending) return;
    setPending(true);
    setError(null);
    const result = await disableTwoFactor();
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setStatus("off");
    setView("picker");
    router.refresh();
  }

  return (
    <SettingsSection
      title="Two-factor authentication"
      description={
        !hasPassword
          ? "Add a password above first — two-factor codes are a second step after your password."
          : status === "off"
            ? "Ask for a one-time code after your password, so a stolen password alone can't get in."
            : status === "email"
              ? "We email you a one-time code each time you sign in with your password."
              : "You enter a code from your authenticator app each time you sign in with your password."
      }
      aside={
        status === "off" ? (
          <Badge>Off</Badge>
        ) : (
          <Badge tone="ok" dot>
            On
          </Badge>
        )
      }
      footer={
        view === "status" ? (
          <Button variant="danger-ghost" loading={pending} onClick={handleDisable}>
            Turn off two-factor
          </Button>
        ) : undefined
      }
    >
      {hasPassword && view === "picker" && (
        <div className="grid gap-2.5 min-[640px]:grid-cols-2">
          <MethodOption
            icon={<Mail size={17} />}
            title="Email code"
            description="We email you a one-time code at sign-in."
            disabled={pending}
            onClick={handleEnableEmail}
          />
          <MethodOption
            icon={<Smartphone size={17} />}
            title="Authenticator app"
            description="Use Google Authenticator, 1Password, Authy or similar."
            disabled={pending}
            onClick={handleStartTotpSetup}
          />
        </div>
      )}

      {view === "totp-setup" && totpData && (
        <div className="grid gap-5 min-[640px]:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex h-[204px] w-[204px] items-center justify-center rounded-card bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, no next/image benefit */}
            <img src={totpData.qrDataUrl} alt="Authenticator app QR code" width={180} height={180} />
          </div>
          <div className="flex min-w-0 flex-col gap-3.5">
            <p className="text-[13px] leading-relaxed text-muted">Scan the QR code with your authenticator app, then enter the 6-digit code it shows.</p>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
              <p className="text-[11.5px] font-medium uppercase tracking-wider text-faint">Can&apos;t scan it? Enter this key</p>
              <p className="mt-1 break-all font-mono text-[12.5px]">{totpData.secret}</p>
            </div>
            <form onSubmit={handleConfirmTotp} className="flex flex-col gap-2.5">
              <div>
                <Label htmlFor="totp-code">Code from your app</Label>
                <Input
                  id="totp-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  placeholder="123456"
                  className="max-w-[180px] text-center font-mono text-[18px] tracking-[.3em] min-[640px]:text-[18px]"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="primary" loading={pending}>
                  Turn on
                </Button>
                <Button onClick={handleCancelTotpSetup} disabled={pending}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {view === "status" && (
        <div className="flex items-center gap-2.5 rounded-control bg-ok-soft px-3.5 py-2.5 text-[13px] font-medium text-ok">
          <ShieldCheck size={16} />
          {status === "email" ? "Protected with an emailed code" : "Protected with an authenticator app"}
        </div>
      )}

      <FieldError>{error}</FieldError>
    </SettingsSection>
  );
}

function MethodOption({
  icon,
  title,
  description,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-3 rounded-control border border-line-strong p-3.5 text-left transition-colors hover:border-accent/60 hover:bg-surface-2 disabled:opacity-60"
    >
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent-text">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium">{title}</span>
        <span className="block text-[12.5px] text-muted">{description}</span>
      </span>
    </button>
  );
}
