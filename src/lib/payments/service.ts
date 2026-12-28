import crypto from "crypto";
import { and, desc, eq, gt, lte, sql } from "drizzle-orm";
import { db, paymentOrders, unmatchedPayments, users } from "@/db";
import { AppError, NotFoundError } from "@/server/errors";
import {
  BASE_AMOUNT_PIASTERS,
  BASE_PRICE_EGP,
  formatPiastersToEgp,
  getConfiguredPhoneNumber,
  MAX_PIASTER_OFFSET,
  MIN_PIASTER_OFFSET,
  ORDER_TTL_MINUTES,
  PAYMENT_ADVISORY_LOCK_KEY,
  RENEWAL_DAYS,
  type PaymentProvider,
} from "./constants";
import { parsePaymentMessage } from "./parser";
import { premiumStatus, type PremiumStatus } from "./premium";

export interface PaymentOrderDTO {
  id: string;
  baseAmount: string;
  expectedAmount: string;
  status: string;
  provider: string | null;
  externalTxId: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
}

function toOrderDTO(row: typeof paymentOrders.$inferSelect): PaymentOrderDTO {
  return {
    id: row.id,
    baseAmount: row.baseAmount,
    expectedAmount: row.expectedAmount,
    status: row.status,
    provider: row.provider,
    externalTxId: row.externalTxId,
    expiresAt: row.expiresAt.toISOString(),
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Constant-time verification of x-api-key against PAYMENT_WEBHOOK_SECRET.
 */
export function verifyWebhookApiKey(providedKey: string | null): boolean {
  const expectedSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (!expectedSecret || !providedKey) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  const providedBuf = Buffer.from(providedKey.trim(), "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Allocates the lowest unused amount from 32.01 to 32.99 EGP in an atomic transaction
 * protected by a transaction-level PostgreSQL advisory lock, or reuses the user's
 * existing active PENDING order (updating its provider).
 */
export async function createOrReusePendingOrder(
  userId: string,
  provider: PaymentProvider
): Promise<{ order: PaymentOrderDTO; reused: boolean; phoneNumber: string | null }> {
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PAYMENT_ADVISORY_LOCK_KEY})`);

    const now = new Date();

    // Sweep expired PENDING orders so their piaster slots return to the pool
    await tx
      .update(paymentOrders)
      .set({ status: "EXPIRED" })
      .where(and(eq(paymentOrders.status, "PENDING"), lte(paymentOrders.expiresAt, now)));

    // Reuse existing active PENDING order for this user if one exists
    const [existingPending] = await tx
      .select()
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.userId, userId),
          eq(paymentOrders.status, "PENDING"),
          gt(paymentOrders.expiresAt, now)
        )
      )
      .limit(1);

    if (existingPending) {
      if (existingPending.provider !== provider) {
        const [updated] = await tx
          .update(paymentOrders)
          .set({ provider })
          .where(eq(paymentOrders.id, existingPending.id))
          .returning();
        return { order: toOrderDTO(updated), reused: true };
      }
      return { order: toOrderDTO(existingPending), reused: true };
    }

    // Find lowest unused increment from 32.01 to 32.99
    const activeRows = await tx
      .select({ expectedAmount: paymentOrders.expectedAmount })
      .from(paymentOrders)
      .where(eq(paymentOrders.status, "PENDING"));

    const usedAmounts = new Set(activeRows.map((row) => Number(row.expectedAmount).toFixed(2)));

    let allocatedAmount: string | null = null;
    for (let offset = MIN_PIASTER_OFFSET; offset <= MAX_PIASTER_OFFSET; offset++) {
      const candidate = formatPiastersToEgp(BASE_AMOUNT_PIASTERS + offset);
      if (!usedAmounts.has(candidate)) {
        allocatedAmount = candidate;
        break;
      }
    }

    if (!allocatedAmount) {
      throw new AppError(
        409,
        "SLOTS_FULL",
        "All 99 payment slots are currently busy. Please try again in a few minutes."
      );
    }

    const expiresAt = new Date(now.getTime() + ORDER_TTL_MINUTES * 60 * 1000);

    const [created] = await tx
      .insert(paymentOrders)
      .values({
        userId,
        baseAmount: BASE_PRICE_EGP,
        expectedAmount: allocatedAmount,
        status: "PENDING",
        provider,
        expiresAt,
      })
      .returning();

    return { order: toOrderDTO(created), reused: false };
  });

  return {
    ...result,
    phoneNumber: getConfiguredPhoneNumber(),
  };
}

/**
 * Checks order status for the authenticated owner, sweeping expiration if needed.
 */
export async function getOrderStatusForUser(
  userId: string,
  orderId: string
): Promise<{ order: PaymentOrderDTO; membership: PremiumStatus }> {
  const now = new Date();

  await db
    .update(paymentOrders)
    .set({ status: "EXPIRED" })
    .where(
      and(
        eq(paymentOrders.id, orderId),
        eq(paymentOrders.userId, userId),
        eq(paymentOrders.status, "PENDING"),
        lte(paymentOrders.expiresAt, now)
      )
    );

  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, userId)))
    .limit(1);

  if (!order) {
    throw new NotFoundError("Payment order not found");
  }

  const membership = await premiumStatus(userId);
  return {
    order: toOrderDTO(order),
    membership,
  };
}

/**
 * Loads the user's membership status, active PENDING order (if any),
 * recent verified PAID orders, and the configured PHONE_NUMBER.
 */
export async function getUserBillingOverview(userId: string): Promise<{
  membership: PremiumStatus;
  activeOrder: PaymentOrderDTO | null;
  recentPayments: PaymentOrderDTO[];
  phoneNumber: string | null;
}> {
  const now = new Date();

  await db
    .update(paymentOrders)
    .set({ status: "EXPIRED" })
    .where(
      and(
        eq(paymentOrders.userId, userId),
        eq(paymentOrders.status, "PENDING"),
        lte(paymentOrders.expiresAt, now)
      )
    );

  const [membership, activeRows, paidRows] = await Promise.all([
    premiumStatus(userId),
    db
      .select()
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.userId, userId),
          eq(paymentOrders.status, "PENDING"),
          gt(paymentOrders.expiresAt, now)
        )
      )
      .limit(1),
    db
      .select()
      .from(paymentOrders)
      .where(and(eq(paymentOrders.userId, userId), eq(paymentOrders.status, "PAID")))
      .orderBy(desc(paymentOrders.paidAt), desc(paymentOrders.createdAt))
      .limit(10),
  ]);

  return {
    membership,
    activeOrder: activeRows[0] ? toOrderDTO(activeRows[0]) : null,
    recentPayments: paidRows.map(toOrderDTO),
    phoneNumber: getConfiguredPhoneNumber(),
  };
}

export interface WebhookInput {
  sender: string;
  rawMessage: string;
  receivedAt?: Date;
  externalTxId?: string | null;
}

export type WebhookProcessResult =
  | { ok: true; ignored: true; reason: "unrecognized_sender" }
  | { ok: true; duplicate: true }
  | { ok: true; matched: false; reason: "unparsed_amount" | "no_matching_order" }
  | {
      ok: true;
      matched: true;
      orderId: string;
      userId: string;
      expectedAmount: string;
      premiumUntil: string;
    };

/**
 * Processes an incoming Android SMS/notification webhook atomically.
 */
export async function processPaymentWebhook(input: WebhookInput): Promise<WebhookProcessResult> {
  const parsed = parsePaymentMessage(input.sender, input.rawMessage, input.externalTxId);

  if (!parsed.allowedSender) {
    return { ok: true, ignored: true, reason: "unrecognized_sender" };
  }

  const receivedAt = input.receivedAt ?? new Date();

  return await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PAYMENT_ADVISORY_LOCK_KEY})`);

    const now = new Date();

    // Sweep expired PENDING orders first so late transfers go to unmatched_payments
    await tx
      .update(paymentOrders)
      .set({ status: "EXPIRED" })
      .where(and(eq(paymentOrders.status, "PENDING"), lte(paymentOrders.expiresAt, now)));

    // Idempotency check on external_tx_id across both tables
    if (parsed.externalTxId) {
      const [existingOrderTx] = await tx
        .select({ id: paymentOrders.id })
        .from(paymentOrders)
        .where(eq(paymentOrders.externalTxId, parsed.externalTxId))
        .limit(1);

      if (existingOrderTx) {
        return { ok: true, duplicate: true };
      }

      const [existingUnmatchedTx] = await tx
        .select({ id: unmatchedPayments.id })
        .from(unmatchedPayments)
        .where(eq(unmatchedPayments.externalTxId, parsed.externalTxId))
        .limit(1);

      if (existingUnmatchedTx) {
        return { ok: true, duplicate: true };
      }
    }

    if (!parsed.amount) {
      await tx.insert(unmatchedPayments).values({
        sender: input.sender,
        amount: null,
        externalTxId: parsed.externalTxId,
        rawMessage: input.rawMessage,
        receivedAt,
      });
      return { ok: true, matched: false, reason: "unparsed_amount" };
    }

    const [matchingOrder] = await tx
      .select()
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.status, "PENDING"),
          eq(paymentOrders.expectedAmount, parsed.amount),
          gt(paymentOrders.expiresAt, now)
        )
      )
      .limit(1);

    if (!matchingOrder) {
      await tx.insert(unmatchedPayments).values({
        sender: input.sender,
        amount: parsed.amount,
        externalTxId: parsed.externalTxId,
        rawMessage: input.rawMessage,
        receivedAt,
      });
      return { ok: true, matched: false, reason: "no_matching_order" };
    }

    await tx
      .update(paymentOrders)
      .set({
        status: "PAID",
        paidAt: now,
        externalTxId: parsed.externalTxId ?? matchingOrder.externalTxId,
        rawMessage: input.rawMessage,
        provider: matchingOrder.provider ?? parsed.provider,
      })
      .where(eq(paymentOrders.id, matchingOrder.id));

    const [updatedUser] = await tx
      .update(users)
      .set({
        premiumUntil: sql`GREATEST(COALESCE(${users.premiumUntil}, now()), now()) + make_interval(days => ${RENEWAL_DAYS})`,
        updatedAt: now,
      })
      .where(eq(users.id, matchingOrder.userId))
      .returning({ premiumUntil: users.premiumUntil });

    return {
      ok: true,
      matched: true,
      orderId: matchingOrder.id,
      userId: matchingOrder.userId,
      expectedAmount: matchingOrder.expectedAmount,
      premiumUntil: updatedUser.premiumUntil!.toISOString(),
    };
  });
}
