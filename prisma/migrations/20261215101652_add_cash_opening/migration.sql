-- AlterTable
ALTER TABLE "factories" ADD COLUMN     "cash_opening_balance" DECIMAL(14,2),
ADD COLUMN     "cash_opening_date" DATE;
 
 -- Safety rules enforced by the database itself
ALTER TABLE "factories" ADD CONSTRAINT "factories_cash_opening_pair"
  CHECK (("cash_opening_balance" IS NULL) = ("cash_opening_date" IS NULL));
ALTER TABLE "factories" ADD CONSTRAINT "factories_cash_opening_not_negative"
  CHECK ("cash_opening_balance" IS NULL OR "cash_opening_balance" >= 0);
  