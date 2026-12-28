import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handleApiError, ok } from "@/server/http";
import { ValidationError } from "@/server/errors";
import { PAYMENT_PROVIDERS } from "@/lib/payments/constants";
import { createOrReusePendingOrder } from "@/lib/payments/service";

const createOrderSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
});

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const userId = session.user?.id;
    if (!userId) {
      throw new ValidationError("Missing authenticated user ID", undefined, 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Invalid JSON body", undefined, 400);
    }

    const parsed = createOrderSchema.parse(body);
    const result = await createOrReusePendingOrder(userId, parsed.provider);

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
