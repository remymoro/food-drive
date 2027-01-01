-- CreateTable
CREATE TABLE "directory"."product" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "subfamily" TEXT NOT NULL,
    "product_family_id" TEXT NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_code_key" ON "directory"."product"("code");

-- AddForeignKey
ALTER TABLE "directory"."product" ADD CONSTRAINT "product_product_family_id_fkey" FOREIGN KEY ("product_family_id") REFERENCES "directory"."product_family"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma has no word for what follows, so its schema does not show it.
-- One way to write a code: in capitals, without a space around.
ALTER TABLE "directory"."product" ADD CONSTRAINT "product_code_check" CHECK ("code" <> '' AND "code" = upper(btrim("code")));
