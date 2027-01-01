-- What people call a subfamily is the name of the product.
ALTER TABLE "directory"."product" RENAME COLUMN "subfamily" TO "name";

-- AlterTable
ALTER TABLE "food_drive"."weighing_line" ADD COLUMN "product_code" TEXT,
ADD COLUMN "product_id" TEXT;

-- The lines that are already there only know a family, and were invented. Each of these
-- families receives one product for them, so that no kilogram is lost.
INSERT INTO "directory"."product_family" ("id", "name")
SELECT DISTINCT "product_family_id", "product_family_id" FROM "food_drive"."weighing_line"
ON CONFLICT DO NOTHING;

INSERT INTO "directory"."product" ("id", "code", "name", "product_family_id")
SELECT DISTINCT 'before-products-' || "product_family_id", upper('BEFORE-' || btrim("product_family_id")),
  'Avant les produits', "product_family_id"
FROM "food_drive"."weighing_line";

UPDATE "food_drive"."weighing_line" SET
  "product_id" = 'before-products-' || "product_family_id",
  "product_code" = upper('BEFORE-' || btrim("product_family_id"));

ALTER TABLE "food_drive"."weighing_line" ALTER COLUMN "product_code" SET NOT NULL,
ALTER COLUMN "product_id" SET NOT NULL;

-- A product that was weighed once can never be removed.
-- AddForeignKey
ALTER TABLE "food_drive"."weighing_line" ADD CONSTRAINT "weighing_line_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "directory"."product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
