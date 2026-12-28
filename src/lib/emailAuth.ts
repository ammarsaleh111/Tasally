import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db, users, verificationTokens } from "@/db";
import { buildRateLimitKey, checkRateLimit, getClientIP, rateLimitResponse, RATE_LIMITS } from "@/lib/rateLimit";

export const emailInput = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const newPassword = z.string().min(8).max(72).refine(
  password => Buffer.byteLength(password, "utf8") <= 72,
  "Use a password of at most 72 UTF-8 bytes."
);
export const emailKey = (email: string) => sql`lower(${users.email}) = ${email}`;
export const emailLock = (email: string) => sql`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function requestEmailLink(request: Request, purpose: "register" | "reset") {
  const ip = getClientIP(request);
  const route = `/api/auth/${purpose === "reset" ? "forgot-password" : "register"}`;
  const limit = await checkRateLimit(buildRateLimitKey("auth:email:ip", ip), RATE_LIMITS.REGISTER.max, RATE_LIMITS.REGISTER.windowSeconds);
  if (!limit.allowed) return rateLimitResponse(limit, route, ip);

  const parsed = z.object({ email: emailInput }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const { email } = parsed.data;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  const origin = z.url({ protocol: process.env.NODE_ENV === "production" ? /^https$/ : /^https?$/ })
    .safeParse(process.env.AUTH_EMAIL_ORIGIN).data;
  if (!apiKey || !from || !origin) {
    return Response.json({ error: "Account emails are temporarily unavailable." }, { status: 503 });
  }

  const perEmail = await checkRateLimit(buildRateLimitKey("auth:email:address", digest(email)), 3, 3600);
  if (!perEmail.allowed) return Response.json({ ok: true });

  const token = randomBytes(32).toString("base64url");
  const identifier = await db.transaction(async tx => {
    await tx.execute(emailLock(email));
    const matches = await tx.select().from(users).where(emailKey(email)).limit(2).for("update");
    if (matches.length > 1) return null;
    let user = matches[0];
    if (purpose === "register" && user?.emailVerified) return null;
    if (!user && purpose === "reset") return null;
    if (!user) {
      [user] = await tx.insert(users).values({ email }).returning();
    }
    await tx.delete(verificationTokens).where(and(
      eq(verificationTokens.identifier, user.id), lt(verificationTokens.expires, new Date()),
    ));
    await tx.insert(verificationTokens).values({
      identifier: user.id,
      token: digest(token),
      expires: new Date(Date.now() + 30 * 60_000),
    });
    return user.id;
  });
  if (!identifier) return Response.json({ ok: true });

  try {
    const link = new URL("/set-password", origin);
    link.hash = token;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [email],
        subject: purpose === "register" ? "Verify your Tasally email" : "Reset your Tasally password",
        text: `Open this link to verify your email and set your Tasally password. It expires in 30 minutes.\n\n${link.href}\n\nIf you did not request this, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Email provider rejected the request");
  } catch {
    await db.delete(verificationTokens).where(eq(verificationTokens.token, digest(token)));
    console.error("[auth/email] Could not deliver account email");
    // Keep the response the same for addresses with and without accounts.
  }
  return Response.json({ ok: true });
}

export async function setPassword(request: Request) {
  const ip = getClientIP(request);
  const limit = await checkRateLimit(buildRateLimitKey("auth:password:set", ip), 10, 60);
  if (!limit.allowed) return rateLimitResponse(limit, "/api/auth/reset-password", ip);
  const parsed = z.object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password: newPassword,
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a valid link and a password of 8 to 72 UTF-8 bytes." }, { status: 400 });

  const tokenHash = digest(parsed.data.token);
  const [candidate] = await db.select().from(verificationTokens).where(and(
    eq(verificationTokens.token, tokenHash), gt(verificationTokens.expires, new Date()),
  ));
  if (!candidate) return Response.json({ error: "This link is invalid or expired." }, { status: 400 });

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const changed = await db.transaction(async tx => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, candidate.identifier)).for("update");
    if (!user) return false;
    const now = new Date();
    const [consumed] = await tx.delete(verificationTokens).where(and(
      eq(verificationTokens.token, tokenHash), gt(verificationTokens.expires, now),
    )).returning();
    if (!consumed) return false;
    await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, user.id));
    await tx.update(users).set({
      passwordHash, emailVerified: now, updatedAt: now, authVersion: sql`${users.authVersion} + 1`,
    }).where(eq(users.id, user.id));
    return true;
  });
  if (!changed) return Response.json({ error: "This link is invalid or expired." }, { status: 400 });
  return Response.json({ ok: true });
}
