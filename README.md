# Chatmeo

Visual chatbot-builder SaaS.

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind CSS 4
- Prisma ORM + PostgreSQL (Railway)
- NextAuth v5 (credentials + Google)
- Deploy target: Vercel

## Getting started

```bash
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — ESLint

## How customers chat with a bot

1. **Bot → automation.** Every customer message runs through the bot's Flow (or Python Bot). The
   bot answers inline.
2. **Handoff to a human.** When the flow hands off (or the seller takes over from the Inbox), the
   bot goes quiet for that customer, and every new customer message pushes the seller a
   "New message" notification that deep-links straight to the conversation (`/app/inbox?c=…`).
3. **Customer web app.** Each bot has a customer chat app at `/c/<publicKey>` (bot settings →
   "Customer chat app" — copy the link). It's a full-screen chat customers can install to their
   home screen (its own name, icon and color, per bot), with a bell to turn on notifications. When
   the seller replies from the Inbox (web or mobile app), the reply appears live in the open chat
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

Platform notes:

- **Android / desktop Chrome, Edge, Firefox:** works in the browser; installing the app is optional.
- **iPhone / iPad (iOS 16.4+):** Apple only allows web push for a home-screen app. The customer app
  shows the steps (Share → Add to Home Screen) and the seller dashboard is installable the same way
  (`/chatmeo.webmanifest`).
- The native Android app (`mobile/`) uses FCM (`FIREBASE_SERVICE_ACCOUNT_JSON`) for seller alerts.
