"use client";

import { Bell, BellOff, Download, Mail, Share, SquarePlus, Smartphone } from "lucide-react";
import { useState } from "react";
import type { NotifyState } from "@/components/widget/customer-notifications";

/**
 * The customer chat app's mandatory "stay reachable" screen. It covers the chat until the
 * customer can actually be reached when they leave:
 *
 * - notifications on (the normal case) — one tap, and the browser's own permission prompt;
 * - or, where that's impossible right now (an iPhone that hasn't added the app to its home screen,
 *   notifications blocked in settings, an in-app browser with no push support), an email address
 *   for the reply instead — so nobody is ever trapped, and every reply still has a way to them.
 *
 * Installing the app is offered alongside whenever the browser supports it.
 */
export function NotificationGate({
  botName,
  state,
  busy,
  error,
  canInstall,
  onTurnOn,
  onInstall,
  onRecheck,
  onEmailSaved,
  saveEmail,
}: {
  botName: string;
  state: NotifyState;
  busy: boolean;
  error: string | null;
  canInstall: boolean;
  onTurnOn: () => void;
  onInstall: () => void;
  onRecheck: () => void;
  onEmailSaved: () => void;
  saveEmail: (email: string) => Promise<string | null>;
}) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    setSavingEmail(true);
    setEmailError(null);
    const problem = await saveEmail(email);
    setSavingEmail(false);
    if (problem) setEmailError(problem);
    else onEmailSaved();
  }

  const emailFallback = (
    <form className="cm-gate-email" onSubmit={submitEmail}>
      <label htmlFor="cm-gate-email" className="cm-gate-email-label">
        <Mail size={15} /> Or get our reply by email
      </label>
      <div className="cm-gate-email-row">
        <input
          id="cm-gate-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button type="submit" disabled={savingEmail || !email.trim()}>
          {savingEmail ? "Saving…" : "Use email"}
        </button>
      </div>
      {emailError && <p className="cm-gate-error">{emailError}</p>}
    </form>
  );

  let body: React.ReactNode;
  if (state === "ios-install") {
    body = (
      <>
        <div className="cm-gate-icon">
          <Smartphone size={30} />
        </div>
        <h2>Add {botName} to your Home Screen</h2>
        <p>On iPhone, replies can only reach you once the chat is on your Home Screen. It takes 10 seconds:</p>
        <ol className="cm-gate-steps">
          <li>
            <span className="cm-gate-step-icon">
              <Share size={17} />
            </span>
            Tap <b>Share</b> in Safari&apos;s toolbar
          </li>
          <li>
            <span className="cm-gate-step-icon">
              <SquarePlus size={17} />
            </span>
            Choose <b>Add to Home Screen</b>
          </li>
          <li>
            <span className="cm-gate-step-icon">
              <Bell size={17} />
            </span>
            Open it from your Home Screen and allow notifications
          </li>
        </ol>
        {emailFallback}
      </>
    );
  } else if (state === "blocked") {
    body = (
      <>
        <div className="cm-gate-icon is-warn">
          <BellOff size={30} />
        </div>
        <h2>Notifications are blocked</h2>
        <p>
          We can&apos;t tell you when we reply. Tap the icon beside the address bar (or open your phone&apos;s Settings →
          Notifications), allow notifications for this site, then come back.
        </p>
        <button type="button" className="cm-gate-primary" onClick={onRecheck}>
          I&apos;ve allowed them — check again
        </button>
        {emailFallback}
      </>
    );
  } else if (state === "unsupported") {
    body = (
      <>
        <div className="cm-gate-icon is-warn">
          <BellOff size={30} />
        </div>
        <h2>Open this chat in your browser</h2>
        <p>
          This app&apos;s built-in browser can&apos;t show notifications, so you&apos;d miss our reply. Open the menu (⋯) and
          choose <b>Open in Chrome</b> / <b>Open in Safari</b>.
        </p>
        <button
          type="button"
          className="cm-gate-primary"
          onClick={() => void navigator.clipboard?.writeText(window.location.href).catch(() => undefined)}
        >
          Copy chat link
        </button>
        {emailFallback}
      </>
    );
  } else {
    body = (
      <>
        <div className="cm-gate-icon">
          <Bell size={30} />
        </div>
        <h2>Get our reply instantly</h2>
        <p>
          Turn on notifications so {botName} can reach you the moment we reply — even when this chat is closed.
        </p>
        <button type="button" className="cm-gate-primary" onClick={onTurnOn} disabled={busy}>
          {busy ? "Turning on…" : "Turn on notifications"}
        </button>
        {canInstall && (
          <button type="button" className="cm-gate-secondary" onClick={onInstall}>
            <Download size={16} /> Install the app too
          </button>
        )}
        {error && <p className="cm-gate-error">{error}</p>}
      </>
    );
  }

  return (
    <div className="cm-gate" role="dialog" aria-modal="true" aria-labelledby="cm-gate-title">
      <div className="cm-gate-card" id="cm-gate-title">
        {body}
      </div>
    </div>
  );
}
