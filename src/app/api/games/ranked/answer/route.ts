import { resolveIdentity } from "@/lib/groups/identity";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { rankedAnswer, recordRankedAnswer } from "@/server/rankedResults";
import { fail, handleApiError, ok } from "@/server/http";

export async function POST(request: Request) {
  try {
    const identity = await resolveIdentity();
    if (!identity) return fail(403, "IDENTITY_REQUIRED", "Player identity required");
    const limit = await checkRateLimit(`ranked:answer:${identity.id}`, 40, 60);
    if (!limit.allowed) return rateLimitResponse(limit, "/api/games/ranked/answer", identity.id);

    const input = rankedAnswer.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail(422, "VALIDATION_ERROR", "Invalid answer");
    const feedback = await recordRankedAnswer(identity.id, input.data);
    if (!feedback) return fail(422, "INVALID_ANSWER", "This answer could not be accepted for the round");
    return ok(feedback, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
