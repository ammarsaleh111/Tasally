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

  let overview: Awaited<ReturnType<typeof getUserBillingOverview>> | null = null;

  if (userId) {
    try {
      overview = await getUserBillingOverview(userId);
    } catch (error) {
      console.error("[premium/page] Failed to load billing overview:", error);
      return (
        <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
          <SiteHeader />
          <main className="mx-auto max-w-3xl px-5 py-12">
            <p role="alert">
              Payment status is temporarily unavailable. Please try again later and do not transfer
              until an active payment amount is shown.
            </p>
          </main>
        </div>
      );
    }
  }

  const membership = overview?.membership ?? { isPremium: false, premiumUntil: null };
  const activeOrder = overview?.activeOrder ?? null;
  const recentPayments = overview?.recentPayments ?? [];
  const phoneNumber = overview?.phoneNumber ?? process.env.PHONE_NUMBER?.trim() ?? null;

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <SiteHeader />
      <main>
        <PremiumCheckoutClient
          isAuthenticated={Boolean(userId)}
          userEmail={session?.user?.email ?? null}
          initialMembership={membership}
          initialActiveOrder={activeOrder}
          initialRecentPayments={recentPayments}
          initialPhoneNumber={phoneNumber}
        />
      </main>
    </div>
  );
}
