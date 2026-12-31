-- CreateEnum
CREATE TYPE "food_drive"."food_drive_status" AS ENUM ('preparation', 'running', 'finished', 'correcting');

-- CreateEnum
CREATE TYPE "food_drive"."closure_event_type" AS ENUM ('closed', 'reopened');

-- CreateTable
CREATE TABLE "food_drive"."food_drive" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "start_day" DATE NOT NULL,
    "end_day" DATE NOT NULL,
    "status" "food_drive"."food_drive_status" NOT NULL,
    "closure_requested" BOOLEAN NOT NULL,

    CONSTRAINT "food_drive_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_drive"."closure_event" (
    "food_drive_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "food_drive"."closure_event_type" NOT NULL,
    "reason" TEXT,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "closure_event_pkey" PRIMARY KEY ("food_drive_id","position")
);

-- CreateIndex
CREATE UNIQUE INDEX "food_drive_year_key" ON "food_drive"."food_drive"("year");

-- AddForeignKey
ALTER TABLE "food_drive"."closure_event" ADD CONSTRAINT "closure_event_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
