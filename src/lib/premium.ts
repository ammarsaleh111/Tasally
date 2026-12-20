import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { auth } from "@/lib/auth";
import { fail } from "@/server/http";

export async function premiumStatus() {
  const userId = (await auth())?.user?.id;
  if (!userId) return "guest";

  const [account] = await db.select({ until: users.premiumUntil })
    .from(users).where(eq(users.id, userId)).limit(1);
  return account?.until && account.until.getTime() > Date.now() ? "active" : "free";
}

export async function checkPremiumAccess() {
  const status = await premiumStatus();
  if (status === "active") return null;
  return fail(status === "guest" ? 401 : 403, "PREMIUM_REQUIRED",
    "This feature requires Tasally Premium.", undefined,
    { headers: { "Cache-Control": "private, no-store" } });
}
