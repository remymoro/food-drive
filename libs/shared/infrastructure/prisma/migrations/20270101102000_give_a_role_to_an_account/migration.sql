-- CreateEnum
CREATE TYPE "identity"."account_role" AS ENUM ('administrator', 'center');

-- AlterTable
ALTER TABLE "identity"."account" ADD COLUMN "center_id" TEXT,
ADD COLUMN "role" "identity"."account_role" NOT NULL;

-- Prisma has no word for what follows, so its schema does not show it.
ALTER TABLE "identity"."account" ADD CONSTRAINT "account_center_check" CHECK (("role" = 'center') = ("center_id" IS NOT NULL));

-- The association has one administrator: a second one is never added.
CREATE UNIQUE INDEX "account_one_administrator" ON "identity"."account"("role") WHERE "role" = 'administrator';
