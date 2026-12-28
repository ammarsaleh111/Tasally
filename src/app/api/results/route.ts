import { isPremiumGame } from "@/lib/premium-games";
import { checkPremiumAccess } from "@/lib/premium";
import { db, gameEvents, gameResults, guestProfiles } from "@/db";
import { resolveIdentity, RESULT_IDENTITY_HEADER } from "@/lib/groups/identity";
import { computeScore } from "@/server/scoring";
import { finishRound, rankedResultBody } from "@/server/rankedResults";
import { eq } from "drizzle-orm";
import { identities } from "@/db";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitResponse, buildRateLimitKey, RATE_LIMITS } from "@/lib/rateLimit";

export async function POST(request: Request) {
  try {
    const identity = await resolveIdentity();
    if (!identity) return NextResponse.json({ error: "Player identity required" }, { status: 403 });
    const expectedIdentity = request.headers.get(RESULT_IDENTITY_HEADER);
    if (expectedIdentity !== null && expectedIdentity !== identity.id) {
      return NextResponse.json({ error: "Result belongs to a different identity" }, { status: 403 });
    }

    const rateResult = await checkRateLimit(
      buildRateLimitKey("results", identity.id), RATE_LIMITS.RESULTS.max, RATE_LIMITS.RESULTS.windowSeconds,
    );
    if (!rateResult.allowed) return rateLimitResponse(rateResult, "/api/results", identity.id);

    const parsed = rankedResultBody.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "A ranked round and answers are required" }, { status: 422 });
    const { gameKey, roundId, evidence } = parsed.data;
    if (isPremiumGame(gameKey)) {
      const denial = await checkPremiumAccess();
      if (denial) return denial;
    }

    return await db.transaction(async tx => {
      const [owner] = await tx.select({ userId: identities.userId }).from(identities)
        .where(eq(identities.id, identity.id)).for("update");
      if (!owner || owner.userId !== identity.userId) {
        return NextResponse.json({ error: "Player identity changed. Sign in again before submitting." }, { status: 403 });
      }
      const verified = await finishRound(tx, identity.id, "daily", gameKey, roundId, evidence);
      if (!verified) return NextResponse.json({ error: "This round or its answers could not be verified" }, { status: 422 });
      const { won, moves, timeMs, dayKey, metadata } = verified;
      const result = computeScore({ gameKey, mode: "daily", success: won, attempts: moves, durationMs: timeMs, metadata });
      const userId = identity.userId;
      const guestId = userId ? null : (identity.guestId ?? identity.id);
      const now = new Date();

      if (guestId) {
        await tx.insert(guestProfiles).values({ id: guestId, displayName: identity.displayName, lastSeenAt: now })
          .onConflictDoUpdate({ target: guestProfiles.id, set: { displayName: identity.displayName, lastSeenAt: now } });
      }
      const [inserted] = await tx.insert(gameResults).values({
        userId, guestId, gameKey, mode: "daily", score: result.score,
        durationMs: result.durationMs, attempts: result.attempts, success: result.success,
        playedAt: now, dayKey, monthKey: dayKey.slice(0, 7), metadata: result.metadata,
      }).onConflictDoNothing().returning({ id: gameResults.id, score: gameResults.score });
      if (!inserted) return NextResponse.json({ error: "Already submitted for this puzzle day" }, { status: 409 });

      await tx.insert(gameEvents).values({
        userId, guestId, gameKey, type: won ? "WIN" : "LOSE", score: result.score, durationMs: result.durationMs,
      });
      return NextResponse.json(inserted);
    });
  } catch (error) {
    console.error("[results]", error);
    return NextResponse.json({ error: "Failed to save result" }, { status: 500 });
  }
}
