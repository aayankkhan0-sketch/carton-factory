-- CreateEnum
CREATE TYPE "quotation_status" AS ENUM ('OPEN', 'CONFIRMED', 'DISCARDED');

-- AlterTable
ALTER TABLE "factories" ADD COLUMN     "next_quotation_number" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "quotations" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "quote_number" INTEGER NOT NULL,
    "customer_id" UUID,
    "customer_name" TEXT,
    "quote_date" DATE NOT NULL,
    "status" "quotation_status" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "confirmed_order_id" UUID,
    "discarded_at" TIMESTAMP(3),
    "discard_reason" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_items" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "box_type" TEXT NOT NULL,
    "size_label" TEXT,
    "length" DECIMAL(8,2) NOT NULL,
    "width" DECIMAL(8,2) NOT NULL,
    "height" DECIMAL(8,2),
    "quantity" INTEGER NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_cost_lines" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "kind" "cost_line_kind" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "inventory_item_id" UUID,
    "quantity" DECIMAL(14,2) NOT NULL,
    "unit" TEXT,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_cost_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quotations_confirmed_order_id_key" ON "quotations"("confirmed_order_id");

-- CreateIndex
CREATE INDEX "quotations_factory_id_status_idx" ON "quotations"("factory_id", "status");

-- CreateIndex
CREATE INDEX "quotations_customer_id_idx" ON "quotations"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_factory_id_quote_number_key" ON "quotations"("factory_id", "quote_number");

-- CreateIndex
CREATE INDEX "quotation_items_quotation_id_idx" ON "quotation_items"("quotation_id");

-- CreateIndex
CREATE INDEX "quotation_cost_lines_quotation_id_position_idx" ON "quotation_cost_lines"("quotation_id", "position");

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_confirmed_order_id_fkey" FOREIGN KEY ("confirmed_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_cost_lines" ADD CONSTRAINT "quotation_cost_lines_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_cost_lines" ADD CONSTRAINT "quotation_cost_lines_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_cost_lines" ADD CONSTRAINT "quotation_cost_lines_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_number_positive" CHECK ("quote_number" > 0);
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_has_customer" CHECK ("customer_id" IS NOT NULL OR "customer_name" IS NOT NULL);
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_confirmed_has_order" CHECK (("status" = 'CONFIRMED') = ("confirmed_order_id" IS NOT NULL));
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_rate_not_negative" CHECK ("rate" >= 0);
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_length_positive" CHECK ("length" > 0);
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_width_positive" CHECK ("width" > 0);
ALTER TABLE "quotation_cost_lines" ADD CONSTRAINT "quotation_cost_lines_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "quotation_cost_lines" ADD CONSTRAINT "quotation_cost_lines_unit_cost_not_negative" CHECK ("unit_cost" >= 0);

-- Lock every table so the public key cannot read data (RLS)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

