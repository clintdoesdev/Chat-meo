import { ArrowRight, CornerDownLeft } from "lucide-react";
import Link from "next/link";
import { Logo, MEO_BODY_PATH } from "@/components/meo-mark";
import { checkSignupAvailability } from "@/lib/signups";

// Re-checked at most once a minute, so the page knows whether the beta is still taking signups
// without a database query on every visit.
export const revalidate = 60;

async function signupsOpen(): Promise<boolean> {
  try {
    return (await checkSignupAvailability()).allowed;
  } catch {
    // No database during a build, or a blip: keep the page up and let the signup form decide.
    return true;
  }
}

const STATEMENTS = [
  { title: "Build it.", body: "Drag a conversation together. Add AI that answers from your own documents." },
  { title: "Share it.", body: "One line on your website, or a chat link your customers open on their phone." },
  { title: "Step in.", body: "The bot handles the routine. When a customer needs you, reply from one inbox." },
];

const pill =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text";

/** The hero's centrepiece: a giant orange keycap that is the sign-up button. */
function ReplyKey({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="keycap" aria-label={label}>
      <span className="keycap-face" aria-hidden="true">
        <span className="absolute left-[13%] top-[11%] text-[clamp(20px,4.2vw,30px)] font-semibold tracking-tight text-[#2a0e00]/85">
          Reply
        </span>
        <CornerDownLeft className="absolute right-[12%] top-[13%] h-[14%] w-[14%] text-[#2a0e00]/70" strokeWidth={2.4} />
        <svg viewBox="0 0 64 64" className="absolute bottom-[10%] left-1/2 h-[38%] w-[38%] -translate-x-1/2">
          <path d={MEO_BODY_PATH} fill="rgba(255, 220, 195, 0.55)" />
          <circle className="meo-eye" cx="24" cy="30" r="4.4" fill="#c2410c" />
          <circle className="meo-eye" cx="40" cy="30" r="4.4" fill="#c2410c" style={{ animationDelay: "0.08s" }} />
        </svg>
      </span>
    </Link>
  );
}

export default async function LandingPage() {
  const open = await signupsOpen();
  const startHref = open ? "/signin?mode=up" : "/signin";

  return (
    <div className="theme-dark flex min-h-dvh flex-col bg-bg text-text">
      <header className="relative z-20">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 min-[900px]:px-8">
          <Link href="/" aria-label="Chatmeo home">
            <Logo size={26} />
          </Link>
          <nav className="flex items-center gap-1.5">
            <Link href="/signin" className={`${pill} px-4 text-muted hover:text-text`}>
              Log in
            </Link>
            {open && (
              <Link href={startHref} className={`${pill} bg-accent text-accent-ink hover:bg-accent-hover`}>
                Start for free
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div className="landing-dots pointer-events-none absolute inset-0" aria-hidden="true" />
          <div
            className="pointer-events-none absolute left-1/2 top-[58%] h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-[120px]"
            aria-hidden="true"
          />

          <div className="relative mx-auto flex max-w-[1200px] flex-col items-center px-5 pb-20 pt-8 text-center min-[900px]:pt-10">
            <h1 className="text-[clamp(56px,14.5vw,150px)] font-black uppercase leading-[0.88] tracking-[-0.045em]">
              <span className="block">Every</span>
              <span className="block">customer</span>
              <span className="block">gets a</span>
            </h1>

            <div className="mt-4 min-[900px]:-mt-2">
              <ReplyKey href={startHref} label={open ? "Create a free account" : "Log in to Chatmeo"} />
            </div>

            <p className="mt-14 max-w-[34ch] text-[17px] leading-relaxed text-muted min-[640px]:text-[19px]">
              Chatmeo answers your customers for you, day and night, and hands the chat to you when it matters.
            </p>
            <p className="mt-3 text-[13px] text-faint">
              {open ? "Press Reply to start. Free during beta." : "The beta is full right now. Existing users can log in."}
            </p>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-5 min-[900px]:px-8">
            {STATEMENTS.map((statement, index) => (
              <div
                key={statement.title}
                className="grid items-baseline gap-3 border-b border-line py-12 last:border-b-0 min-[900px]:grid-cols-[1.25fr_1fr] min-[900px]:gap-10 min-[900px]:py-16"
              >
                <h2 className="text-[clamp(48px,9vw,112px)] font-black leading-[0.9] tracking-[-0.04em]">
                  <span className="mr-3 align-top text-[clamp(14px,1.4vw,18px)] font-semibold tracking-normal text-accent-text">0{index + 1}</span>
                  {statement.title}
                </h2>
                <p className="max-w-[36ch] text-[17px] leading-relaxed text-muted min-[900px]:text-[19px]">{statement.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center px-5 py-24 text-center min-[900px]:px-8 min-[900px]:py-32">
            <h2 className="text-[clamp(56px,13vw,150px)] font-black uppercase leading-[0.88] tracking-[-0.045em]">
              <span className="block">Free</span>
              <span className="block text-accent">during beta.</span>
            </h2>
            <p className="mt-8 max-w-[38ch] text-[17px] leading-relaxed text-muted">
              No card, no plans to pick. Build your first bot in a few minutes and try it before a single customer sees it.
            </p>
            <Link href={startHref} className={`${pill} mt-9 h-12 bg-accent px-7 text-[15px] text-accent-ink hover:bg-accent-hover`}>
              {open ? "Start for free" : "Log in"} <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-7 text-[13px] text-muted min-[900px]:px-8">
          <Logo size={20} />
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-text">
              Privacy
            </Link>
            <Link href="/signin" className="hover:text-text">
              Log in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
