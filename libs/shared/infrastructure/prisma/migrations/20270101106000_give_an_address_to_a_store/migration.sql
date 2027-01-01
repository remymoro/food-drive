-- AlterTable
ALTER TABLE "directory"."store" ADD COLUMN "street" TEXT,
ADD COLUMN "postal_code" TEXT,
ADD COLUMN "city" TEXT;

-- The stores that are already there were invented: npm run db:demo gives them their address.
UPDATE "directory"."store" SET "street" = 'Adresse à compléter', "postal_code" = '', "city" = '';

ALTER TABLE "directory"."store" ALTER COLUMN "street" SET NOT NULL,
ALTER COLUMN "postal_code" SET NOT NULL,
ALTER COLUMN "city" SET NOT NULL;
