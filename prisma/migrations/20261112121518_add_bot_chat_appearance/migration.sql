-- CreateEnum
CREATE TYPE "ChatAppearance" AS ENUM ('AUTO', 'LIGHT', 'DARK');

-- AlterTable
-- Every bot that exists today has only ever had a dark customer chat, so existing rows are
-- backfilled as DARK (nothing changes for their customers); bots created from here on default
-- to AUTO, which follows the visitor's own light/dark setting.
ALTER TABLE "bots" ADD COLUMN     "chatAppearance" "ChatAppearance" NOT NULL DEFAULT 'DARK';
ALTER TABLE "bots" ALTER COLUMN "chatAppearance" SET DEFAULT 'AUTO';
