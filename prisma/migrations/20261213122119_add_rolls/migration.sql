-- AlterTable
ALTER TABLE "factories" ADD COLUMN     "next_roll_number" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "rolls" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "roll_number" INTEGER NOT NULL,
    "item_id" UUID NOT NULL,
    "stock_in_id" UUID NOT NULL,
    "mill_name" TEXT,
    "mill_roll_no" TEXT,
    "quality" TEXT,
    "width_inches" DECIMAL(8,2) NOT NULL,
    "submission_key" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roll_usages" (
    "id" UUID NOT NULL,
    "factory_id" UUID NOT NULL,
    "roll_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "submission_key" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roll_usages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rolls_stock_in_id_key" ON "rolls"("stock_in_id");

-- CreateIndex
CREATE UNIQUE INDEX "rolls_submission_key_key" ON "rolls"("submission_key");

-- CreateIndex
CREATE INDEX "rolls_item_id_idx" ON "rolls"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "rolls_factory_id_roll_number_key" ON "rolls"("factory_id", "roll_number");

-- CreateIndex
CREATE UNIQUE INDEX "roll_usages_transaction_id_key" ON "roll_usages"("transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "roll_usages_submission_key_key" ON "roll_usages"("submission_key");

-- CreateIndex
CREATE INDEX "roll_usages_roll_id_idx" ON "roll_usages"("roll_id");

-- AddForeignKey
ALTER TABLE "rolls" ADD CONSTRAINT "rolls_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rolls" ADD CONSTRAINT "rolls_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rolls" ADD CONSTRAINT "rolls_stock_in_id_fkey" FOREIGN KEY ("stock_in_id") REFERENCES "inventory_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roll_usages" ADD CONSTRAINT "roll_usages_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roll_usages" ADD CONSTRAINT "roll_usages_roll_id_fkey" FOREIGN KEY ("roll_id") REFERENCES "rolls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roll_usages" ADD CONSTRAINT "roll_usages_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "inventory_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety rules enforced by the database itself
ALTER TABLE "rolls" ADD CONSTRAINT "rolls_number_positive" CHECK ("roll_number" > 0);
ALTER TABLE "rolls" ADD CONSTRAINT "rolls_width_positive" CHECK ("width_inches" > 0);

-- Lock every table so the public key cannot read data (RLS)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END $$;

