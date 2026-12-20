import { billingAccount } from "@/lib/billing/store";
import { auth } from "@/lib/auth";
import { fail } from "@/server/http";

export async function premiumStatus() {
  const userId = (await auth())?.user?.id;
  if (!userId) return "guest";

  return (await billingAccount(userId)).active ? "active" : "free";
}

export async function checkPremiumAccess() {
  const status = await premiumStatus();
  if (status === "active") return null;
  return fail(status === "guest" ? 401 : 403, "PREMIUM_REQUIRED",
    "This feature requires Tasally Premium.", undefined,
    { headers: { "Cache-Control": "private, no-store" } });
}
