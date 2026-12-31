import { auth } from "@/lib/auth";
import { getIdentityCookie, buildIdentityCookieHeader } from "@/lib/groups/identity";
import { ensureIdentity } from "@/lib/groups/ensureIdentity";
import { db, identities } from "@/db";
import { eq } from "drizzle-orm";
import { z } from "zod";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = z.object({ guestId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid guest ID" }, { status: 400 });
  const cookieId = await getIdentityCookie();
  if (!cookieId) return Response.json({ error: "Guest ownership could not be verified" }, { status: 403 });
  try {
    const [owner] = await db.select().from(identities).where(eq(identities.id, cookieId)).limit(1);
    if (!owner || (owner.userId && owner.userId !== session.user.id) ||
        (owner.guestId ?? owner.id) !== parsed.data.guestId) {
      return Response.json({ error: "Guest ownership could not be verified" }, { status: 403 });
    }
    // Use the same transactional linking path as sign-in; never transfer by a supplied UUID alone.
    const linked = await ensureIdentity(session.user.id, cookieId);
    if (linked.id !== cookieId) return Response.json({ error: "Account already has a different player identity" }, { status: 409 });
    return Response.json({ linked: true }, { headers: { "Set-Cookie": buildIdentityCookieHeader(linked.id), "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Failed to link guest" }, { status: 500 });
  }
}
