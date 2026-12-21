import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

const MAKER_URL = "https://clintdoesdev.site/";

/** Public footer: a quiet credit row over a giant, cropped "chatmeo." wordmark. */
export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="overflow-hidden border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-5 pb-2 pt-7 text-[13px] text-faint min-[760px]:flex-row min-[760px]:items-center min-[760px]:justify-between min-[900px]:px-8">
        <p>© {year} Chatmeo</p>
        <p>
          Created by{" "}
          <a href={MAKER_URL} target="_blank" rel="noopener" className="text-muted underline decoration-line-strong underline-offset-4 hover:text-text">
            clintdoesdev
          </a>
          <span className="mx-2 text-line-strong">·</span>
          <a href={MAKER_URL} target="_blank" rel="noopener" className="group inline-flex items-center gap-0.5 text-accent-text hover:text-accent">
            Want to work with him?
            <ArrowUpRight size={14} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
        </p>
        <nav className="flex items-center gap-5">
          <Link href="/privacy" className="hover:text-text">
            Privacy
          </Link>
          <Link href="/signin" className="hover:text-text">
            Log in
          </Link>
        </nav>
      </div>

      <p
        aria-hidden="true"
        className="pointer-events-none mx-auto mt-6 max-w-[1200px] select-none whitespace-nowrap px-3 text-center text-[clamp(68px,18.5vw,252px)] font-black leading-none tracking-[-0.06em] text-surface-3 [margin-bottom:-0.1em]"
      >
        chatmeo<span className="ml-[0.04em] inline-block h-[0.16em] w-[0.16em] rounded-full bg-accent/80" />
      </p>
    </footer>
  );
}
