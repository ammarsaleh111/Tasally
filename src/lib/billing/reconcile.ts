import { z } from "zod";
import { sql_client as db } from "@/db";
import { bearer, config, paymob, PRICE, subscription, transaction } from "./paymob";
import { recordPayment } from "./store";

const id = z.coerce.number().int().positive().safe();

export async function reconcile(settings: NonNullable<ReturnType<typeof config>>, subscriptionId?:number, transactionId?:number) {
  const token = await bearer(settings.apiKey);
  const base = "api/acceptance/subscriptions/";
  const get = (path: string) => paymob(path, "GET", token);
  // Read the merchant's current records so delayed or repeated notifications converge.
  const getTransaction = async (n: number) => transaction.parse(await get("api/acceptance/transactions/" + n));
  if (transactionId) {
    const eventPayment = await getTransaction(transactionId);
    if (eventPayment.is_refund || eventPayment.is_void) transactionId = id.parse(eventPayment.parent_transaction);
  }
  if (!subscriptionId) {
    const list = await get(base + "?transaction=" + transactionId);
    const entries = Array.isArray(list) ? list : list.results;
    if (!Array.isArray(entries) || entries.length !== 1) throw new Error("Subscription lookup pending");
    subscriptionId = id.parse(entries[0].id);
  }
  const sub = subscription.parse(await get(base + subscriptionId));
  if (sub.id !== subscriptionId || sub.plan_id !== settings.plan) return;
  if (sub.amount_cents !== PRICE || sub.frequency !== 30) throw new Error("Unexpected plan terms");
  const first = await getTransaction(sub.initial_transaction);
  if (first.integration_id !== settings.integration || first.currency !== "EGP" || first.amount_cents !== PRICE) throw new Error("Unexpected initial transaction");
  const [order] = await db`UPDATE billing_orders SET subscription_id=${String(sub.id)},
    state=CASE WHEN state IN ('canceled','cancelled') THEN state ELSE ${sub.state.toLowerCase()} END,
    checkout_url=NULL WHERE provider_order=${String(first.order.id)}
    AND (subscription_id IS NULL OR subscription_id=${String(sub.id)}) RETURNING id`;
  if (!order) throw new Error("Order lookup pending");
  await recordPayment(order.id, first, sub.frequency);
  const latest = transactionId ?? id.parse((await get(base + sub.id + "/last-transaction")).id);
  if (latest !== first.id) await recordPayment(order.id, await getTransaction(latest), sub.frequency);
}
