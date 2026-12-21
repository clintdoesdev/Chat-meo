-- Python Bot mode and the native mobile apps were removed.
DROP TABLE IF EXISTS "python_bots";
DROP TABLE IF EXISTS "device_tokens";
ALTER TABLE "conversations" DROP COLUMN IF EXISTS "pythonState";
