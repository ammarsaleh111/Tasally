import { db } from "@/db";
import { isPremiumGame } from "@/lib/premium-games";
import { checkPremiumAccess } from "@/lib/premium";
import { resolveIdentity } from "@/lib/groups/identity";
import { checkRateLimit, getClientIP, rateLimitResponse } from "@/lib/rateLimit";
import { activeMembership, rankedStart, startRound } from "@/server/rankedResults";
import { fail, handleApiError, ok } from "@/server/http";

export async function POST(request: Request) {
  try {
    const ip = getClientIP(request);
    const ipLimit = await checkRateLimit(`ranked:start:ip:${ip}`, 40, 60);
    if (!ipLimit.allowed) return rateLimitResponse(ipLimit, "/api/games/ranked/start", ip);
    const input = rankedStart.safeParse(await request.json().catch(() => null));
    if (!input.success || (input.data.gameKey === "crossword" && (input.data.mode !== "daily" || input.data.groupId))) {
      return fail(422, "VALIDATION_ERROR", "Invalid puzzle request");
    }
    const identity = await resolveIdentity();
    if (!identity) return fail(403, "IDENTITY_REQUIRED", "Your player identity is not ready yet. Please retry.");
    const limit = await checkRateLimit(`ranked:start:${identity.id}`, 20, 60);
    if (!limit.allowed) return rateLimitResponse(limit, "/api/games/ranked/start", identity.id);

    const { gameKey, groupId } = input.data;
    if (groupId || isPremiumGame(gameKey)) {
      const denial = await checkPremiumAccess();
      if (denial) return denial;
    }
    if (groupId && !(await db.execute(activeMembership(identity.id, groupId))).length) {
      return fail(403, "NOT_A_MEMBER", "You are not an active member of this group");
    }
    const round = await startRound(identity.id, input.data);
    if (!round) return fail(404, "PUZZLE_UNAVAILABLE", "This puzzle is unavailable for ranked play");
    return ok(round, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
