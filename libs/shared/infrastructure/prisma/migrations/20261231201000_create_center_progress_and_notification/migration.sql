-- CreateEnum
CREATE TYPE "food_drive"."center_progress_event_type" AS ENUM ('completed', 'completion_forced', 'reopened');

-- CreateEnum
CREATE TYPE "food_drive"."notification_type" AS ENUM ('food_drive_started');

-- CreateTable
CREATE TABLE "food_drive"."center_progress" (
    "food_drive_id" TEXT NOT NULL,
    "center_id" TEXT NOT NULL,

    CONSTRAINT "center_progress_pkey" PRIMARY KEY ("food_drive_id","center_id")
);

-- CreateTable
CREATE TABLE "food_drive"."center_progress_event" (
    "food_drive_id" TEXT NOT NULL,
    "center_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "food_drive"."center_progress_event_type" NOT NULL,
    "reason" TEXT,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "center_progress_event_pkey" PRIMARY KEY ("food_drive_id","center_id","position")
);

-- CreateTable
CREATE TABLE "food_drive"."notification" (
    "id" SERIAL NOT NULL,
    "center_id" TEXT NOT NULL,
    "food_drive_id" TEXT NOT NULL,
    "type" "food_drive"."notification_type" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_center_id_idx" ON "food_drive"."notification"("center_id");

-- AddForeignKey
ALTER TABLE "food_drive"."center_progress" ADD CONSTRAINT "center_progress_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."center_progress_event" ADD CONSTRAINT "center_progress_event_food_drive_id_center_id_fkey" FOREIGN KEY ("food_drive_id", "center_id") REFERENCES "food_drive"."center_progress"("food_drive_id", "center_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."notification" ADD CONSTRAINT "notification_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
