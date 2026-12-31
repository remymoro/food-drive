-- CreateTable
CREATE TABLE "food_drive"."weighing" (
    "id" TEXT NOT NULL,
    "food_drive_id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "center_id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "recorded_by" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "cancel_reason" TEXT,
    "cancelled_by" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "weighing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_drive"."weighing_line" (
    "weighing_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "product_family_id" TEXT NOT NULL,
    "kilograms" INTEGER NOT NULL,

    CONSTRAINT "weighing_line_pkey" PRIMARY KEY ("weighing_id","position")
);

-- CreateIndex
CREATE INDEX "weighing_food_drive_id_center_id_idx" ON "food_drive"."weighing"("food_drive_id", "center_id");

-- CreateIndex
CREATE UNIQUE INDEX "weighing_food_drive_id_store_id_number_key" ON "food_drive"."weighing"("food_drive_id", "store_id", "number");

-- AddForeignKey
ALTER TABLE "food_drive"."weighing" ADD CONSTRAINT "weighing_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."weighing_line" ADD CONSTRAINT "weighing_line_weighing_id_fkey" FOREIGN KEY ("weighing_id") REFERENCES "food_drive"."weighing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
