-- CreateEnum
CREATE TYPE "identity"."security_event_type" AS ENUM ('signed_in', 'sign_in_refused', 'administrator_acted');

-- CreateTable
CREATE TABLE "identity"."security_event" (
    "id" SERIAL NOT NULL,
    "type" "identity"."security_event_type" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "address" TEXT NOT NULL,
    "account_id" TEXT,
    "action" TEXT,

    CONSTRAINT "security_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "security_event_at_idx" ON "identity"."security_event"("at");
