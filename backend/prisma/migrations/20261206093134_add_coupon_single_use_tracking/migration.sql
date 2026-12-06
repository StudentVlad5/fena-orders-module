/*
  Warnings:

  - A unique constraint covering the columns `[usedInOrderId]` on the table `discount_coupons` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "discount_coupons" DROP CONSTRAINT "discount_coupons_customerId_fkey";

-- AlterTable
ALTER TABLE "discount_coupons" ADD COLUMN     "usedAt" TIMESTAMP(3),
ADD COLUMN     "usedInOrderId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "discount_coupons_usedInOrderId_key" ON "discount_coupons"("usedInOrderId");

-- AddForeignKey
ALTER TABLE "discount_coupons" ADD CONSTRAINT "discount_coupons_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
