-- AlterEnum
ALTER TYPE "food_drive"."notification_type" ADD VALUE 'store_received';
ALTER TYPE "food_drive"."notification_type" ADD VALUE 'store_handed_over';

-- AlterTable
ALTER TABLE "food_drive"."notification" ADD COLUMN "store_id" TEXT;
