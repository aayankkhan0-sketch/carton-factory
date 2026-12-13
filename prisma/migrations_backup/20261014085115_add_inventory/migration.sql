-- CreateEnum
CREATE TYPE "inventory_tx_type" AS ENUM ('STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "min_stock" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_transactions" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "type" "inventory_tx_type" NOT NULL,
    "quantity_change" DECIMAL(14,2) NOT NULL,
    "tx_date" DATE NOT NULL,
    "order_id" UUID,
    "supplier_name" TEXT,
    "unit_cost" DECIMAL(12,2),
    "note" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "void_reason" TEXT,

    CONSTRAINT "inventory_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_items_factory_id_category_idx" ON "inventory_items"("factory_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_factory_id_name_key" ON "inventory_items"("factory_id", "name");

-- CreateIndex
CREATE INDEX "inventory_transactions_item_id_created_at_idx" ON "inventory_transactions"("item_id", "created_at");

-- CreateIndex
CREATE INDEX "inventory_transactions_factory_id_tx_date_idx" ON "inventory_transactions"("factory_id", "tx_date");

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_min_stock_not_negative" CHECK ("min_stock" >= 0);
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_tx_quantity_not_zero" CHECK ("quantity_change" <> 0);
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_tx_direction_matches_type" CHECK (
  ("type" = 'STOCK_IN' AND "quantity_change" > 0)
  OR ("type" = 'STOCK_OUT' AND "quantity_change" < 0)
  OR "type" = 'ADJUSTMENT'
);
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_tx_unit_cost_not_negative" CHECK ("unit_cost" IS NULL OR "unit_cost" >= 0);

-- Lock every table so the public key cannot read data (RLS)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

