"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db as orm, sql_client as db } from "@/db";
import { auth } from "@/lib/auth";
import { reconcile } from "@/lib/billing/reconcile";
import { billingAccount, canRestartRenewal } from "@/lib/billing/store";
import { bearer, checkoutUrl, config, confirmPlan, paymob, PRICE } from "@/lib/billing/paymob";

export async function subscribe(form: FormData) {
  const user = (await auth())?.user;
  if (!user?.id || !user.email) redirect("/login?next=/premium");
  const settings = config();
  if (!settings) redirect("/premium?status=unavailable");
  const input = z.object({
    first: z.string().trim().min(1).max(50), last: z.string().trim().min(1).max(50),
    phone: z.string().trim().regex(/^\+?[0-9]{10,15}$/),
    source: z.enum(["home","groups","spelling","crossword","strands","direct"]).catch("direct"),
  }).safeParse(Object.fromEntries(form));
  if (!input.success) redirect("/premium?status=details");
  const {first,last,phone,source} = input.data;
  const userId = user.id;
  if ((await billingAccount(userId)).active) redirect("/premium");
  let destination = "/premium?status=pending";
  try {
    destination = await orm.transaction(async tx => {
      const [member] = await tx.execute(sql`SELECT premium_until > now() AS paid FROM users WHERE id=${userId} FOR UPDATE`);
      if (!member || member.paid) return "/premium";
      const [recentPayment] = await tx.execute(sql`SELECT 1 FROM billing_orders o JOIN billing_payments p ON p.order_id=o.id
        WHERE o.user_id=${userId} AND NOT p.reversed AND p.paid_until > now() LIMIT 1`);
      if (recentPayment) return "/premium";
      const [existing] = await tx.execute(sql`SELECT checkout_url FROM billing_orders WHERE user_id=${userId}
        AND ((state='pending' AND expires_at>now()) OR (subscription_id IS NOT NULL AND state NOT IN ('canceled','cancelled','ended')))
        ORDER BY created_at DESC LIMIT 1`);
      if (existing) return String(existing.checkout_url || "").trim() || "/premium?status=pending";
      await confirmPlan(settings);
      const [order] = await tx.execute(sql`INSERT INTO billing_orders(user_id,source) VALUES(${userId},${source}) RETURNING id`);
      const intention = await paymob("v1/intention/", "POST", "Token " + settings.secret, {
        amount: PRICE, currency: "EGP", payment_methods: [settings.integration], subscription_plan_id: settings.plan,
        special_reference: order.id, expiration: 3600,
        billing_data: {first_name:first,last_name:last,email:user.email,phone_number:phone,country:"EG"},
        items: [{name:"Tasally Premium",amount:PRICE,quantity:1,description:"30 days of membership"}],
        notification_url: new URL("/api/billing/paymob", settings.site).href,
        redirection_url: new URL("/premium?status=returned", settings.site).href,
      });
      const result = z.object({intention_order_id:z.coerce.number().int().positive().safe(),client_secret:z.string().min(1)}).parse(intention);
      const url = checkoutUrl(settings.publicKey,result.client_secret);
      await tx.execute(sql`UPDATE billing_orders SET provider_order=${String(result.intention_order_id)},checkout_url=${url} WHERE id=${order.id}`);
      return url;
    });
  } catch { destination = "/premium?status=unavailable"; }
  redirect(destination);
}

async function stopRenewal(userId: string, settings: NonNullable<ReturnType<typeof config>>, recovery: boolean) {
  return orm.transaction(async tx => {
    await tx.execute(sql`SELECT id FROM users WHERE id=${userId} FOR UPDATE`);
    const [order] = await tx.execute(sql`
      SELECT o.subscription_id, o.state,
        (SELECT max(p.paid_until) FROM billing_payments p WHERE p.order_id=o.id AND NOT p.reversed) AS paid_until
      FROM billing_orders o
      WHERE o.user_id=${userId} AND o.subscription_id IS NOT NULL
        AND o.state NOT IN ('canceled','cancelled','ended')
      ORDER BY o.created_at DESC LIMIT 1`);
    if (!order) return true;
    if (recovery) {
      const [access] = await tx.execute(sql`SELECT
        (u.premium_until > now() OR EXISTS (
          SELECT 1 FROM billing_orders o JOIN billing_payments p ON p.order_id=o.id
          WHERE o.user_id=u.id AND NOT p.reversed AND p.paid_until > now()
        )) AS paid FROM users u WHERE u.id=${userId}`);
      if (access?.paid || !canRestartRenewal(String(order.state), Number(new Date(String(order.paid_until ?? ""))) || 0)) {
        return false;
      }
    }

    const endpoint = "api/acceptance/subscriptions/" + order.subscription_id;
    const token = await bearer(settings.apiKey);
    try {
      await paymob(endpoint + "/cancel", "POST", token);
    } catch (error) {
      const current = await paymob(endpoint, "GET", token);
      if (!["canceled", "cancelled", "ended"].includes(String(current.state).toLowerCase())) throw error;
    }
    await tx.execute(sql`UPDATE billing_orders SET state='canceled',checkout_url=NULL
      WHERE subscription_id=${String(order.subscription_id)} AND user_id=${userId}`);
    return true;
  });
}

export async function cancelRenewal() {
  const user = (await auth())?.user;
  if (!user?.id) redirect("/login?next=/premium");
  const settings = config();
  if (!settings) redirect("/premium?status=unavailable");
  try {
    await stopRenewal(user.id, settings, false);
  } catch { redirect("/premium?status=cancel-error"); }
  redirect("/premium?status=canceled");
}

export async function restartMembership() {
  const user = (await auth())?.user;
  if (!user?.id) redirect("/login?next=/premium");
  const settings = config();
  if (!settings) redirect("/premium?status=unavailable");
  let canceled: boolean;
  try {
    const account = await billingAccount(user.id);
    if (account.renewable && account.recovery) {
      await reconcile(settings, Number(account.renewable));
      canceled = await stopRenewal(user.id, settings, true);
    } else {
      canceled = false;
    }
  } catch { redirect("/premium?status=cancel-error"); }
  redirect(canceled ? "/premium?status=restart" : "/premium");
}

export async function refreshMembership() {
  const user = (await auth())?.user;
  if (!user?.id) redirect("/login?next=/premium");
  const settings = config();
  if (!settings) redirect("/premium?status=unavailable");
  const [order] = await db`SELECT provider_order,subscription_id FROM billing_orders
    WHERE user_id=${user.id} ORDER BY created_at DESC LIMIT 1`;
  try {
    if (order?.subscription_id) await reconcile(settings, Number(order.subscription_id));
    else if (order?.provider_order) {
      const token = await bearer(settings.apiKey);
      const result = await paymob("api/ecommerce/orders/transaction_inquiry","POST",undefined,{
        auth_token: token.slice(7), order_id: order.provider_order,
      });
      if (result.success === true) await reconcile(settings, undefined, z.number().int().positive().parse(result.id));
    }
  } catch { redirect("/premium?status=pending"); }
  redirect("/premium");
}
