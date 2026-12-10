-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "manufacturer_id" UUID,
ADD COLUMN     "manufacturer_rate" DECIMAL(12,2);

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_manufacturer_id_fkey" FOREIGN KEY ("manufacturer_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_manufacturer_pair"
  CHECK (("manufacturer_id" IS NULL) = ("manufacturer_rate" IS NULL));
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_manufacturer_rate_positive"
  CHECK ("manufacturer_rate" IS NULL OR "manufacturer_rate" > 0);
  