import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/meo-mark";
import { inputClass } from "@/components/ui/field";

/** The frame around every signed-out form (sign in, reset password, verify email): the logo, a
 * card with a title and a line of context, and an optional footer line under it. */
export function AuthShell({ title, description, children, footer }: { title: string; description: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-8">
      <Link href="/" aria-label="Chatmeo home" className="mb-auto self-start min-[640px]:self-center">
        <Logo size={28} />
      </Link>

      <main className="my-10 w-full max-w-[400px]">
        <div className="rounded-modal border border-line bg-surface p-6 shadow-card min-[480px]:p-8">
          <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{description}</p>
          <div className="mt-6">{children}</div>
        </div>
        {footer && <p className="mt-5 text-center text-[13.5px] text-muted">{footer}</p>}
      </main>

      <footer className="mt-auto text-[12.5px] text-faint">
        <Link href="/privacy" className="hover:text-text">
          Privacy Policy
        </Link>
      </footer>
    </div>
  );
}

/** A 6-digit one-time code field: big, centred, spaced digits, numeric keyboard on phones. */
export function CodeInput({ id = "code", autoFocus = false }: { id?: string; autoFocus?: boolean }) {
  return (
    <input
      id={id}
      name="code"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      required
      autoFocus={autoFocus}
      placeholder="000000"
      className={`${inputClass} h-12 text-center font-mono text-[20px] tracking-[.35em] min-[640px]:text-[20px]`}
    />
  );
}
