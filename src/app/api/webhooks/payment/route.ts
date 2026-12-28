import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, handleApiError } from "@/server/http";
import { ValidationError } from "@/server/errors";
import { processPaymentWebhook, verifyWebhookApiKey } from "@/lib/payments/service";

export const webhookPayloadSchema = z.object({
  sender: z.string().trim().min(1, "sender is required").max(120),
  rawMessage: z.string().trim().min(1, "rawMessage is required").max(2000),
  receivedAt: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), "receivedAt must be a valid ISO timestamp")
    .optional(),
  externalTxId: z.string().trim().min(1).max(128).optional(),
});

export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get("x-api-key");
    if (!verifyWebhookApiKey(apiKey)) {
      return fail(401, "UNAUTHORIZED", "Invalid or missing x-api-key");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Invalid JSON payload", undefined, 400);
    }

    const parsed = webhookPayloadSchema.parse(body);

    const result = await processPaymentWebhook({
      sender: parsed.sender,
      rawMessage: parsed.rawMessage,
      receivedAt: parsed.receivedAt ? new Date(parsed.receivedAt) : undefined,
      externalTxId: parsed.externalTxId ?? null,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
