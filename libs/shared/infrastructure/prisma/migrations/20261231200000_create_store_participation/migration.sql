-- CreateEnum
CREATE TYPE "food_drive"."participation_event_type" AS ENUM ('answered', 'corrected', 'added', 'removed', 'reassigned');

-- CreateTable
CREATE TABLE "food_drive"."store_participation" (
    "food_drive_id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "managing_center_id" TEXT NOT NULL,

    CONSTRAINT "store_participation_pkey" PRIMARY KEY ("food_drive_id","store_id")
);

-- CreateTable
CREATE TABLE "food_drive"."participation_event" (
    "food_drive_id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "food_drive"."participation_event_type" NOT NULL,
    "participates" BOOLEAN,
    "reason" TEXT,
    "from_center_id" TEXT,
    "to_center_id" TEXT,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "participation_event_pkey" PRIMARY KEY ("food_drive_id","store_id","position")
);

-- CreateTable
CREATE TABLE "food_drive"."store_list_validation" (
    "food_drive_id" TEXT NOT NULL,
    "center_id" TEXT NOT NULL,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "store_list_validation_pkey" PRIMARY KEY ("food_drive_id","center_id")
);

-- AddForeignKey
ALTER TABLE "food_drive"."store_participation" ADD CONSTRAINT "store_participation_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."participation_event" ADD CONSTRAINT "participation_event_food_drive_id_store_id_fkey" FOREIGN KEY ("food_drive_id", "store_id") REFERENCES "food_drive"."store_participation"("food_drive_id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."store_list_validation" ADD CONSTRAINT "store_list_validation_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
