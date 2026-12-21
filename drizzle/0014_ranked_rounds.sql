CREATE TABLE ranked_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id uuid NOT NULL REFERENCES identities(id) ON DELETE CASCADE,
  game_key text NOT NULL,
  scope text NOT NULL,
  day_key date NOT NULL,
  fixed_day boolean NOT NULL,
  puzzle jsonb NOT NULL,
  answers jsonb NOT NULL DEFAULT '[]',
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  used_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX ranked_rounds_daily_idx
  ON ranked_rounds (identity_id, scope, game_key, day_key) WHERE fixed_day;
--> statement-breakpoint
CREATE INDEX ranked_rounds_expiry_idx ON ranked_rounds (started_at);
