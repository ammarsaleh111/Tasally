import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { premiumStatus } from "@/lib/premium";

export const metadata = { title: "Tasally Premium" };

export default async function PremiumPage() {
  const status = await premiumStatus();
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-xl px-6 py-14">
        <h1 className="text-4xl font-bold">Tasally Premium</h1>
        <p className="mt-3 text-2xl">33 EGP per month</p>
        <p className="mt-6">Start a group with friends, invite players and compete on your group leaderboard. Membership also includes Spelling Bee, Strands and Mini Crossword.</p>
        <p className="mt-4">Play Waffle, Numbers, Trivia, Connections, Combinations and Wordle for free.</p>
        <p className="my-6 font-semibold">{status === "active" ? "Your Premium membership is active." : "Membership sales are coming soon."}</p>
        {status === "guest" && <Link className="mr-5 underline" href="/login?next=/premium">Member sign-in</Link>}
        <Link className="underline" href="/games">Browse games</Link>
      </main>
    </>
  );
}
