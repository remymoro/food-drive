-- CreateTable
CREATE TABLE "food_drive"."food_drive_catalog" (
    "food_drive_id" TEXT NOT NULL,
    "frozen_at" TIMESTAMPTZ(3) NOT NULL,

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
-- their start. They receive the products of today, so that they can go on. Their date says so:
-- it is the one of this migration, not the one of their start. Their weighings do not change.
INSERT INTO "food_drive"."food_drive_catalog" ("food_drive_id", "frozen_at")
SELECT "id", now() FROM "food_drive"."food_drive" WHERE "status" <> 'preparation';

INSERT INTO "food_drive"."catalog_product" ("food_drive_id", "product_id", "code", "product_family_id")
SELECT "food_drive_catalog"."food_drive_id", "product"."id", "product"."code", "product"."product_family_id"
FROM "food_drive"."food_drive_catalog" CROSS JOIN "directory"."product";
