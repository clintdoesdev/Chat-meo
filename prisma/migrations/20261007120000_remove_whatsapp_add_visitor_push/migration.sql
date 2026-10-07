-- Remove the WhatsApp channel entirely.
DROP TABLE IF EXISTS "whatsapp_short_links";
DROP TABLE IF EXISTS "whatsapp_connections";
DROP TYPE IF EXISTS "WhatsAppConnectionStatus";

DROP INDEX IF EXISTS "messages_waMessageId_idx";
ALTER TABLE "messages"
  DROP COLUMN IF EXISTS "channel",
  DROP COLUMN IF EXISTS "waMessageId",
  DROP COLUMN IF EXISTS "deliveryStatus",
  DROP COLUMN IF EXISTS "customerReaction";
DROP TYPE IF EXISTS "MessageChannel";
DROP TYPE IF EXISTS "MessageDeliveryStatus";

ALTER TABLE "conversations" DROP COLUMN IF EXISTS "lastInboundAt";

-- WidgetTheme loses its WHATSAPP preset — any bot still on it falls back to DEFAULT.
UPDATE "bots" SET "theme" = 'DEFAULT' WHERE "theme" = 'WHATSAPP';
ALTER TYPE "WidgetTheme" RENAME TO "WidgetTheme_old";
CREATE TYPE "WidgetTheme" AS ENUM ('DEFAULT', 'TELEGRAM');
ALTER TABLE "bots" ALTER COLUMN "theme" DROP DEFAULT;
ALTER TABLE "bots" ALTER COLUMN "theme" TYPE "WidgetTheme" USING ("theme"::text::"WidgetTheme");
ALTER TABLE "bots" ALTER COLUMN "theme" SET DEFAULT 'DEFAULT';
DROP TYPE "WidgetTheme_old";

-- Customer-side Web Push subscriptions (the installable /c/[publicKey] chat app).
CREATE TABLE "visitor_push_subscriptions" (
    "id" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visitor_push_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "visitor_push_subscriptions_endpoint_key" ON "visitor_push_subscriptions"("endpoint");
CREATE INDEX "visitor_push_subscriptions_botId_visitorId_idx" ON "visitor_push_subscriptions"("botId", "visitorId");

ALTER TABLE "visitor_push_subscriptions" ADD CONSTRAINT "visitor_push_subscriptions_botId_fkey" FOREIGN KEY ("botId") REFERENCES "bots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
