-- AlterTable
ALTER TABLE "directory"."center" ADD COLUMN "street" TEXT,
ADD COLUMN "postal_code" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "phone" TEXT,
ADD COLUMN "email" TEXT;

-- A center that was there before has no address, until somebody types it. Never half of one.
ALTER TABLE "directory"."center" ADD CONSTRAINT "center_address_check"
  CHECK (num_nulls("street", "postal_code", "city") IN (0, 3));
