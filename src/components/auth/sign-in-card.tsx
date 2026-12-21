"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthShell, CodeInput } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input, Label } from "@/components/ui/field";
import { googleSignInAction } from "@/lib/actions/auth";
import { registerUser } from "@/lib/actions/register";
import { safeCallbackPath } from "@/lib/auth-redirect";

type Mode = "in" | "up";
type Step = "form" | "twoFactor";

const ACCOUNT_DISABLED_MESSAGE = "This account has been disabled. Contact support@chatmeo.app if you think this is a mistake.";

// Remembered on this device only, so a returning user lands on a ready-to-go sign-in form.
const LAST_EMAIL_KEY = "chatmeo:last-email";
const LAST_METHOD_KEY = "chatmeo:last-sign-in";

function readRemembered(): { email: string | null; method: string | null } {
  try {
    return { email: localStorage.getItem(LAST_EMAIL_KEY), method: localStorage.getItem(LAST_METHOD_KEY) };
  } catch {
    return { email: null, method: null };
  }
}

function remember(method: "password" | "google", email?: string) {
  try {
    localStorage.setItem(LAST_METHOD_KEY, method);
    if (email) localStorage.setItem(LAST_EMAIL_KEY, email.trim().toLowerCase());
  } catch {
    // Private mode or storage disabled — nothing to remember, nothing breaks.
  }
}

function forget() {
  try {
    localStorage.removeItem(LAST_EMAIL_KEY);
    localStorage.removeItem(LAST_METHOD_KEY);
  } catch {
    // Ignore.
  }
}

function authErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code === "AccessDenied") return "That sign-in was denied. Please try again.";
  if (code === "AccountDisabled") return ACCOUNT_DISABLED_MESSAGE;
  if (code === "SessionEnded") return "You've been signed out. Sign in again to continue.";
  if (code === "SignupsClosed") return "Chatmeo's beta is full right now. Check back soon.";
  return "Something went wrong signing in — please try again.";
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 5.4c1.8 0 3 .8 3.7 1.4l2.7-2.6C16.8 2.6 14.6 1.6 12 1.6 8 1.6 4.6 3.9 3 7.2l3.1 2.4C7 7.2 9.3 5.4 12 5.4z" />
      <path fill="#4285F4" d="M22.4 12.2c0-.8-.1-1.4-.2-2H12v4h5.9c-.2 1.3-1 3.2-2.9 4.5l3 2.3c2.1-2 3.4-4.9 3.4-8.8z" />
      <path fill="#FBBC05" d="M6.1 14.4A6.6 6.6 0 015.8 12c0-.8.1-1.6.3-2.4L3 7.2A11 11 0 001.9 12c0 1.7.4 3.4 1.1 4.8l3.1-2.4z" />
      <path fill="#34A853" d="M12 22.4c2.6 0 4.8-.9 6.4-2.4l-3-2.3c-.8.6-1.9 1-3.4 1-2.7 0-5-1.8-5.9-4.3L3 16.8c1.6 3.3 5 5.6 9 5.6z" />
    </svg>
  );
}

