import { z } from "zod";
import { config, transactionMessage, verified } from "@/lib/billing/paymob";
import { reconcile } from "@/lib/billing/reconcile";

const id = z.coerce.number().int().positive().safe();
const ok = () => Response.json({ received: true });
const denied = () => Response.json({ error: "Invalid callback" }, { status: 400 });

export async function POST(request: Request) {
  const settings = config();
  if (!settings) return new Response(null, { status: 503 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return denied();

  let subscriptionId: number | undefined;
  let transactionId: number | undefined;
  if (body.subscription_data) {
    subscriptionId = id.safeParse(body.subscription_data.id).data;
    if (!subscriptionId || typeof body.trigger_type !== "string" ||
        !verified(body.trigger_type + "for" + subscriptionId, body.hmac, settings.hmac)) return denied();
  } else {
    if (body.type !== "TRANSACTION" || !body.obj || !verified(transactionMessage(body.obj),
      new URL(request.url).searchParams.get("hmac"), settings.hmac)) return denied();
    transactionId = id.safeParse(body.obj.id).data;
    if (!transactionId) return denied();
  }

  try {
    await reconcile(settings, subscriptionId, transactionId);
    return ok();
  } catch {
    return Response.json({ error: "Payment reconciliation pending" }, { status: 503 });
  }
}
