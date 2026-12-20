import { sql_client as db } from "@/db";
import { PRICE, transaction } from "./paymob";
import type { z } from "zod";

export async function billingAccount(id: string) {
  const [row] = await db`
    SELECT u.premium_until, (SELECT max(p.paid_until) FROM billing_orders o
      JOIN billing_payments p ON p.order_id=o.id WHERE o.user_id=u.id AND NOT p.reversed) AS paid_until,
      (SELECT o.subscription_id FROM billing_orders o WHERE o.user_id=u.id AND o.subscription_id IS NOT NULL
        AND o.state NOT IN ('canceled','cancelled','ended') ORDER BY o.created_at DESC LIMIT 1) AS renewable,
      EXISTS (SELECT 1 FROM billing_orders o WHERE o.user_id=u.id AND o.state='pending' AND
        (o.expires_at>now() OR EXISTS(SELECT 1 FROM billing_payments p WHERE p.order_id=o.id AND NOT p.reversed))) AS pending
    FROM users u WHERE u.id=${id}`;
  const until = Math.max(Number(new Date(row?.premium_until ?? 0)), Number(new Date(row?.paid_until ?? 0)));
  return {until, active: until > Date.now(), renewable: row?.renewable as string | null, pending: Boolean(row?.pending)};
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
