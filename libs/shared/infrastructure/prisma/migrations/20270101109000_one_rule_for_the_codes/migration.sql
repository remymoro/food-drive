-- Prisma has no word for what follows, so its schema does not show it.
-- The very same codes as ProductCode in the domain: the signs that a bar code can hold,
-- without a space and without a small letter. A test compares the two rules.
ALTER TABLE "directory"."product" DROP CONSTRAINT "product_code_check";
ALTER TABLE "directory"."product" ADD CONSTRAINT "product_code_check" CHECK ("code" COLLATE "C" ~ '^[!-`{-~]+$');
