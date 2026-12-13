/*
  Warnings:

  - A unique constraint covering the columns `[factory_id,challan_number]` on the table `deliveries` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "supplier_type" ADD VALUE 'DRIVER';

-- AlterTable
ALTER TABLE "deliveries" ADD COLUMN     "challan_number" INTEGER,
ADD COLUMN     "driver_id" UUID,
ADD COLUMN     "freight" DECIMAL(12,2),
ADD COLUMN     "vehicle_number" TEXT;

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "delivery_id" UUID;

-- AlterTable
ALTER TABLE "factories" ADD COLUMN     "next_challan_number" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "deliveries_driver_id_idx" ON "deliveries"("driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_factory_id_challan_number_key" ON "deliveries"("factory_id", "challan_number");

-- CreateIndex
CREATE INDEX "expenses_delivery_id_idx" ON "expenses"("delivery_id");

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Give every delivery you already recorded a challan number (oldest first)
WITH numbered AS (
  SELECT "id", (row_number() OVER (PARTITION BY "factory_id" ORDER BY "created_at", "id"))::int AS n
  FROM "deliveries"
)
UPDATE "deliveries" d
SET "challan_number" = numbered.n
FROM numbered
WHERE d."id" = numbered."id";

-- The next new challan continues after the highest one
UPDATE "factories" f
SET "next_challan_number" = COALESCE(
  (SELECT max(d."challan_number") FROM "deliveries" d WHERE d."factory_id" = f."id"), 0
) + 1;

-- Safety rules enforced by the database itself
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_freight_positive"
  CHECK ("freight" IS NULL OR "freight" > 0);
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_freight_needs_driver"
  CHECK ("freight" IS NULL OR "driver_id" IS NOT NULL);

  -- Give every delivery you already recorded a challan number (oldest first)
WITH numbered AS (
  SELECT "id", (row_number() OVER (PARTITION BY "factory_id" ORDER BY "created_at", "id"))::int AS n
  FROM "deliveries"
)
UPDATE "deliveries" d
SET "challan_number" = numbered.n
FROM numbered
WHERE d."id" = numbered."id";

-- The next new challan continues after the highest one
UPDATE "factories" f
SET "next_challan_number" = COALESCE(
  (SELECT max(d."challan_number") FROM "deliveries" d WHERE d."factory_id" = f."id"), 0
) + 1;

-- Safety rules enforced by the database itself
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_freight_positive"
  CHECK ("freight" IS NULL OR "freight" > 0);
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_freight_needs_driver"
  CHECK ("freight" IS NULL OR "driver_id" IS NOT NULL);
  
  