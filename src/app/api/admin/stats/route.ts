import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { validateAdminSession } from "@/lib/adminAuth";
import { db, users } from "@/db";
import { identities } from "@/db/groupsSchema";
import { sql } from "drizzle-orm";

/**
 * GET /api/admin/stats
 *
 * Returns real-time counts queried directly from the identities and users tables.
 * No caching — every call hits the database.
 *
 * Response:
 *   { totalUsers: number, totalGuests: number, totalRegistered: number, activePremium: number }
 */
export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_session")?.value;
  const authenticated = await validateAdminSession(token);

  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [[counts], [premiumCounts]] = await Promise.all([
    db
      .select({
        totalUsers: sql<number>`count(*)::int`,
        totalGuests: sql<number>`count(*) filter (where ${identities.userId} is null)::int`,
        totalRegistered: sql<number>`count(*) filter (where ${identities.userId} is not null)::int`,
      })
      .from(identities),
    db
      .select({
        activePremium: sql<number>`count(*) filter (where ${users.premiumUntil} > now())::int`,
      })
      .from(users),
  ]);

  const [billing] = await db.execute(sql`
    SELECT COUNT(DISTINCT o.user_id) FILTER (WHERE NOT p.reversed AND p.paid_until > now())::int AS paid_members,
      (COALESCE(SUM(3300 - p.refunded_cents) FILTER (WHERE p.paid_at >= now() - interval '30 days'), 0) / 100.0) AS sales_egp
    FROM billing_payments p JOIN billing_orders o ON o.id=p.order_id
  `);
  const response = NextResponse.json({
    paidMembers: billing.paid_members,
    salesEgp: billing.sales_egp,
    totalUsers: counts.totalUsers,
    totalGuests: counts.totalGuests,
    totalRegistered: counts.totalRegistered,
    activePremium: premiumCounts.activePremium,
  });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
