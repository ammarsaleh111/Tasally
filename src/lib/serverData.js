import { sql_client as db } from '@/db';
import { resolveIdentity } from '@/lib/groups/identity';

export async function currentPlayerId() {
  const player = await resolveIdentity();
  return player?.userId ?? player?.guestId ?? player?.id ?? null;
}

export function getAllPlayers() {
  return db`SELECT player_id AS "userId", name FROM player_profiles ORDER BY updated_at DESC`;
}

export async function isPlayerNameAvailable(name) {
  const [existing] = await db`SELECT 1 FROM player_profiles WHERE lower(name) = lower(${name}) LIMIT 1`;
  return !existing;
}

export function savePlayer({ userId, name, games, createdAt, updatedAt }) {
  return db`INSERT INTO player_profiles (player_id, name, games, created_at, updated_at)
    VALUES (${userId}, ${name}, ${JSON.stringify(games)}::jsonb, ${createdAt}, ${updatedAt})
    ON CONFLICT (player_id) DO UPDATE SET
      name = excluded.name, games = excluded.games, updated_at = excluded.updated_at
    WHERE excluded.updated_at >= player_profiles.updated_at`;
}

export async function deletePlayer(userId) {
  return db.begin(async tx => {
    const [deleted] = await tx`DELETE FROM player_profiles WHERE player_id = ${userId} RETURNING player_id AS "userId", name`;
    if (deleted) await tx`DELETE FROM player_activity WHERE player_id = ${userId}`;
    return deleted;
  });
}

export function getActivePlayers() {
  return db`SELECT player_id AS "userId", name, last_seen AS "lastSeen",
    current_page AS "currentPage", current_game AS "currentGame"
    FROM player_activity WHERE last_seen > now() - interval '5 minutes' ORDER BY last_seen DESC LIMIT 500`;
}

export function saveActivity(userId, name, page, game, seenAt) {
  return db`INSERT INTO player_activity (player_id, name, current_page, current_game, last_seen)
    VALUES (${userId}, ${name}, ${page}, ${game}, ${seenAt.toISOString()})
    ON CONFLICT (player_id) DO UPDATE SET name = excluded.name,
      current_page = excluded.current_page, current_game = excluded.current_game, last_seen = excluded.last_seen
    WHERE excluded.last_seen >= player_activity.last_seen`;
}
