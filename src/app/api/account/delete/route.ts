import { billingAccount } from "@/lib/billing/store";
import { NextResponse } from "next/server";
import { eq, or, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import {
  accounts,
  gameEvents,
  gameResults,
  globalGameResults,
  globalPlayerTotals,
  presenceSessions,
  sessions,
  themeSettings,
  users,
  verificationTokens,
  identities,
  groupMembers,
  groupGameResults,
  groupMemberTotals,
  groupInvites,
  groups,
} from "@/db";
import { db } from "@/db";
import { getActivityStore, getAllPlayers, saveActivityStore, savePlayers } from "@/lib/serverData";
import { checkRateLimit, rateLimitResponse, buildRateLimitKey, RATE_LIMITS } from "@/lib/rateLimit";
import { createRequestTimer, logRequestMetrics } from "@/lib/observability";

export async function DELETE(request: Request) {
  const timer = createRequestTimer();
  
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email ?? null;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const billing = await billingAccount(userId);
    if (billing.renewable || billing.pending) {
      return NextResponse.json({ error: "Resolve pending checkout or cancel your subscription on the Premium page before deleting your account." }, { status: 409 });
    }

    // Rate limiting: 1/hour per user
    const rateLimitKey = buildRateLimitKey('account-delete', userId);
    const rateResult = await checkRateLimit(
      rateLimitKey,
      RATE_LIMITS.ACCOUNT_DELETE.max,
      RATE_LIMITS.ACCOUNT_DELETE.windowSeconds
    );

    if (!rateResult.allowed) {
      logRequestMetrics({
        route: '/api/account/delete',
        method: 'DELETE',
        statusCode: 429,
        durationMs: timer.elapsed(),
        rateLimited: true,
        timestamp: new Date().toISOString(),
      });
      return rateLimitResponse(rateResult, '/api/account/delete', userId);
    }

    // Best-effort cleanup for file-backed stores (admin dashboards)
    let playersBackup = null;
    let activityBackup = null;
    try {
      playersBackup = await getAllPlayers();
      activityBackup = await getActivityStore();

      const nextPlayers = (playersBackup || []).filter((p: any) => p.userId !== userId);
      const nextSessions = (activityBackup?.sessions || []).filter((s: any) => s.userId !== userId);

      await savePlayers(nextPlayers);
      await saveActivityStore({ ...(activityBackup || {}), sessions: nextSessions });
    } catch (error) {
      console.error("[account/delete] failed to update server data", error);
      return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
    }

    try {
      await db.transaction(async (tx) => {
        // Serialize account removal with hosted checkout creation.
        await tx.execute(sql`SELECT id FROM users WHERE id=${userId} FOR UPDATE`);
        const [openOrder] = await tx.execute(sql`SELECT id FROM billing_orders WHERE user_id=${userId}
          AND ((state='pending' AND expires_at>now()) OR
               (subscription_id IS NOT NULL AND state NOT IN ('canceled','cancelled','ended'))) LIMIT 1`);
        if (openOrder) throw new Error("BILLING_ACTIVE");
        // Look up user's identity for cascade deletion (BUG-014)
        const userIdentity = await tx.select({ id: identities.id })
          .from(identities)
          .where(eq(identities.userId, userId))
          .limit(1);
        const identityId = userIdentity[0]?.id;

        // Clean up identity-based tables if identity exists
        if (identityId) {
          await tx.delete(groupMemberTotals).where(eq(groupMemberTotals.identityId, identityId));
          await tx.delete(groupGameResults).where(eq(groupGameResults.identityId, identityId));
          await tx.delete(groupMembers).where(eq(groupMembers.identityId, identityId));
          await tx.delete(groupInvites).where(
            or(
              eq(groupInvites.inviterIdentityId, identityId),
              eq(groupInvites.inviteeIdentityId, identityId)
            )
          );
          await tx.delete(groups).where(eq(groups.ownerIdentityId, identityId));
          await tx.delete(globalGameResults).where(eq(globalGameResults.identityId, identityId));
          await tx.delete(globalPlayerTotals).where(eq(globalPlayerTotals.identityId, identityId));
        }

        await tx.delete(gameResults).where(eq(gameResults.userId, userId));
        await tx.delete(gameEvents).where(eq(gameEvents.userId, userId));
        await tx.delete(presenceSessions).where(eq(presenceSessions.userId, userId));
        await tx.delete(sessions).where(eq(sessions.userId, userId));
        await tx.delete(accounts).where(eq(accounts.userId, userId));
        if (email) {
          await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, email));
        }
        await tx
          .update(themeSettings)
          .set({ updatedByUserId: null })
          .where(eq(themeSettings.updatedByUserId, userId));
        await tx.delete(users).where(eq(users.id, userId));

        // Delete identity row last
        if (identityId) {
          await tx.delete(identities).where(eq(identities.id, identityId));
        }
      });
    } catch (error) {
      // Attempt to restore file-backed data if DB deletion fails
      try {
        if (playersBackup) {
          await savePlayers(playersBackup);
        }
        if (activityBackup) {
          await saveActivityStore(activityBackup);
        }
      } catch (restoreError) {
        console.error("[account/delete] failed to restore server data", restoreError);
      }

      if (error instanceof Error && error.message === "BILLING_ACTIVE") {
        return NextResponse.json({ error: "Resolve billing on the Premium page before deleting your account." }, { status: 409 });
      }
      console.error("[account/delete] failed to delete account", error);
      return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[account/delete] unexpected error", error);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
