import { finishRound, rankedResultBody } from "@/server/rankedResults";
import { isPremiumGame } from "@/lib/premium-games";
import { checkPremiumAccess } from "@/lib/premium";
/**
 * POST /api/games/global/results
 *
 * Submit a game result for the GLOBAL leaderboard (unlimited mode).
 * Atomically inserts the result AND updates the aggregate totals
 * in a single transaction to keep the leaderboard consistent.
 *
 * Body: { gameKey, roundId, evidence }
 *
 * CRITICAL: This is SEPARATE from group results.
 * Global results → global_game_results + global_player_totals
 * Group results → group_game_results + group_member_totals
 */

import { NextRequest } from "next/server";

import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ok, fail, handleApiError } from "@/server/http";
import { resolveIdentity, RESULT_IDENTITY_HEADER } from "@/lib/groups/identity";
import { computeGroupPoints } from "@/lib/groups/constants";
import {
  checkRateLimit,
  rateLimitResponse,
  buildRateLimitKey,
} from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  try {
    const identity = await resolveIdentity();
    if (!identity) return fail(403, "IDENTITY_REQUIRED", "Your player identity is not ready yet. Please retry.");
    const expectedIdentity = request.headers.get(RESULT_IDENTITY_HEADER);
    if (expectedIdentity !== null && expectedIdentity !== identity.id) {
      return fail(403, "IDENTITY_MISMATCH", "Result belongs to a different identity");
    }

    // Rate limit: 10/min per identity
    const rl = await checkRateLimit(
      buildRateLimitKey("global:results", identity.id),
      10,
      60
    );
    if (!rl.allowed) {
      return rateLimitResponse(rl, "global:results", identity.id);
    }

    const body = await request.json();
    const parsed = rankedResultBody.safeParse(body);
    if (!parsed.success) {
      return fail(422, "VALIDATION_ERROR", "Invalid input", {
        issues: parsed.error.flatten(),
      });
    }

    const { gameKey, roundId, evidence } = parsed.data;
    if (isPremiumGame(gameKey)) {
      const denial = await checkPremiumAccess();
      if (denial) return denial;
    }

    if (gameKey === "crossword") return fail(400, "INVALID_GAME", "Crossword is available on the daily board.");

    return await db.transaction(async tx => {
      const verified = await finishRound(tx, identity.id, "global", gameKey, roundId, evidence);
      if (!verified) return fail(422, "INVALID_RESULT", "This round or its answers could not be verified.");
      const { won, moves, timeMs } = verified;
      const pointsAwarded = computeGroupPoints(gameKey, won, moves, timeMs);

      const result = await tx.execute(sql`
        WITH inserted AS (
          INSERT INTO global_game_results (identity_id, game_key, won, moves, time_ms, points_awarded)
          VALUES (${identity.id}, ${gameKey}, ${won}, ${moves ?? null}, ${timeMs}, ${pointsAwarded})
          RETURNING id, points_awarded, played_at
        )
        INSERT INTO global_player_totals (identity_id, total_points, total_time_ms, games_played, wins, updated_at)
        VALUES (
          ${identity.id},
          ${pointsAwarded},
          ${timeMs},
          1,
          ${won ? 1 : 0},
          now()
        )
        ON CONFLICT (identity_id) DO UPDATE SET
          total_points = global_player_totals.total_points + EXCLUDED.total_points,
          total_time_ms = global_player_totals.total_time_ms + EXCLUDED.total_time_ms,
          games_played = global_player_totals.games_played + 1,
          wins = global_player_totals.wins + EXCLUDED.wins,
          updated_at = now()
        RETURNING total_points, total_time_ms, games_played, wins
      `);

      const totals = result[0];

      return ok({
        pointsAwarded,
        totals: {
          totalPoints: totals?.total_points ?? pointsAwarded,
          totalTimeMs: totals?.total_time_ms ?? timeMs,
          gamesPlayed: totals?.games_played ?? 1,
          wins: totals?.wins ?? (won ? 1 : 0),
        },
      });
    });
  } catch (error) {
    return handleApiError(error);
  }
}
