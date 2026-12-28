-- 0011_vodafone_instapay_payments.sql
-- Add users.premium_until, safely backfill from legacy Paymob tables if present,
-- drop billing_payments and billing_orders, and create payment_orders & unmatched_payments.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "premium_until" timestamp with time zone;

DO $$
DECLARE
  has_billing_payments boolean := to_regclass('public.billing_payments') IS NOT NULL;
  has_billing_orders boolean := to_regclass('public.billing_orders') IS NOT NULL;
  has_expires_col boolean := false;
  has_paid_at_col boolean := false;
  has_reversed_col boolean := false;
  has_status_col boolean := false;
  backfill_sql text;
BEGIN
  IF has_billing_payments AND has_billing_orders THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'billing_payments' AND column_name = 'expires_at'
    ) INTO has_expires_col;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'billing_payments' AND column_name = 'paid_at'
    ) INTO has_paid_at_col;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'billing_payments' AND column_name = 'reversed_at'
    ) INTO has_reversed_col;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'billing_payments' AND column_name = 'status'
    ) INTO has_status_col;

    IF has_expires_col THEN
      backfill_sql := '
        UPDATE "users" u
        SET "premium_until" = GREATEST(COALESCE(u."premium_until", sub.max_until), sub.max_until)
        FROM (
          SELECT bo."user_id", MAX(bp."expires_at") AS max_until
          FROM "billing_payments" bp
          JOIN "billing_orders" bo ON bo."id" = bp."order_id"
          WHERE bp."expires_at" > now()
      ';
      IF has_reversed_col THEN
        backfill_sql := backfill_sql || ' AND bp."reversed_at" IS NULL';
      END IF;
      IF has_status_col THEN
        backfill_sql := backfill_sql || ' AND UPPER(COALESCE(bp."status", '''')) NOT IN (''REVERSED'', ''REFUNDED'', ''VOIDED'', ''FAILED'')';
      END IF;
      backfill_sql := backfill_sql || '
          GROUP BY bo."user_id"
        ) sub
        WHERE u."id" = sub."user_id"
      ';
      EXECUTE backfill_sql;
    ELSIF has_paid_at_col THEN
      backfill_sql := '
        UPDATE "users" u
        SET "premium_until" = GREATEST(COALESCE(u."premium_until", sub.max_until), sub.max_until)
        FROM (
          SELECT bo."user_id", MAX(bp."paid_at" + interval ''30 days'') AS max_until
          FROM "billing_payments" bp
          JOIN "billing_orders" bo ON bo."id" = bp."order_id"
          WHERE (bp."paid_at" + interval ''30 days'') > now()
      ';
      IF has_reversed_col THEN
        backfill_sql := backfill_sql || ' AND bp."reversed_at" IS NULL';
      END IF;
      IF has_status_col THEN
        backfill_sql := backfill_sql || ' AND UPPER(COALESCE(bp."status", '''')) NOT IN (''REVERSED'', ''REFUNDED'', ''VOIDED'', ''FAILED'')';
      END IF;
      backfill_sql := backfill_sql || '
          GROUP BY bo."user_id"
        ) sub
        WHERE u."id" = sub."user_id"
      ';
      EXECUTE backfill_sql;
    END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS "billing_payments" CASCADE;
DROP TABLE IF EXISTS "billing_orders" CASCADE;

CREATE TABLE IF NOT EXISTS "payment_orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "base_amount" numeric(10, 2) NOT NULL,
  "expected_amount" numeric(10, 2) NOT NULL,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "provider" text,
  "external_tx_id" text UNIQUE,
  "raw_message" text,
  "expires_at" timestamp with time zone NOT NULL,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "payment_orders_pending_amount_unique_idx"
  ON "payment_orders" ("expected_amount")
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS "payment_orders_user_status_idx"
  ON "payment_orders" ("user_id", "status");

CREATE INDEX IF NOT EXISTS "payment_orders_status_expires_idx"
  ON "payment_orders" ("status", "expires_at");

CREATE TABLE IF NOT EXISTS "unmatched_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "sender" text NOT NULL,
  "amount" numeric(10, 2),
  "external_tx_id" text UNIQUE,
  "raw_message" text NOT NULL,
  "received_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved" boolean DEFAULT false NOT NULL
);

CREATE INDEX IF NOT EXISTS "unmatched_payments_resolved_created_idx"
  ON "unmatched_payments" ("resolved", "created_at");
