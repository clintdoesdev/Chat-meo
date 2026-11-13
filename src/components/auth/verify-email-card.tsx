"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { AuthShell, CodeInput } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { FieldError, Label } from "@/components/ui/field";
import { signOutAction } from "@/lib/actions/auth";
import { resendVerificationCode, verifyEmailCode } from "@/lib/actions/verify-email";

export function VerifyEmailCard({ email }: { email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, startSignOut] = useTransition();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);

    const result = await verifyEmailCode(String(new FormData(event.currentTarget).get("code") ?? ""));
    setPending(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    router.push("/app");
    router.refresh();
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    setResending(true);
    await resendVerificationCode();
    setResending(false);
    setNotice("If a code was due, we've sent a fresh one.");
  }

  return (
    <AuthShell
      title="Verify your email"
      description={
        <>
          We sent a 6-digit code to <span className="font-medium text-text">{email}</span>. Enter it to finish setting up your account.
        </>
      }
      footer={
        <>
          Wrong address?{" "}
          <button type="button" disabled={signingOut} className="font-medium text-accent-text hover:underline disabled:opacity-60" onClick={() => startSignOut(() => signOutAction())}>
            Sign out
          </button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="code">Verification code</Label>
          <CodeInput autoFocus />
          <FieldError>{error}</FieldError>
          {notice && (
            <p role="status" className="mt-1.5 text-[12.5px] text-muted">
              {notice}
            </p>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
          Verify email
        </Button>
        <Button variant="ghost" loading={resending} onClick={handleResend} className="w-full">
          Send a new code
        </Button>
      </form>
    </AuthShell>
  );
}
