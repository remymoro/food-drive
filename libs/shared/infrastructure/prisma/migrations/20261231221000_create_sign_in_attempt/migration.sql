-- CreateTable
CREATE TABLE "identity"."sign_in_attempt" (
    "id" TEXT NOT NULL,
    "login_hash" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sign_in_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sign_in_attempt_login_hash_at_idx" ON "identity"."sign_in_attempt"("login_hash", "at");

-- CreateIndex
CREATE INDEX "sign_in_attempt_address_at_idx" ON "identity"."sign_in_attempt"("address", "at");

-- CreateIndex
CREATE INDEX "sign_in_attempt_at_idx" ON "identity"."sign_in_attempt"("at");
