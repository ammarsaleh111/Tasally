CREATE TABLE billing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_order text UNIQUE,
  subscription_id text UNIQUE,
  checkout_url text,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '65 minutes',
  state text NOT NULL DEFAULT 'pending',
  source text NOT NULL DEFAULT 'direct',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX billing_orders_user_idx ON billing_orders(user_id, created_at DESC);
CREATE TABLE billing_payments (
  transaction_id text PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES billing_orders(id) ON DELETE CASCADE,
  paid_at timestamptz NOT NULL,
  paid_until timestamptz NOT NULL,
  refunded_cents integer NOT NULL DEFAULT 0,
  reversed boolean NOT NULL DEFAULT false
);
CREATE INDEX billing_payments_order_idx ON billing_payments(order_id);
