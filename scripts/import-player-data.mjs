import { readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

const source = process.argv[2];
const connection = process.env.DATABASE_URL;
if (!source || !connection) {
  throw new Error("Run with DATABASE_URL and the directory containing the private players.json and activity.json backups.");
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(join(source, file), "utf-8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

function timestamp(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : new Date();
}

const [players, activity] = await Promise.all([
  readJson("players.json", []),
  readJson("activity.json", { sessions: [] }),
]);
const db = postgres(connection, { max: 1 });
try {
  const counts = await db.begin(async tx => {
    let profiles = 0;
    let sessions = 0;
    for (const player of players) {
      if (typeof player.userId !== "string" || typeof player.name !== "string") continue;
      const result = await tx`INSERT INTO player_profiles (player_id, name, games, created_at, updated_at)
        VALUES (${player.userId}, ${player.name}, ${tx.json(player.games ?? {})}, ${timestamp(player.createdAt)}, ${timestamp(player.updatedAt)})
        ON CONFLICT (player_id) DO NOTHING`;
      profiles += result.count;
    }
    for (const session of activity.sessions ?? []) {
      if (typeof session.userId !== "string") continue;
      const result = await tx`INSERT INTO player_activity (player_id, name, current_page, current_game, last_seen)
        VALUES (${session.userId}, ${session.name ?? "Anonymous"}, ${session.currentPage ?? "unknown"}, ${session.currentGame ?? null}, ${timestamp(session.lastSeen)})
        ON CONFLICT (player_id) DO NOTHING`;
      sessions += result.count;
    }
    return { profiles, sessions };
  });
  console.log(`Imported ${counts.profiles} player profiles and ${counts.sessions} activity records.`);
} finally {
  await db.end();
}
