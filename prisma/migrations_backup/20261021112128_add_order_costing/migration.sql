-- CreateEnum
CREATE TYPE "cost_line_kind" AS ENUM ('MATERIAL', 'OTHER');

-- CreateTable
CREATE TABLE "order_cost_lines" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "kind" "cost_line_kind" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "inventory_item_id" UUID,
    "quantity" DECIMAL(14,2) NOT NULL,
    "unit" TEXT,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_cost_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_cost_lines_order_id_position_idx" ON "order_cost_lines"("order_id", "position");

-- AddForeignKey
ALTER TABLE "order_cost_lines" ADD CONSTRAINT "order_cost_lines_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_cost_lines" ADD CONSTRAINT "order_cost_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_cost_lines" ADD CONSTRAINT "order_cost_lines_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "order_cost_lines" ADD CONSTRAINT "order_cost_lines_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "order_cost_lines" ADD CONSTRAINT "order_cost_lines_unit_cost_not_negative" CHECK ("unit_cost" >= 0);

-- Lock every table so the public key cannot read data (RLS)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

