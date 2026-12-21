# Chatmeo

Visual chatbot-builder SaaS: design a conversation flow, add AI, put the bot on your site, and
step in from one inbox when a customer needs a human.

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind CSS 4
- Prisma ORM + PostgreSQL (any host — Neon's free plan during beta; see `.env.example`)
- NextAuth v5 (credentials + Google)
- Deploy target: Vercel

## Getting started

```bash
npm install
cp .env.example .env   # fill in DATABASE_URL and AUTH_SECRET at least
npm run db:deploy      # apply migrations
npm run db:seed        # optional: a demo account (demo@chatmeo.app / chatmeo-demo)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — generate the Prisma client, apply migrations, production build
- `npm run lint` — ESLint
- `npm test` — unit tests (Vitest)
- `npm run db:migrate` — create and apply a migration in development

## What's where

| Area | Route | Code |
| --- | --- | --- |
| Landing, sign-in, password reset, privacy | `/`, `/signin`, `/forgot-password`, `/privacy` | `src/app/(main)`, `src/components/auth` |
| Dashboard shell (sidebar, top bar, mobile tabs) | `/app/*` | `src/components/app/app-shell.tsx` |
| Overview | `/app` | `src/components/app/overview` |
| Studio (bot list, flow editor) | `/app/studio` | `src/components/studio` |
| Inbox | `/app/inbox` | `src/components/app/inbox` |
| Settings | `/app/settings` | `src/components/app/settings` |
| Customer chat (installable app + embeddable widget) | `/c/<publicKey>`, `/widget/<publicKey>` | `src/components/widget`, `src/app/(widget)/widget.css` |

### Design system

- **Tokens** live in `src/app/globals.css`: surfaces, lines, text, the brand accent and status
  colours, as Tailwind theme variables (`bg-surface`, `text-muted`, `border-line`, `bg-accent`…).
  Dark is the default; `data-theme="light"` on `<html>` swaps the same variables, so components
  never hard-code a colour.
- **Theme** (Dark / Light / System) is chosen in Settings → Appearance or the account menu and
  remembered per device (`src/lib/theme`).
- **Shared components** are in `src/components/ui`: `Button`, `Input`/`Field`, `Modal`/
  `ConfirmDialog`, `Menu`, `Badge`, `Switch`, `Segmented`, `Avatar`, `Toast`, `EmptyState`. Icons
  come from `lucide-react`.
- **The customer chat** has its own hand-written stylesheet (it ships to every visitor of every
  bot, so it doesn't load the dashboard's CSS). It takes the bot's accent colour, and each bot
  picks Auto / Light / Dark under Bot settings → Appearance.

## Admin dashboard

A founder-only view of how businesses use Chatmeo — signups, active businesses, live bots,
customer chats and messages per day, the activation funnel, a live activity feed and a table of
every business. It shows counts only, never message content.

- **Disable an account** from the business table: the account is signed out on its next request,
  can't sign in again, and its bots stop answering customers. Enabling it restores everything —
  nothing is deleted.
- **Beta signups**: turn new signups off, or cap the total number of accounts. Once full, new
  password and Google signups see "Chatmeo's beta is full"; existing accounts are unaffected.
- **Running costs**: database size, stored media, whether AI replies use a free model, and AI
  tokens used. With `AI_PROVIDER` unset, AI replies use OpenRouter's free model unless only an
  xAI key is configured.
- Served **only** on the `admin.` subdomain (`admin.chatmeo.app`); `/admin` on the main domain is a
  404, and the admin subdomain can't reach the main site or API. Routing is in `src/middleware.ts`.
- Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters). No admin account exists in the
  database; leaving either unset turns the dashboard off. Changing either signs out every admin
  session. Sign-in is limited to 5 attempts per IP per 15 minutes.
- Locally: open `http://admin.localhost:3000`.
- In production: add `admin.chatmeo.app` as a domain on the Vercel project and point a CNAME for
  `admin` at Vercel in your DNS.

Code: `src/app/admin`, `src/components/admin`, `src/lib/admin`.

## How customers chat with a bot

1. **Bot → automation.** Every customer message runs through the bot's Flow. The
   bot answers inline.
2. **Handoff to a human.** When the flow hands off (or the seller takes over from the Inbox), the
   bot goes quiet for that customer, and every new customer message pushes the seller a
   "New message" notification that deep-links straight to the conversation (`/app/inbox?c=…`).
3. **Customer web app.** Each bot has a customer chat app at `/c/<publicKey>` (Bot settings →
   Share & install — copy the link). It's a full-screen chat customers can install to their
   home screen (its own name, icon and color, per bot), with a bell to turn on notifications. When
   the seller replies from the Inbox, the reply appears live in the open chat
   and is pushed to every device the customer turned notifications on for.
   The embeddable widget (`widget.js`) is the same chat in an iframe; browsers don't allow
   notifications inside iframes, so during a handoff it offers a "Get notified" link that opens the
   app in the same conversation.

## Notifications setup

Both seller and customer notifications use Web Push and need a VAPID key pair — **without it no
notifications are sent at all** (everything else keeps working):

```bash
npx web-push generate-vapid-keys
```

Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (see `.env.example`)
and redeploy (the public key is baked into the client bundle at build time). Don't rotate the keys
casually: subscriptions are tied to the key they were made with. If you must, the apps re-subscribe
automatically on each device's next visit.

How delivery stays reliable:

- Pushes are sent with `Urgency: high` (wakes phones in battery-saver/Doze immediately) and a 24h
  TTL (queued for devices that are offline), with one retry on transient push-service errors.
- Dead subscriptions (404/410 from the push service) are pruned automatically.
- Every page load re-syncs the device's current subscription with the server, and both service
  workers handle `pushsubscriptionchange` (via `/api/push/resubscribe`), so a subscription the
  browser rotates in the background keeps working.
- One notification per conversation, updated in place (`tag` + `renotify`) instead of a stack.

Sellers turn notifications on per device in Settings → Notifications (which also lists every
device on the account and can send a test). Customers are asked in the chat app itself.

Platform notes:

- **Android / desktop Chrome, Edge, Firefox:** works in the browser; installing the app is optional.
- **iPhone / iPad (iOS 16.4+):** Apple only allows web push for a home-screen app. The customer app
  shows the steps (Share → Add to Home Screen) and the seller dashboard is installable the same way
  (`/chatmeo.webmanifest`).
