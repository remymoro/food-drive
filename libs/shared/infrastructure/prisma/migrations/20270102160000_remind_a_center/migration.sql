-- AlterEnum
ALTER TYPE "food_drive"."notification_type" ADD VALUE 'store_list_awaited';

-- DropIndex
DROP INDEX "food_drive"."notification_food_drive_id_center_id_type_key";

-- AlterTable
ALTER TABLE "food_drive"."notification" ADD COLUMN "occurrence" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "notification_food_drive_id_center_id_type_occurrence_key" ON "food_drive"."notification"("food_drive_id", "center_id", "type", "occurrence");
