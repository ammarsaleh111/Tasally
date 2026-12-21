import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { auth } from "@/lib/auth";
import { billingAccount } from "@/lib/billing/store";
import { config } from "@/lib/billing/paymob";
import { sql_client as db } from "@/db";
import { subscribe, cancelRenewal, refreshMembership, restartMembership } from "./actions";

export const metadata = { title: "Tasally Premium · 33 EGP" };
const offers = [
  ["Groups", "Invite friends and see who leads your private leaderboard."],
  ["Mini Crossword", "Take a five-minute clue break between rounds."],
  ["Spelling Bee", "Turn seven letters into as many words as you can."],
  ["Strands", "Trace hidden words and uncover the theme that ties them together."],
];
const messages = {
  returned: "You returned from Paymob. Check your membership status below.",
  pending: "Your membership is being confirmed. Check back here before paying again.",
  unavailable: "Checkout is temporarily unavailable. Please try again later.",
  details: "Enter your first and last name and a phone number including the country code.",
  restart: "Your old renewal is off. Use the form below to pay again with Paymob.",
  canceled: "Renewal is off. You can play through the end of your paid period.",
  "cancel-error": "Cancellation could not be confirmed. Please try again.",
};

export default async function PremiumPage({ searchParams }) {
  const params = await searchParams;
  const user = (await auth())?.user;
  const account = user?.id ? await billingAccount(user.id) : null;
  const payments = user?.id ? await db`SELECT p.transaction_id,p.paid_at,p.reversed,p.refunded_cents FROM billing_payments p
    JOIN billing_orders o ON o.id=p.order_id WHERE o.user_id=${user.id} ORDER BY p.paid_at DESC LIMIT 6` : [];
  const source = ["home","groups","spelling","crossword","strands"].includes(params.from) ? params.from : "direct";
  const prompt = offers.find(([title]) => title.toLowerCase().startsWith(source === "crossword" ? "mini" : source));
  return <>
    <SiteHeader />
    <main className="mx-auto max-w-5xl px-5 py-12">
      <section className="grid gap-8 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="font-semibold text-amber-700 dark:text-amber-400" lang="ar">تسالي بريميوم</p>
          <h1 className="mt-2 text-4xl font-bold">Tasally Premium</h1>
          <p className="my-4 text-lg">{prompt ? prompt[0] + " is included with membership." : "Bring your friends together for a daily puzzle challenge."}</p>
          <dl className="divide-y">{offers.map(([title, detail]) => <div className="py-3" key={title}>
            <dt className="font-bold">{title}</dt><dd>{detail}</dd></div>)}</dl>
        </div>
        <div className="self-start rounded-2xl border border-amber-500/40 bg-amber-500/5 p-6">
          <h2 className="text-3xl font-bold">33 EGP <span className="text-base font-normal">every 30 days</span></h2>
          <p className="my-3" dir="rtl" lang="ar">٣٣ جنيه كل ٣٠ يوم. الاشتراك بيتجدد تلقائيًا وتقدر تلغي التجديد من هنا في أي وقت.</p>
          <p>Renews automatically. Cancel here at any time and keep access through your paid period.</p>
          {messages[params.status] && <p role="status" className="my-4 font-semibold">{messages[params.status]}</p>}
          {account?.active && <p className="my-3">{account.inGrace ? "Renewal grace period runs through " : "Your membership runs through "}{new Date(account.until).toLocaleDateString("en-GB",{timeZone:"Africa/Cairo",dateStyle:"long"})}.</p>}
          {account?.recovery && config() && <form action={restartMembership} className="my-4">
            <p>End your old renewal before opening a new checkout with your preferred card.</p>
            <button className="mt-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-black">Update card / pay again</button>
          </form>}
          {account?.renewable ? <form action={cancelRenewal}><button className="my-4 underline">Cancel renewal · إلغاء التجديد</button></form>
            : account?.active ? <Link className="my-4 block underline" href="/groups">Open your groups</Link>
            : !user ? <Link className="my-4 block rounded-xl bg-amber-400 px-4 py-3 text-center font-semibold text-black" href={"/login?next="+encodeURIComponent("/premium?from="+source)}>Sign in to subscribe · تسجيل الدخول</Link>
            : config() ? <form action={subscribe} className="my-5 grid gap-3">
              <input type="hidden" name="source" value={source}/>
              {[["first","First name","given-name"],["last","Last name","family-name"],["phone","Phone with country code","tel"]].map(([key,label,auto]) =>
                <label key={key} className="text-sm">{label}<input className="block w-full rounded border bg-transparent px-2 py-2" name={key} autoComplete={auto} required maxLength={key==="phone"?16:50} type={key==="phone"?"tel":"text"}/></label>)}
              <button className="rounded-xl bg-amber-400 px-4 py-3 font-bold text-black">Subscribe with Paymob · اشترك</button>
            </form> : <p className="my-4">Checkout will open when merchant setup is complete.</p>}
          {user && config() && <form action={refreshMembership}><button className="mb-3 underline">Check payment status · تحديث حالة الدفع</button></form>}
          <Link className="underline" href="/games">Explore the six free games</Link>
        </div>
      </section>
      {payments.length>0 && <section className="mt-8"><h2 className="font-bold">Payment history · المدفوعات</h2>
        <ul>{payments.map(p=><li key={p.transaction_id}>{new Date(p.paid_at).toLocaleDateString("en-GB")} · 33 EGP · {p.reversed?"Reversed":p.refunded_cents?"Refunded "+(p.refunded_cents/100)+" EGP":"Paid"} · Paymob #{p.transaction_id}</li>)}</ul></section>}
    </main>
  </>;
}
