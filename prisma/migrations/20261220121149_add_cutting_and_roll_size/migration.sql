-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "cutting_length" DECIMAL(8,2),
ADD COLUMN     "cutting_width" DECIMAL(8,2),
ADD COLUMN     "roll_width" DECIMAL(8,2);


-- Safety rules enforced by the database itself
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_cutting_pair"
  CHECK (("cutting_length" IS NULL) = ("cutting_width" IS NULL));
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_cutting_positive"
  CHECK (("cutting_length" IS NULL OR "cutting_length" > 0)
     AND ("cutting_width" IS NULL OR "cutting_width" > 0));
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_roll_width_positive"
  CHECK ("roll_width" IS NULL OR "roll_width" > 0);

  