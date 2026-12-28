import React from "react";
import SiteHeader from "@/components/SiteHeader";
import PremiumCheckoutClient from "@/components/premium/PremiumCheckoutClient";
import { auth } from "@/lib/auth";
import { getUserBillingOverview } from "@/lib/payments/service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Tasally Premium — Vodafone Cash & InstaPay",
  description:
    "Upgrade to Tasally Premium for 30 days using Vodafone Cash or InstaPay with automatic instant verification.",
};

export default async function PremiumPage() {
  const session = await auth();
  const userId = session?.user?.id ?? null;

  let overview = {
    membership: { isPremium: false, premiumUntil: null as string | null },
    activeOrder: null as any,
    recentPayments: [] as any[],
    phoneNumber: process.env.PHONE_NUMBER?.trim() || null,
  };

  if (userId) {
    try {
      overview = await getUserBillingOverview(userId);
    } catch (error) {
      console.error("[premium/page] Failed to load billing overview:", error);
    }
  }

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <SiteHeader />
      <main>
        <PremiumCheckoutClient
          isAuthenticated={Boolean(userId)}
          userEmail={session?.user?.email ?? null}
          initialMembership={overview.membership}
          initialActiveOrder={overview.activeOrder}
          initialRecentPayments={overview.recentPayments}
          initialPhoneNumber={overview.phoneNumber}
        />
      </main>
    </div>
  );
}
