-- Live typing indicators, customer "seen" receipts, and an email fallback for customer replies.
ALTER TABLE "conversations"
  ADD COLUMN "visitorLastSeenAt" TIMESTAMP(3),
  ADD COLUMN "agentTypingAt" TIMESTAMP(3),
  ADD COLUMN "visitorTypingAt" TIMESTAMP(3),
  ADD COLUMN "visitorEmail" TEXT,
  ADD COLUMN "visitorEmailedAt" TIMESTAMP(3);

-- The bot settings "Live preview" used to run as a real visitor (visitorId "preview-<botId>"),
-- leaving test chats in the Inbox and stats. It no longer stores anything; clear the old ones.
DELETE FROM "conversations" WHERE "visitorId" LIKE 'preview-%';
