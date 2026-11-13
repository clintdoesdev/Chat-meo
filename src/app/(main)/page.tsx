import { ArrowRight, BellRing, Check, Code, Headset, Inbox, Sparkles, Workflow, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Logo, MeoMark } from "@/components/meo-mark";
import { SiteHeader } from "@/components/site-header";
import { buttonClass } from "@/components/ui/button";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Workflow,
    title: "Visual flow builder",
    body: "Drag messages, questions, conditions and links onto a canvas and connect them. No code, and you can test the whole thing before it goes live.",
  },
  {
    icon: Sparkles,
    title: "AI that knows your business",
    body: "Drop in an AI node, describe how it should behave, and upload your documents. It answers in your words, from your material.",
  },
  {
    icon: Headset,
    title: "Hand off to a human",
    body: "When a conversation needs a person, the bot steps back and you get notified. Reply from one inbox — the customer never changes app.",
  },
  {
    icon: Inbox,
    title: "One inbox for every bot",
    body: "Every conversation in one place, with search, folders, read receipts, photos, files and voice notes.",
  },
  {
    icon: BellRing,
    title: "Customers get your reply",
    body: "Each bot has its own installable chat app. Customers are notified the moment you answer, or by email if they'd rather.",
  },
  {
    icon: Code,
    title: "On your site in one line",
    body: "Paste a single script tag to add the chat bubble to any page, in your colours, limited to the domains you allow.",
  },
];

const STEPS = [
  { title: "Build", body: "Create a bot and design its conversation in the Studio." },
  { title: "Share", body: "Publish it, then embed the widget or send customers its chat link." },
  { title: "Step in", body: "Let the bot handle the routine. Take over whenever a human is needed." },
];

/** A static picture of the product for the hero: a few flow nodes feeding a chat. */
function ProductPreview() {
  const node = "rounded-control border border-line-strong bg-surface-2 px-3 py-2.5 text-left shadow-card";
  return (
    <div aria-hidden="true" className="relative mx-auto grid w-full max-w-[880px] gap-4 rounded-modal text-left border border-line bg-surface p-4 shadow-pop min-[760px]:grid-cols-[1.1fr_1fr] min-[760px]:p-5">
      <div className="relative flex flex-col justify-center gap-3 rounded-card border border-line bg-bg p-4">
        {[
          { icon: <MeoMark size={14} />, label: "Start", text: "Hi! What can I help with?" },
          { icon: <Sparkles size={14} className="text-accent-text" />, label: "AI reply", text: "Answers from your documents" },
          { icon: <Headset size={14} className="text-accent-text" />, label: "Handoff", text: "Notify the team" },
        ].map((item, index) => (
          <div key={item.label} className={`${node} ${index === 1 ? "ml-6 min-[760px]:ml-10" : index === 2 ? "ml-12 min-[760px]:ml-20" : ""} max-w-[230px]`}>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold">
              {item.icon}
              {item.label}
            </div>
            <div className="mt-0.5 truncate text-[11.5px] text-muted">{item.text}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col rounded-card border border-line bg-bg">
        <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft">
            <MeoMark size={16} />
          </span>
          <div>
            <div className="text-[12.5px] font-semibold leading-tight">Support bot</div>
            <div className="text-[11px] leading-tight text-muted">Online</div>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-3.5 text-[12.5px]">
          <span className="max-w-[80%] self-start rounded-[14px] rounded-bl-md bg-surface-2 px-3 py-1.5 ring-1 ring-inset ring-line">Hi! What can I help with?</span>
          <span className="max-w-[80%] self-end rounded-[14px] rounded-br-md bg-accent px-3 py-1.5 text-accent-ink">Where&apos;s my order?</span>
          <span className="max-w-[80%] self-start rounded-[14px] rounded-bl-md bg-surface-2 px-3 py-1.5 ring-1 ring-inset ring-line">
            It shipped yesterday and should arrive Thursday.
          </span>
          <span className="mt-1 self-center rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-text">A teammate joined the chat</span>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto max-w-[1120px] px-4 pb-16 pt-14 text-center min-[900px]:px-8 min-[900px]:pt-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3 py-1 text-[12.5px] font-medium text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Visual chatbot builder
          </span>
          <h1 className="mx-auto mt-5 max-w-[18ch] text-[clamp(34px,6.2vw,60px)] font-semibold leading-[1.05] tracking-[-0.03em]">
            Chatbots your customers actually talk to.
          </h1>
          <p className="mx-auto mt-5 max-w-[56ch] text-[16px] leading-relaxed text-muted min-[640px]:text-[17px]">
            Design a conversation, add AI that knows your business, and put it on your site. When a customer needs a person, step in from one inbox.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/signin?mode=up" className={buttonClass({ variant: "primary", size: "lg" })}>
              Create a free account <ArrowRight size={17} />
            </Link>
            <Link href="/signin" className={buttonClass({ size: "lg" })}>
              Sign in
            </Link>
          </div>
          <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[13px] text-muted">
            {["Free to start", "No code needed", "Live in minutes"].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check size={14} className="text-ok" />
                {item}
              </li>
            ))}
          </ul>

          <div className="mt-14">
            <ProductPreview />
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto max-w-[1120px] px-4 py-16 min-[900px]:px-8 min-[900px]:py-20">
            <h2 className="max-w-[24ch] text-[28px] font-semibold leading-tight tracking-tight min-[640px]:text-[34px]">Everything between “hello” and a happy customer.</h2>
            <div className="mt-10 grid gap-x-8 gap-y-9 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <div key={title}>
                  <span className="flex h-10 w-10 items-center justify-center rounded-control bg-accent-soft text-accent-text">
                    <Icon size={19} />
                  </span>
                  <h3 className="mt-4 text-[16px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-[1120px] px-4 py-16 min-[900px]:px-8 min-[900px]:py-20">
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight min-[640px]:text-[34px]">Up and running in three steps.</h2>
            <ol className="mt-10 grid gap-4 min-[760px]:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="rounded-card border border-line bg-surface p-5 shadow-card">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-[14px] font-semibold text-accent-ink">{index + 1}</span>
                  <h3 className="mt-4 text-[17px] font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto flex max-w-[1120px] flex-col items-center px-4 py-16 text-center min-[900px]:px-8 min-[900px]:py-20">
            <MeoMark size={44} />
            <h2 className="mt-5 max-w-[22ch] text-[28px] font-semibold leading-tight tracking-tight min-[640px]:text-[34px]">Build your first bot today.</h2>
            <p className="mt-3 max-w-[46ch] text-[15.5px] leading-relaxed text-muted">It takes a few minutes, and you can try the whole thing before a single customer sees it.</p>
            <Link href="/signin?mode=up" className={buttonClass({ variant: "primary", size: "lg", className: "mt-7" })}>
              Get started free <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-[13px] text-muted min-[900px]:px-8">
          <Logo size={20} />
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:text-text">
              Privacy Policy
            </Link>
            <Link href="/signin" className="hover:text-text">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
