import Link from "next/link";
import { Logo } from "@/components/meo-mark";
import { buttonClass } from "@/components/ui/button";

/** The top bar on the public pages (landing, privacy): logo, Sign in, Get started. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-4 px-4 min-[900px]:px-8">
        <Link href="/" aria-label="Chatmeo home">
          <Logo size={26} />
        </Link>
        <nav className="flex items-center gap-1.5">
          <Link href="/signin" className={buttonClass({ variant: "ghost" })}>
            Sign in
          </Link>
          <Link href="/signin?mode=up" className={buttonClass({ variant: "primary" })}>
            Get started
          </Link>
        </nav>
      </div>
    </header>
  );
}
