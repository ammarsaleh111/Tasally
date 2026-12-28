import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const PRICE = 3300;
const providerId = z.coerce.number().int().positive().safe();
export const transaction = z.object({
  id: providerId, order: z.object({ id: providerId }), amount_cents: z.number(),
  integration_id: providerId, currency: z.string(), success: z.boolean(),
  is_auth: z.boolean(), pending: z.boolean(), is_refunded: z.boolean(), is_voided: z.boolean(),
  created_at: z.string(), paid_at: z.string().nullish(), refunded_amount_cents: z.coerce.number().int().nonnegative().optional(),
  is_refund: z.boolean().optional(), is_void: z.boolean().optional(), parent_transaction: providerId.nullish(),
});
export const subscription = z.object({
  id: providerId, plan_id: providerId, initial_transaction: providerId,
  amount_cents: z.number(), state: z.string(), frequency: z.number().positive(),
});

export function config() {
  return z.object({
    secret: z.string().min(1), publicKey: z.string().min(1), apiKey: z.string().min(1),
    hmac: z.string().min(1), integration: providerId, plan: providerId,
    site: z.url().refine(value => new URL(value).protocol === 'https:'),
  }).safeParse({
    secret: process.env.PAYMOB_SECRET_KEY, publicKey: process.env.PAYMOB_PUBLIC_KEY,
    apiKey: process.env.PAYMOB_API_KEY, hmac: process.env.PAYMOB_HMAC_SECRET,
    integration: process.env.PAYMOB_INTEGRATION_ID, plan: process.env.PAYMOB_SUBSCRIPTION_PLAN_ID,
    site: process.env.SITE_URL,
  }).data;
}

export function verified(message: string, supplied: unknown, secret: string) {
  if (typeof supplied !== "string" || !/^[0-9a-f]{128}$/i.test(supplied)) return false;
  return timingSafeEqual(createHmac("sha512", secret).update(message).digest(), Buffer.from(supplied, "hex"));
}

export function transactionMessage(obj: Record<string, unknown>) {
  const fields = ["amount_cents","created_at","currency","error_occured","has_parent_transaction","id",
    "integration_id","is_3d_secure","is_auth","is_capture","is_refunded","is_standalone_payment",
    "is_voided","order.id","owner","pending","source_data.pan","source_data.sub_type","source_data.type","success"];
  return fields.map(path => {
    let value: unknown = obj;
    for (const key of path.split(".")) value = (value as Record<string, unknown> | null)?.[key];
    return String(value ?? "");
  }).join("");
}

export async function paymob(path: string, method: string, authorization?: string, body?: unknown) {
  const response = await fetch("https://accept.paymob.com/" + path, {
    method, headers: { "Content-Type": "application/json", ...(authorization && { Authorization: authorization }) },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Paymob request failed (" + response.status + ")");
  return response.status === 204 ? {} : response.json();
}

export async function bearer(apiKey: string) {
  const {token} = z.object({token:z.string().min(1)}).parse(await paymob("api/auth/tokens", "POST", undefined, {api_key:apiKey}));
  return "Bearer " + token;
}

export function checkoutUrl(publicKey: string, secret: string) {
  const url = new URL("https://eg.checkout.paymob.com/");
  url.searchParams.set("publicKey", publicKey);
  url.searchParams.set("clientSecret", secret);
  return url.href;
}

export async function confirmPlan(settings: NonNullable<ReturnType<typeof config>>) {
  const token = await bearer(settings.apiKey);
  for (let page = 1; ; page++) {
    const result = await paymob("api/acceptance/subscription-plans?page=" + page, "GET", token);
    const plans = z.array(z.object({
      id: providerId, frequency: z.number(), amount_cents:z.number(), is_active:z.boolean(),
      webhook_url:z.string().nullable(), number_of_deductions:z.number().nullable().optional(),
    })).parse(result.results);
    const configured = plans.find(plan => plan.id === settings.plan);
    if (configured) {
      if (configured.frequency !== 30 || configured.amount_cents !== PRICE || !configured.is_active ||
          (configured.number_of_deductions ?? 0) > 0 || configured.webhook_url !== new URL("/api/billing/paymob",settings.site).href) {
        throw new Error("Incorrect plan amount, interval, status or callback URL");
      }
      return;
    }
    if (!result.next) throw new Error("Subscription plan not found");
  }
}
