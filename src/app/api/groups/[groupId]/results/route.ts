import { finishRound, rankedResultBody, activeMembership } from "@/server/rankedResults";
import { checkPremiumAccess } from "@/lib/premium";
/**
 * POST /api/groups/[groupId]/results
 *
 * Submit a game result for a group (unlimited mode only).
 * Atomically inserts the result AND updates the aggregate totals
 * in a single transaction to keep the leaderboard consistent.
 *
 * Body: { gameKey, roundId, evidence }
 */

import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ok, fail, handleApiError } from "@/server/http";
import { resolveIdentity, RESULT_IDENTITY_HEADER } from "@/lib/groups/identity";
import {
  GROUP_GAME_KEYS,
  computeGroupPoints,
} from "@/lib/groups/constants";
import {
  checkRateLimit,
  rateLimitResponse,
  buildRateLimitKey,
} from "@/lib/rateLimit";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string }> }
) {
  try {
    const denial = await checkPremiumAccess();
    if (denial) return denial;
    const { groupId } = await params;
    const identity = await resolveIdentity();
    if (!identity) return fail(403, "IDENTITY_REQUIRED", "Your player identity is not ready yet. Please retry.");
    const expectedIdentity = request.headers.get(RESULT_IDENTITY_HEADER);
    if (expectedIdentity !== null && expectedIdentity !== identity.id) {
      return fail(403, "IDENTITY_MISMATCH", "Result belongs to a different identity");
    }

    // Rate limit: 10/min per identity per group
    const rl = await checkRateLimit(
      buildRateLimitKey(`groups:results:${groupId}`, identity.id),
      10,
      60
    );
    if (!rl.allowed) {
      return rateLimitResponse(rl, "groups:results", identity.id);
    }

    const body = await request.json();
    const parsed = rankedResultBody.safeParse(body);
    if (!parsed.success) {
      return fail(422, "VALIDATION_ERROR", "Invalid input", {
        issues: parsed.error.flatten(),
      });
    }

    const { gameKey, roundId, evidence } = parsed.data;

    if (!z.uuid().safeParse(groupId).success || !GROUP_GAME_KEYS.has(gameKey)) {
      return fail(400, "INVALID_GAME", "Invalid game or group");
    }

    return await db.transaction(async tx => {
      if (!(await tx.execute(activeMembership(identity.id, groupId))).length) {
        return fail(403, "NOT_A_MEMBER", "You are not an active member of this group");
      }
      const verified = await finishRound(tx, identity.id, `group:${groupId}`, gameKey, roundId, evidence);
      if (!verified) return fail(422, "INVALID_RESULT", "This round or its answers could not be verified.");
      const { won, moves, timeMs } = verified;
      const pointsAwarded = computeGroupPoints(gameKey, won, moves, timeMs);

      const result = await tx.execute(sql`
        WITH inserted AS (
          INSERT INTO group_game_results (group_id, identity_id, game_key, mode, won, moves, time_ms, points_awarded)
          VALUES (${groupId}, ${identity.id}, ${gameKey}, 'unlimited', ${won}, ${moves ?? null}, ${timeMs}, ${pointsAwarded})
          RETURNING id, points_awarded, played_at
        )
        INSERT INTO group_member_totals (group_id, identity_id, total_points, total_time_ms, games_played, wins, updated_at)
        VALUES (
          ${groupId},
          ${identity.id},
          ${pointsAwarded},
          ${timeMs},
          1,
          ${won ? 1 : 0},
          now()
        )
        ON CONFLICT (group_id, identity_id) DO UPDATE SET
          total_points = group_member_totals.total_points + EXCLUDED.total_points,
          total_time_ms = group_member_totals.total_time_ms + EXCLUDED.total_time_ms,
          games_played = group_member_totals.games_played + 1,
          wins = group_member_totals.wins + EXCLUDED.wins,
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
