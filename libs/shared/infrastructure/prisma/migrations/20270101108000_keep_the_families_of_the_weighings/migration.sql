-- A family that was weighed once can never be removed, even when no product is left in it.
-- AddForeignKey
ALTER TABLE "food_drive"."weighing_line" ADD CONSTRAINT "weighing_line_product_family_id_fkey" FOREIGN KEY ("product_family_id") REFERENCES "directory"."product_family"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
