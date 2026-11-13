"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell, CodeInput } from "@/components/auth/auth-shell";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, FieldError, Input, Label } from "@/components/ui/field";
import { requestPasswordReset, resetPassword } from "@/lib/actions/forgot-password";

type Step = "request" | "reset" | "done";

export function ForgotPasswordCard() {
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const submittedEmail = String(new FormData(event.currentTarget).get("email") ?? "")
      .trim()
      .toLowerCase();

    await requestPasswordReset(submittedEmail);

    setPending(false);
    setEmail(submittedEmail);
    setStep("reset");
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const result = await resetPassword(email, String(formData.get("code") ?? ""), String(formData.get("password") ?? ""));
    setPending(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    setStep("done");
  }

  const signInLink = (
    <>
      Remembered it?{" "}
      <Link href="/signin" className="font-medium text-accent-text hover:underline">
        Sign in
      </Link>
    </>
  );

  if (step === "done") {
    return (
      <AuthShell title="Password updated" description="You can now sign in with your new password.">
        <div className="mb-5 flex items-center gap-2.5 rounded-control bg-ok-soft px-3.5 py-3 text-[13.5px] font-medium text-ok">
          <CircleCheck size={17} />
          Your password has been changed.
        </div>
        <Link href="/signin" className={buttonClass({ variant: "primary", size: "lg", className: "w-full" })}>
          Sign in
        </Link>
      </AuthShell>
    );
  }

  if (step === "reset") {
    return (
      <AuthShell
        title="Check your email"
        description={
          <>
            If <span className="font-medium text-text">{email}</span> has an account, we&apos;ve sent it a 6-digit reset code. Enter it with your new password.
          </>
        }
        footer={signInLink}
      >
        <form onSubmit={handleReset} className="flex flex-col gap-4">
          <div>
            <Label htmlFor="code">Reset code</Label>
            <CodeInput autoFocus />
          </div>
          <Field label="New password" htmlFor="password">
            <Input id="password" name="password" type="password" placeholder="At least 8 characters" autoComplete="new-password" minLength={8} required />
          </Field>
          <FieldError>{error}</FieldError>
          <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
            Update password
          </Button>
          <button type="button" className="text-[13px] text-muted hover:text-text" onClick={() => setStep("request")}>
            Use a different email
          </button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Reset your password" description="Enter your account's email and we'll send you a code to set a new password." footer={signInLink}>
      <form onSubmit={handleRequest} className="flex flex-col gap-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required autoFocus defaultValue={email} />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
          Send reset code
        </Button>
      </form>
    </AuthShell>
  );
}
