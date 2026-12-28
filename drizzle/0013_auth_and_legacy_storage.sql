ALTER TABLE users ADD COLUMN auth_version integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
--> statement-breakpoint
CREATE TABLE player_profiles (
  player_id text PRIMARY KEY,
  name text NOT NULL,
  games jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE player_activity (
  player_id text PRIMARY KEY,
  name text NOT NULL,
  current_page text NOT NULL,
  current_game text,
  last_seen timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX player_activity_last_seen_idx ON player_activity (last_seen DESC);
