BEGIN;
LOCK TABLE "FeeInvoice", "Payment" IN ACCESS EXCLUSIVE MODE;
-- Stop instead of silently rounding historical records with fractional paise.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (SELECT amount FROM "FeeInvoice" UNION ALL SELECT amount FROM "Payment") a
    WHERE amount::numeric <> round(amount::numeric, 2)
       OR amount::text IN ('NaN','Infinity','-Infinity')
  ) THEN
    RAISE EXCEPTION 'Review non-finite or sub-paise values before migrating';
  END IF;
END $$;
ALTER TABLE "FeeInvoice" ALTER COLUMN amount TYPE numeric(14,2) USING amount::numeric;
ALTER TABLE "Payment" ALTER COLUMN amount TYPE numeric(14,2) USING amount::numeric,
  ADD COLUMN "requestKey" text;
CREATE UNIQUE INDEX "Payment_invoiceId_requestKey_key" ON "Payment" ("invoiceId","requestKey");
ALTER TABLE "User" ADD COLUMN "sessionVersion" integer NOT NULL DEFAULT 0;
CREATE TABLE "SchedulerSlot" ("name" text PRIMARY KEY, "slot" bigint NOT NULL);
COMMIT;
