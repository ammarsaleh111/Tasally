import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import { and, eq, sql } from "drizzle-orm";
import { accounts, db, users, verificationTokens } from "@/db";
import { ensureIdentity } from "@/lib/groups/ensureIdentity";
import { z } from "zod";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { emailInput, emailKey, emailLock } from "./emailAuth";
import { buildRateLimitKey, checkRateLimit, getClientIP, RATE_LIMITS } from "./rateLimit";

import { IDENTITY_COOKIE, verifyIdentity } from "./groups/identityCookie";

const credentialsSchema = z.object({
  email: emailInput,
  password: z.string().min(8).max(4096),
});

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

const providers = [
  googleClientId && googleClientSecret
    ? Google({
        clientId: googleClientId,
        clientSecret: googleClientSecret,
      })
    : null,
  Credentials({
    name: "Credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize: async (raw, request) => {
      const { max, windowSeconds } = RATE_LIMITS.LOGIN;
      if (!(await checkRateLimit(buildRateLimitKey("login:ip", getClientIP(request)), max, windowSeconds)).allowed) return null;
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;

      const { email, password } = parsed.data;
      const addressKey = createHash("sha256").update(email).digest("hex");
      if (!(await checkRateLimit(buildRateLimitKey("login:email", addressKey), max, windowSeconds)).allowed) return null;
      const matches = await db.select().from(users).where(emailKey(email)).limit(2);
      const existing = matches[0];

      if (matches.length !== 1 || !existing.emailVerified || !existing.passwordHash) return null;

      const valid = await bcrypt.compare(password, existing.passwordHash);
      if (!valid) return null;

      return {
        id: existing.id,
        authVersion: existing.authVersion,
        email: existing.email ?? undefined,
        name: existing.name ?? undefined,
        image: existing.image ?? undefined,
      };
    },
  }),
].filter(Boolean) as any[];

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.NEXTAUTH_SECRET,
  providers,
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const email = emailInput.safeParse(profile?.email);
        if (!email.success || profile?.email_verified !== true || !account.providerAccountId) return false;

        const matchingAccount = and(eq(accounts.provider, "google"), eq(accounts.providerAccountId, account.providerAccountId));
        const linked = await db.transaction(async tx => {
          await tx.execute(emailLock(email.data));
          const [connection] = await tx.select().from(accounts).where(matchingAccount);
          if (connection) {
            const [existing] = await tx.select().from(users).where(eq(users.id, connection.userId)).for("update");
            if (!existing || existing.email?.toLowerCase() === email.data) return existing;
            const [collision] = await tx.select({ id: users.id }).from(users).where(emailKey(email.data)).limit(1);
            if (collision) return null;
            const now = new Date();
            await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, existing.id));
            const [updated] = await tx.update(users).set({
              email: email.data, emailVerified: now, updatedAt: now,
              authVersion: sql`${users.authVersion} + 1`,
            }).where(eq(users.id, existing.id)).returning();
            return updated;
          }

          const matches = await tx.select().from(users).where(emailKey(email.data)).limit(2).for("update");
          if (matches.length > 1) return null;
          let existing = matches[0];
          const now = new Date();

          if (existing) {
            const [otherGoogle] = await tx.select({ id: accounts.id }).from(accounts)
              .where(and(eq(accounts.provider, "google"), eq(accounts.userId, existing.id))).limit(1);
            if (otherGoogle) return null;
            if (!existing.emailVerified) {
              [existing] = await tx.update(users).set({
                passwordHash: null, emailVerified: now, updatedAt: now,
                authVersion: sql`${users.authVersion} + 1`,
                name: profile.name ?? null, displayName: null, image: profile.picture ?? null,
              }).where(eq(users.id, existing.id)).returning();
            }
          } else {
            [existing] = await tx.insert(users).values({
              email: email.data, name: profile.name ?? null, image: profile.picture ?? null, emailVerified: now,
            }).returning();
          }

          await tx.insert(accounts).values({
            userId: existing.id, provider: "google", providerAccountId: account.providerAccountId,
          });
          return existing;
        });
        if (!linked) return false;
        user.id = linked.id;
        user.email = linked.email;
        user.name = linked.name;
        user.image = linked.image;
        user.authVersion = linked.authVersion;
      }

      // ── Identity linking (ALL providers) ──
      // Ensures the user has an identity row with user_id set.
      // For Google: links the guest cookie identity or creates a new one.
      // For Credentials: same logic as a safety net.
      const userId = user.id;
      if (userId) {
        try {
          const cookie = verifyIdentity((await cookies()).get(IDENTITY_COOKIE)?.value);
          await ensureIdentity(userId, cookie);
        } catch {
          // The background identity request retries this after sign-in.
          console.error("[auth] Could not initialize the player identity during sign-in");
        }
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.authVersion = user.authVersion;
      }
      if (!token.sub || typeof token.authVersion !== "number") return null;
      const [current] = await db.select({ version: users.authVersion }).from(users).where(eq(users.id, token.sub));
      return current?.version === token.authVersion ? token : null;
    },
    async session({ session, token }) {
      if (session?.user && token?.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});
