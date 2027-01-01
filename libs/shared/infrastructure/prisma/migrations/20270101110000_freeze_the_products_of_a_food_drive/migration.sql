-- CreateTable
CREATE TABLE "food_drive"."food_drive_catalog" (
    "food_drive_id" TEXT NOT NULL,
    "frozen_at" TIMESTAMPTZ(3),

    CONSTRAINT "food_drive_catalog_pkey" PRIMARY KEY ("food_drive_id")
);

-- CreateTable
CREATE TABLE "food_drive"."catalog_product" (
    "food_drive_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "product_family_id" TEXT NOT NULL,

    CONSTRAINT "catalog_product_pkey" PRIMARY KEY ("food_drive_id","product_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "catalog_product_food_drive_id_code_key" ON "food_drive"."catalog_product"("food_drive_id", "code");

-- AddForeignKey
ALTER TABLE "food_drive"."food_drive_catalog" ADD CONSTRAINT "food_drive_catalog_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."catalog_product" ADD CONSTRAINT "catalog_product_food_drive_id_fkey" FOREIGN KEY ("food_drive_id") REFERENCES "food_drive"."food_drive_catalog"("food_drive_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."catalog_product" ADD CONSTRAINT "catalog_product_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "directory"."product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_drive"."catalog_product" ADD CONSTRAINT "catalog_product_product_family_id_fkey" FOREIGN KEY ("product_family_id") REFERENCES "directory"."product_family"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The food drives that already started were invented, and nobody wrote down their products at
-- their start. They receive a catalog so that they can go on, without a date: this is how to
-- tell that it was put together afterwards. Without any product there is nothing to give.
INSERT INTO "food_drive"."food_drive_catalog" ("food_drive_id")
SELECT "id" FROM "food_drive"."food_drive"
WHERE "status" <> 'preparation' AND EXISTS (SELECT FROM "directory"."product");

-- First what their own weighings wrote down, the most recent one when they differ.
INSERT INTO "food_drive"."catalog_product" ("food_drive_id", "product_id", "code", "product_family_id")
SELECT "weighing"."food_drive_id", "line"."product_id", "line"."product_code", "line"."product_family_id"
FROM "food_drive"."weighing_line" AS "line"
JOIN "food_drive"."weighing" ON "weighing"."id" = "line"."weighing_id"
JOIN "food_drive"."food_drive_catalog" AS "catalog" ON "catalog"."food_drive_id" = "weighing"."food_drive_id"
ORDER BY "weighing"."recorded_at" DESC, "weighing"."id", "line"."position"
ON CONFLICT DO NOTHING;

-- Then the other products of today, except one that would take a code already used above.
INSERT INTO "food_drive"."catalog_product" ("food_drive_id", "product_id", "code", "product_family_id")
SELECT "catalog"."food_drive_id", "product"."id", "product"."code", "product"."product_family_id"
FROM "food_drive"."food_drive_catalog" AS "catalog" CROSS JOIN "directory"."product"
ON CONFLICT DO NOTHING;
