import { requireUser } from "@/server/auth";
import { handleApiError, ok } from "@/server/http";
import { ValidationError } from "@/server/errors";
import { getUserBillingOverview } from "@/lib/payments/service";

export async function GET() {
  try {
    const session = await requireUser();
    const userId = session.user?.id;
    if (!userId) {
      throw new ValidationError("Missing authenticated user ID", undefined, 400);
    }

    const overview = await getUserBillingOverview(userId);
    const response = ok(overview);
    response.headers.set("Cache-Control", "no-store, max-age=0");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
