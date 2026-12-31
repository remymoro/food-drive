-- Keep attempts in progress separate from completed failures.
ALTER TABLE "identity"."sign_in_attempt"
ADD COLUMN "failed" BOOLEAN NOT NULL DEFAULT false;
