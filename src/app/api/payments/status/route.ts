import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handleApiError, ok } from "@/server/http";
import { ValidationError } from "@/server/errors";
import { getOrderStatusForUser } from "@/lib/payments/service";

const orderIdSchema = z.string().uuid("Invalid orderId");

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const userId = session.user?.id;
    if (!userId) {
      throw new ValidationError("Missing authenticated user ID", undefined, 400);
    }

    const { searchParams } = new URL(request.url);
    const orderId = orderIdSchema.parse(searchParams.get("orderId"));

    const result = await getOrderStatusForUser(userId, orderId);
    const response = ok(result);
    response.headers.set("Cache-Control", "no-store, max-age=0");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
