-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "directory";

-- CreateTable
CREATE TABLE "directory"."center" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "center_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "directory"."store" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "center_id" TEXT NOT NULL,

    CONSTRAINT "store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "directory"."product_family" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "product_family_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "directory"."store" ADD CONSTRAINT "store_center_id_fkey" FOREIGN KEY ("center_id") REFERENCES "directory"."center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
