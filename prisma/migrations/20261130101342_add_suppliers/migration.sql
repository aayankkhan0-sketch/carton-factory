-- CreateEnum
CREATE TYPE "supplier_type" AS ENUM ('ROLL', 'PAPER', 'MANUFACTURER', 'OTHER');

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "on_account" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supplier_id" UUID;

-- AlterTable
ALTER TABLE "inventory_transactions" ADD COLUMN     "supplier_id" UUID;

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "supplier_type" NOT NULL DEFAULT 'OTHER',
    "phone" TEXT,
    "whatsapp" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_payments" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "payment_date" DATE NOT NULL,
    "method" "payment_method" NOT NULL,
    "reference_no" TEXT,
    "notes" TEXT,
    "submission_key" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "void_reason" TEXT,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "suppliers_factory_id_type_idx" ON "suppliers"("factory_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_factory_id_name_key" ON "suppliers"("factory_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_payments_submission_key_key" ON "supplier_payments"("submission_key");

-- CreateIndex
CREATE INDEX "supplier_payments_factory_id_payment_date_idx" ON "supplier_payments"("factory_id", "payment_date");

-- CreateIndex
CREATE INDEX "supplier_payments_supplier_id_idx" ON "supplier_payments"("supplier_id");

-- CreateIndex
CREATE INDEX "expenses_supplier_id_idx" ON "expenses"("supplier_id");

-- CreateIndex
CREATE INDEX "inventory_transactions_supplier_id_idx" ON "inventory_transactions"("supplier_id");

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_on_account_needs_supplier" CHECK (NOT "on_account" OR "supplier_id" IS NOT NULL);

-- The same method + reference number cannot be used twice for supplier payments
CREATE UNIQUE INDEX "supplier_payments_unique_reference"
  ON "supplier_payments" ("factory_id", "method", lower("reference_no"))
  WHERE "reference_no" IS NOT NULL AND "voided_at" IS NULL;

-- Turn the supplier names you already typed in Stock In into suppliers (type Other)
INSERT INTO "suppliers" ("id", "factory_id", "name", "type", "updated_at")
SELECT gen_random_uuid(), x."factory_id", x."clean_name", 'OTHER'::"supplier_type", CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON ("factory_id", lower(btrim("supplier_name")))
    "factory_id", btrim("supplier_name") AS "clean_name"
  FROM "inventory_transactions"
  WHERE "supplier_name" IS NOT NULL AND btrim("supplier_name") <> ''
  ORDER BY "factory_id", lower(btrim("supplier_name")), "created_at"
) x;

UPDATE "inventory_transactions" t
SET "supplier_id" = s."id"
FROM "suppliers" s
WHERE s."factory_id" = t."factory_id"
  AND lower(s."name") = lower(btrim(t."supplier_name"))
  AND t."supplier_id" IS NULL;

-- Lock every table so the public key cannot read data (RLS)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;
