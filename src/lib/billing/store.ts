import { sql_client as db } from "@/db";
import { PRICE, transaction } from "./paymob";
import type { z } from "zod";

export const RENEWAL_GRACE_DAYS = 3;
const RECOVERABLE_STATES = new Set(["failed", "suspended", "inactive", "past_due"]);

export function canRestartRenewal(state: string, renewingPaidUntil: number, now = Date.now()) {
  return renewingPaidUntil ? renewingPaidUntil <= now : RECOVERABLE_STATES.has(state);
}

export async function billingAccount(id: string) {
  const [row] = await db`
    SELECT u.premium_until,
      (SELECT max(p.paid_until) FROM billing_orders o JOIN billing_payments p ON p.order_id = o.id
        WHERE o.user_id = u.id AND NOT p.reversed) AS paid_until,
      renewal.subscription_id AS renewable, renewal.state AS renewal_state, renewal.paid_until AS renewing_paid_until,
      EXISTS (SELECT 1 FROM billing_orders o WHERE o.user_id = u.id AND o.state = 'pending' AND
        (o.expires_at > now() OR EXISTS(SELECT 1 FROM billing_payments p WHERE p.order_id = o.id AND NOT p.reversed))) AS pending
    FROM users u
    LEFT JOIN LATERAL (
      SELECT o.subscription_id, o.state,
        (SELECT max(p.paid_until) FROM billing_payments p WHERE p.order_id = o.id AND NOT p.reversed) AS paid_until
      FROM billing_orders o
      WHERE o.user_id = u.id AND o.subscription_id IS NOT NULL AND o.state NOT IN ('canceled', 'cancelled', 'ended')
      ORDER BY o.created_at DESC LIMIT 1
    ) renewal ON true
    WHERE u.id = ${id}`;
  const now = Date.now();
  const paidUntil = Math.max(Number(new Date(row?.premium_until ?? 0)), Number(new Date(row?.paid_until ?? 0)));
  const renewingPaidUntil = Number(new Date(row?.renewing_paid_until ?? 0));
  const graceUntil = renewingPaidUntil && renewingPaidUntil + RENEWAL_GRACE_DAYS * 86_400_000;
  const until = Math.max(paidUntil, graceUntil);
  const renewable = (row?.renewable as string | null | undefined) ?? null;
  const recovery = Boolean(renewable && paidUntil <= now &&
    canRestartRenewal(String(row?.renewal_state), renewingPaidUntil, now));
  return { until, paidUntil, active: until > now, inGrace: paidUntil <= now && graceUntil > now, renewable, recovery, pending: Boolean(row?.pending) };
}

export async function recordPayment(order: string, payment: z.infer<typeof transaction>, days: number) {
  if (payment.currency !== "EGP" || payment.amount_cents !== PRICE || !payment.success || payment.pending || payment.is_auth || payment.is_refund || payment.is_void) return;
  const refunded = payment.is_voided ? PRICE : Math.min(PRICE, payment.refunded_amount_cents || (payment.is_refunded ? PRICE : 0));
  const reversed = refunded === PRICE;
  const timestamp = payment.paid_at || payment.created_at;
  await db`INSERT INTO billing_payments(transaction_id,order_id,paid_at,paid_until,reversed,refunded_cents)
    VALUES (${String(payment.id)},${order},${timestamp}::timestamptz,
      ${timestamp}::timestamptz + ${days} * interval '1 day',${reversed},${refunded})
    ON CONFLICT (transaction_id) DO UPDATE SET reversed=billing_payments.reversed OR excluded.reversed,
      refunded_cents=greatest(billing_payments.refunded_cents,excluded.refunded_cents)
    WHERE billing_payments.order_id=excluded.order_id`;
}
