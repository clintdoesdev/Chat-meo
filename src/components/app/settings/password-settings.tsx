"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SavedNote, SettingsSection } from "@/components/app/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input } from "@/components/ui/field";
import { changePassword } from "@/lib/actions/account";

const MIN_LENGTH = 8;

/** 0–4: how many of "long enough", "longer still", "mixed case", "has a digit or symbol" hold. */
function strength(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= MIN_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^a-zA-Z0-9]/.test(password)) score += 1;
  return score;
}

const STRENGTH_LABEL = ["", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOR = ["", "bg-bad", "bg-warn", "bg-ok", "bg-ok"];

export function PasswordSettings({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const score = strength(next);
  const mismatch = confirm.length > 0 && confirm !== next;
  const ready = next.length >= MIN_LENGTH && confirm === next && (!hasPassword || current.length > 0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !ready) return;
    setPending(true);
    setError(null);
    setSaved(false);
    const result = await changePassword({ currentPassword: hasPassword ? current : undefined, newPassword: next });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    setSaved(true);
    router.refresh();
  }

  const type = show ? "text" : "password";

  return (
    <form onSubmit={handleSubmit}>
      <SettingsSection
        title={hasPassword ? "Password" : "Add a password"}
        description={
          hasPassword
            ? "Use a password you don't use anywhere else. We'll email you when it changes."
            : "You sign in with Google. Adding a password gives you a second way in, and lets you turn on two-factor authentication."
        }
        footer={
          <>
            <SavedNote show={saved}>{hasPassword ? "Password changed" : "Password added"}</SavedNote>
            <Button type="submit" variant="primary" loading={pending} disabled={!ready}>
              {hasPassword ? "Change password" : "Add password"}
            </Button>
          </>
        }
      >
        <div className="grid max-w-[420px] gap-4">
          {hasPassword && (
            <Field label="Current password" htmlFor="current-password">
              <Input
                id="current-password"
                type={type}
                autoComplete="current-password"
                value={current}
                onChange={(event) => {
                  setCurrent(event.target.value);
                  setSaved(false);
                }}
              />
            </Field>
          )}
          <div>
            <Field label="New password" htmlFor="new-password">
              <div className="relative">
                <Input
                  id="new-password"
                  type={type}
                  autoComplete="new-password"
                  minLength={MIN_LENGTH}
                  value={next}
                  className="pr-10"
                  onChange={(event) => {
                    setNext(event.target.value);
                    setSaved(false);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShow((value) => !value)}
                  aria-label={show ? "Hide passwords" : "Show passwords"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-text"
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <div className="mt-2 flex items-center gap-2" aria-live="polite">
              <div className="flex flex-1 gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((step) => (
                  <span key={step} className={`h-1 flex-1 rounded-full ${score >= step ? STRENGTH_COLOR[score] : "bg-surface-3"}`} />
                ))}
              </div>
              <span className="min-w-[70px] whitespace-nowrap text-right text-[12px] text-faint">{next ? STRENGTH_LABEL[score] || "Too short" : `${MIN_LENGTH}+ characters`}</span>
            </div>
          </div>
          <Field label="Confirm new password" htmlFor="confirm-password" error={mismatch ? "The two passwords don't match." : undefined}>
            <Input id="confirm-password" type={type} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          </Field>
          <FieldError>{error}</FieldError>
        </div>
      </SettingsSection>
    </form>
  );
}
