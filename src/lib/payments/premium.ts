import { eq } from "drizzle-orm";
import { db, users } from "@/db";

export interface PremiumStatus {
  isPremium: boolean;
  premiumUntil: string | null;
}

/**
 * Reads users.premium_until > now() directly to determine active Premium membership.
 */
export async function premiumStatus(userId: string): Promise<PremiumStatus> {
  const [row] = await db
    .select({ premiumUntil: users.premiumUntil })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!row?.premiumUntil) {
    return { isPremium: false, premiumUntil: null };
  }

  const nowMs = Date.now();
  const isPremium = row.premiumUntil.getTime() > nowMs;
  return {
    isPremium,
    premiumUntil: row.premiumUntil.toISOString(),
  };
}
