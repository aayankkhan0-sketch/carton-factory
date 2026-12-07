-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "order_id" UUID;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "manufacturer_id" UUID,
ADD COLUMN     "manufacturer_rate" DECIMAL(12,2);

-- CreateIndex
CREATE INDEX "expenses_order_id_idx" ON "expenses"("order_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "orders" ADD CONSTRAINT "orders_manufacturer_pair"
  CHECK (("manufacturer_id" IS NULL) = ("manufacturer_rate" IS NULL));
ALTER TABLE "orders" ADD CONSTRAINT "orders_manufacturer_rate_positive"
  CHECK ("manufacturer_rate" IS NULL OR "manufacturer_rate" > 0);

  