// Emit schema SQL for a fresh, disposable PostgreSQL database.
// Apply with psql --single-transaction -v ON_ERROR_STOP=1.
import { readFileSync } from "node:fs";

const directory = new URL("../drizzle/", import.meta.url);
const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8"));
const invalidExpiryIndex = /CREATE INDEX IF NOT EXISTS rate_limits_expires_cleanup_idx\s+ON rate_limits \(expires_at\)\s+WHERE expires_at < now\(\);/;
const existingExpiryIndex = "-- Expiry cleanup uses rate_limits_expires_idx from migration 0003.";

const migrations = journal.entries.map(({ tag }) => {
  const sql = readFileSync(new URL(`${tag}.sql`, directory), "utf8");
  if (tag !== "0005_scalability_indexes_and_cache") return sql;

  // PostgreSQL rejects now() in a partial-index predicate. Migration 0003
  // already provides the expiry index used by the current migration 0005.
  if (!invalidExpiryIndex.test(sql) && !sql.includes(existingExpiryIndex)) {
    throw new Error("Review test bootstrap after migration 0005 changed");
  }
  return sql
    .replaceAll("CREATE INDEX CONCURRENTLY", "CREATE INDEX")
    .replace(invalidExpiryIndex, "");
});

process.stdout.write(migrations.join("\n") + "\n");
