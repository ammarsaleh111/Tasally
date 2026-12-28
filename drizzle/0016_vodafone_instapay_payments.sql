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