export function SignInCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safeCallbackPath(searchParams.get("callbackUrl"));

  const [mode, setMode] = useState<Mode>(searchParams.get("mode") === "up" ? "up" : "in");
  const [step, setStep] = useState<Step>("form");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(authErrorMessage(searchParams.get("error")));
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [twoFactorMethod, setTwoFactorMethod] = useState<"email" | "totp" | null>(null);
  const [rememberedEmail, setRememberedEmail] = useState<string | null>(null);
  const [lastMethod, setLastMethod] = useState<string | null>(null);
  const lastSubmittedEmail = useRef<string>("");

  // Read after mount (localStorage doesn't exist on the server). A remembered email is filled in
  // and the cursor goes straight to the password.
  useEffect(() => {
    const remembered = readRemembered();
    setLastMethod(remembered.method);
    if (remembered.email && searchParams.get("mode") !== "up") {
      setRememberedEmail(remembered.email);
      requestAnimationFrame(() => document.getElementById("password")?.focus());
    }
  }, [searchParams]);

  function notMe() {
    forget();
    setRememberedEmail(null);
    setLastMethod(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "");
    // registerUser stores addresses lower-cased, so sign the new account in with that same form.
    const rawEmail = String(formData.get("email") ?? "");
    const email = mode === "up" ? rawEmail.trim().toLowerCase() : rawEmail;
    const password = String(formData.get("password") ?? "");
    lastSubmittedEmail.current = email;

    if (mode === "up") {
      const registered = await registerUser({ name, email, password });
      if (registered.error) {
        setPending(false);
        setError(registered.error);
        return;
      }
    }

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
      // Without an explicit redirectTo, next-auth/react defaults it to window.location.href and
      // then reads `?error=` off the returned URL to decide whether sign-in failed — so if this
      // page was ever reached via /signin?error=… (pages.error points here), every later sign-in
      // "fails" client-side even though the server accepted it and set the session cookie.
      redirectTo: callbackUrl,
    });

    setPending(false);

    if (result?.code === "TwoFactorRequiredEmail" || result?.code === "TwoFactorRequiredTotp") {
      setCredentials({ email, password });
      setTwoFactorMethod(result.code === "TwoFactorRequiredTotp" ? "totp" : "email");
      setStep("twoFactor");
      return;
    }

    if (result?.code === "AccountDisabled") {
      setError(ACCOUNT_DISABLED_MESSAGE);
      return;
    }

    if (result?.error) {
      setError(
        mode === "up"
          ? "If that email is new, check your inbox to verify your account — otherwise sign in instead."
          : "That email and password don't match.",
      );
      return;
    }

    remember("password", credentials?.email ?? lastSubmittedEmail.current);
    router.push(callbackUrl);
    router.refresh();
  }

  async function handleTwoFactorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!credentials) return;
    setError(null);
    setPending(true);

    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    const result = await signIn("credentials", {
      email: credentials.email,
      password: credentials.password,
      code,
      redirect: false,
      redirectTo: callbackUrl,
    });

    setPending(false);

    if (result?.code === "AccountDisabled") {
      setError(ACCOUNT_DISABLED_MESSAGE);
      backToForm();
      return;
    }

    if (result?.code === "InvalidTwoFactorCode") {
      setError("That code isn't right or has expired.");
      return;
    }

    if (result?.error) {
      setError("Something went wrong — please try signing in again.");
      backToForm();
      return;
    }

    remember("password", credentials?.email ?? lastSubmittedEmail.current);
    router.push(callbackUrl);
    router.refresh();
  }

  function backToForm() {
    setStep("form");
    setCredentials(null);
    setTwoFactorMethod(null);
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  if (step === "twoFactor") {
    return (
      <AuthShell
        title="One more step"
        description={
          twoFactorMethod === "totp"
            ? "Enter the 6-digit code from your authenticator app."
            : `Enter the 6-digit code we just emailed to ${credentials?.email}.`
        }
        footer={
          <button
            type="button"
            className="font-medium text-accent-text hover:underline"
            onClick={() => {
              backToForm();
              setError(null);
            }}
          >
            Back to sign in
          </button>
        }
      >
        <form onSubmit={handleTwoFactorSubmit} className="flex flex-col gap-4">
          <div>
            <Label htmlFor="code">{twoFactorMethod === "totp" ? "Authenticator code" : "Verification code"}</Label>
            <CodeInput autoFocus />
            <FieldError>{error}</FieldError>
          </div>
          <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
            Verify
          </Button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={mode === "in" ? "Welcome back" : "Create your account"}
      description={
        mode === "up"
          ? "Free to start — build your first bot in a few minutes."
          : lastMethod === "google" && !rememberedEmail
            ? "Last time you signed in with Google."
            : "Sign in to your bots and inbox."
      }
      footer={
        mode === "in" ? (
          <>
            New to Chatmeo?{" "}
            <button type="button" className="font-medium text-accent-text hover:underline" onClick={() => switchMode("up")}>
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button type="button" className="font-medium text-accent-text hover:underline" onClick={() => switchMode("in")}>
              Sign in
            </button>
          </>
        )
      }
    >
      <form action={googleSignInAction} onSubmit={() => remember("google")}>
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Button type="submit" size="lg" icon={<GoogleIcon />} className="w-full">
          Continue with Google
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-[12px] text-faint">
        <span className="h-px flex-1 bg-line" />
        or with email
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {mode === "up" && (
          <Field label="Name" htmlFor="name">
            <Input id="name" name="name" type="text" placeholder="Your name" autoComplete="name" maxLength={80} required />
          </Field>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="email" className="text-[12.5px] font-medium text-muted">
              Email
            </label>
            {mode === "in" && rememberedEmail && (
              <button type="button" onClick={notMe} className="text-[12.5px] font-medium text-accent-text hover:underline">
                Not you?
              </button>
            )}
          </div>
          <Input
            key={mode === "in" ? rememberedEmail ?? "empty" : "signup"}
            id="email"
            name="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            defaultValue={mode === "in" ? rememberedEmail ?? "" : ""}
            required
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-[12.5px] font-medium text-muted">
              Password
            </label>
            {mode === "in" && (
              <Link href="/forgot-password" className="text-[12.5px] font-medium text-accent-text hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder={mode === "up" ? "At least 8 characters" : "Your password"}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              required
              minLength={mode === "up" ? 8 : undefined}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-text"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <FieldError>{error}</FieldError>

        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
          {mode === "up" ? "Create account" : "Sign in"}
        </Button>

        {mode === "up" && (
          <p className="text-center text-[12px] leading-relaxed text-faint">
            By creating an account you agree to our{" "}
            <Link href="/privacy" className="underline hover:text-text">
              Privacy Policy
            </Link>
            .
          </p>
        )}
      </form>
    </AuthShell>
  );
}
