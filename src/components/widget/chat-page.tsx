import { ErrorBoundary } from "@/components/error-boundary";
import { WidgetChat } from "@/components/widget/widget-chat";
import { readableTextOn } from "@/lib/color";
import type { PublicBot } from "@/lib/chat/public-bot";

const MEO_PATH =
  "M32 6C17 6 6 16.4 6 30c0 7.8 3.8 14.5 9.9 18.9-.4 3.2-1.7 6.3-4.2 8.7-.7.7-.2 1.9.8 1.8 5.4-.5 10.2-2.6 13.8-5 1.8.3 3.7.5 5.7.5 15 0 26-10.4 26-23.9S47 6 32 6z";

/** A greyed-out Meo, for "nothing to show here" screens. */
function SleepyMeo() {
  return (
    <svg width="44" height="44" viewBox="0 0 64 64" aria-hidden="true">
      <path d={MEO_PATH} fill="currentColor" opacity="0.16" />
      <circle cx="24" cy="30" r="4.4" fill="currentColor" opacity="0.5" />
      <circle cx="40" cy="30" r="4.4" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

export function ChatErrorScreen({ message, mode = "auto" }: { message: string; mode?: "auto" | "light" | "dark" }) {
  return (
    <div className="cm-app" data-cm-mode={mode}>
      <div className="cm-error-screen">
        <SleepyMeo />
        <p>{message}</p>
      </div>
    </div>
  );
}

/**
 * The customer-facing chat, shared by both public surfaces: the iframe widget (/widget/[key],
 * `mode: "embed"`) and the installable full-screen app (/c/[key], `mode: "app"`). Only the
 * notification/install affordances differ — see WidgetChat.
 */
export function ChatPage({
  bot,
  publicKey,
  visitorId,
  mode,
}: {
  bot: PublicBot;
  publicKey: string;
  visitorId: string | null;
  mode: "embed" | "app" | "preview";
}) {
  const appearance = bot.chatAppearance.toLowerCase() as "auto" | "light" | "dark";

  // The owner's preview works before the bot is published; real visitors need it live.
  if (!bot.live && mode !== "preview") return <ChatErrorScreen message="This bot isn't live yet." mode={appearance} />;

  return (
    <div
      className={`cm-app${mode === "app" ? " cm-standalone" : ""}`}
      data-cm-theme={bot.theme.toLowerCase()}
      data-cm-mode={appearance}
      style={{
        ["--cm-primary" as string]: bot.primaryColor,
        ["--cm-on-primary" as string]: readableTextOn(bot.primaryColor),
      }}
    >
      <div className="cm-header">
        {bot.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary owner-supplied URL on a route that skips next/image's optimizer
          <img src={bot.avatarUrl} alt="" className="cm-header-avatar" />
        ) : (
          <span className="cm-header-mark">
            <svg width="24" height="24" viewBox="0 0 64 64" aria-hidden="true">
              <path d={MEO_PATH} fill="var(--cm-primary)" />
              <circle cx="24" cy="30" r="4.4" fill="var(--cm-on-primary)" />
              <circle cx="40" cy="30" r="4.4" fill="var(--cm-on-primary)" />
            </svg>
          </span>
        )}
        <div className="cm-header-text">
          <div className="cm-header-name">{bot.name}</div>
          <div className="cm-header-status">
            <span className="cm-dot" aria-hidden="true" />
            Online
          </div>
        </div>
      </div>

      <ErrorBoundary
        label="Widget chat"
        reloadOnRetry
        wrapperClassName="cm-error-screen"
        retryButtonClassName="cm-refresh-btn"
        retryLabel="Refresh"
        fallback={
          <>
            <SleepyMeo />
            <p>Something went wrong. Please refresh.</p>
          </>
        }
      >
        <WidgetChat
          botPublicKey={publicKey}
          botName={bot.name}
          visitorId={visitorId}
          welcomeMessage={bot.welcomeMessage}
          mode={mode}
        />
      </ErrorBoundary>
    </div>
  );
}
